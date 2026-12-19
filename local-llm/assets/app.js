// local-llm · Swiss Technical Dossier v2.0
// 從 window.PLAN (data.js) 渲染候選模型、門檻表、記憶體地圖、試算器、速度範圍圖與來源，
// 並處理到貨清單進度 (localStorage) 與輔助硬體切換。
(function () {
  'use strict';

  const P = window.PLAN;
  if (!P) return;

  const GiB = 2 ** 30;
  const SCALE = P.hardware.ramGiB;
  const BENCH_CTX = 262144;
  const CONF = { c: '已確認', m: '實測', r: '社群回報', e: '推估' };
  const VERDICT = { rec: '建議', alt: '可考慮', watch: '觀察', no: '不建議' };
  const GATE_RESULT = { pass: ['rec', '主力候選'], out: ['no', '移出'], pending: ['watch', '待定'] };
  const KEY_GATE_MODELS = new Set([
    'DeepSeek V4.1 Flash 1214',
    'MiniMax M3.1 Flash',
    'Mistral 5 Flash Preview（12/17）',
    'ERNIE 5.5 Flash Preview（11/23）',
    'Muse Glimmer 1.5 30B（12/18）',
    'Amazon Ergo 1.0（12/01）',
    'GLM-5.3-Flash',
    'Qwen4-35B-A3B（12/04）',
    'Qwen3.8-Flash-Next',
    'Inkling 2 Small',
  ]);

  const nf0 = new Intl.NumberFormat('zh-TW', { maximumFractionDigits: 0 });
  const nf1 = new Intl.NumberFormat('zh-TW', { maximumFractionDigits: 1, minimumFractionDigits: 1 });

  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v == null || v === false) continue;
        if (k === 'class') node.className = v;
        else if (k === 'text') node.textContent = v;
        else if (k === 'style') {
          for (const [sk, sv] of Object.entries(v)) {
            if (sk.startsWith('--')) node.style.setProperty(sk, sv);
            else node.style[sk] = sv;
          }
        } else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
        else node.setAttribute(k, v === true ? '' : v);
      }
    }
    for (const c of [].concat(children || [])) {
      if (c == null || c === false) continue;
      node.append(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    return node;
  }

  function fmt(n) { return nf0.format(n); }
  function fmtGiB(n) { return n >= 10 ? nf0.format(n) : nf1.format(n); }
  function gbToGiB(gb) { return (gb * 1e9) / GiB; }
  function range(lo, hi, f) { f = f || fmt; return lo === hi ? f(lo) : f(lo) + '–' + f(hi); }
  function ctxText(tokens) {
    return tokens >= 1048576 ? (tokens / 1048576) + 'M' : Math.round(tokens / 1024) + 'K';
  }
  function duration(lo, hi) {
    if (hi < 120) return range(Math.round(lo), Math.round(hi)) + ' 秒';
    if (lo >= 120) return range(lo / 60, hi / 60, (v) => nf1.format(v)) + ' 分鐘';
    return fmt(lo) + ' 秒–' + nf1.format(hi / 60) + ' 分鐘';
  }
  function confChip(c) { return el('span', { class: 'conf', 'data-c': c, text: CONF[c] }); }
  function model(id) { return P.models.find((m) => m.id === id); }
  function quant(m, id) { return m.quants.find((q) => q.id === id); }
  function segLabel(key) { return P.segments.find((s) => s.key === key).label; }
  function kvGiB(m, ctx, kv) { return (ctx * m.kvBytes[kv]) / GiB + m.fixedGiB; }

  function budget(m, q, ctx, kv, cacheGiB) {
    const parts = [
      { key: 'weights', gib: gbToGiB(q.weightsGB) },
      { key: 'kv', gib: kvGiB(m, ctx, kv) },
      { key: 'cache', gib: cacheGiB },
      { key: 'act', gib: m.actGiB },
    ];
    return { parts, total: parts.reduce((s, p) => s + p.gib, 0), ssdGiB: gbToGiB(q.ssdGB) };
  }

  function recBudget(m) {
    const q = quant(m, m.rec.quant);
    return { q, b: budget(m, q, m.rec.ctx, m.rec.kv, m.rec.cacheGiB) };
  }

  function fitStatus(total, wired) {
    if (total > wired) return { s: 'over', icon: '✕', text: '放不下', why: '超出 GPU 上限 ' + fmtGiB(total - wired) + ' GiB' };
    const left = wired - total;
    if (left < P.hardware.tightMarginGiB) return { s: 'tight', icon: '!', text: '很緊', why: '只剩 ' + fmtGiB(left) + ' GiB，長 prompt prefill 可能被 macOS 中止' };
    return { s: 'ok', icon: '✓', text: '放得下', why: '離 GPU 上限還有 ' + fmtGiB(left) + ' GiB 餘裕' };
  }

  // ---------- Tooltip ----------
  const tip = document.getElementById('tooltip');
  function showTip(evt, value, label) {
    if (!tip) return;
    tip.replaceChildren(el('b', { text: value }), el('span', { text: label }));
    tip.hidden = false;
    let x, y;
    if (evt.type === 'focus') {
      const r = evt.currentTarget.getBoundingClientRect();
      x = r.left + r.width / 2;
      y = r.top;
    } else {
      x = evt.clientX;
      y = evt.clientY;
    }
    const w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, x - w / 2)) + 'px';
    tip.style.top = Math.max(8, y - h - 12) + 'px';
  }
  function hideTip() { if (tip) tip.hidden = true; }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hideTip(); });
  function bindTip(node, value, label, interactive) {
    node.addEventListener('pointermove', (e) => showTip(e, value, label));
    node.addEventListener('pointerleave', hideTip);
    if (interactive === false) return;
    node.tabIndex = 0;
    if (!node.getAttribute('role') && node.tagName !== 'TD' && node.tagName !== 'TH' && node.tagName !== 'BUTTON' && node.tagName !== 'A') {
      node.setAttribute('role', 'button');
    }
    node.setAttribute('aria-label', label + ' ' + value);
    node.addEventListener('focus', (e) => showTip(e, value, label));
    node.addEventListener('blur', hideTip);
  }

  // ---------- Memory Map ----------
  function pct(gib) { return (Math.min(gib, SCALE) / SCALE) * 100; }

  function ruler() {
    const r = el('div', { class: 'mmap-ruler', 'aria-hidden': 'true' });
    for (let g = 0; g <= SCALE; g += 128) {
      r.append(el('span', { style: { left: pct(g) + '%' }, text: g === SCALE ? g + ' GiB' : String(g) }));
    }
    return r;
  }

  function legend(b, wired) {
    const ul = el('ul', { class: 'mmap-legend' });
    b.parts.forEach((p) => {
      ul.append(el('li', null, [el('span', { class: 'sw', 'data-k': p.key }), segLabel(p.key), el('b', { text: fmtGiB(p.gib) }), 'GiB']));
    });
    ul.append(el('li', null, [el('span', { class: 'sw', 'data-k': 'reserve' }), '留給 macOS', el('b', { text: fmt(SCALE - wired) }), 'GiB']));
    if (b.ssdGiB > 0) {
      ul.append(el('li', null, [el('span', { class: 'sw', 'data-k': 'ssd' }), '另放 SSD', el('b', { text: fmtGiB(b.ssdGiB) }), 'GiB']));
    }
    return ul;
  }

  function renderMap(b, opts) {
    const size = opts.size || 'lg';
    const wired = opts.wired;
    const root = el('div', { class: 'mmap ' + size });
    const track = el('div', { class: 'mmap-track', role: 'img', 'aria-label': opts.aria || '' });

    track.append(el('div', {
      class: 'mmap-reserve',
      style: { width: pct(SCALE - wired) + '%' },
      text: size === 'lg' ? 'macOS ' + fmt(SCALE - wired) : '',
    }));

    let cum = 0;
    const visible = b.parts.filter((p) => p.gib > 0);
    visible.forEach((p, i) => {
      const left = pct(cum);
      const width = pct(cum + p.gib) - left;
      cum += p.gib;
      if (width <= 0) return;
      const isLast = i === visible.length - 1 || cum >= SCALE;
      const seg = el('div', {
        class: 'mmap-seg',
        'data-k': p.key,
        style: { left: left + '%', width: isLast ? width + '%' : 'calc(' + width + '% - 2px)' },
      }, size === 'lg' ? el('span', { class: 'in', text: segLabel(p.key).replace('（推估）', '').replace('（RAM 內）', '') + ' ' + fmtGiB(p.gib) }) : null);
      bindTip(seg, fmtGiB(p.gib) + ' GiB', segLabel(p.key), false);
      track.append(seg);
    });
    if (b.total > SCALE) track.append(el('div', { class: 'mmap-over', title: '超出實體記憶體' }));

    track.append(el('div', { class: 'mmap-marker', style: { left: pct(wired) + '%' } },
      el('span', { text: 'GPU 上限 ' + fmt(wired) + ' GiB' })));
    root.append(track);

    if (opts.ruler !== false) root.append(ruler());
    if (opts.legend) root.append(legend(b, wired));
    return root;
  }

  function fitLabels(scope) {
    (scope || document).querySelectorAll('.mmap-seg .in').forEach((s) => {
      s.style.visibility = '';
      if (s.offsetWidth > s.parentNode.clientWidth - 16) s.style.visibility = 'hidden';
    });
    (scope || document).querySelectorAll('.mmap.lg .mmap-reserve').forEach((r) => {
      r.style.color = r.scrollWidth > r.clientWidth ? 'transparent' : '';
    });
  }

  // ---------- Ch 02: Candidates & Gate ----------
  function shortLicense(lic) {
    if (!lic) return '';
    if (lic.includes('非商用')) return '社群授權（預設非商用）';
    if (lic.includes('Mistral 5 Ecosystem')) return 'Mistral 5（年收 <$1B 商用）';
    return lic.split(/[：:（(]/)[0].trim();
  }

  function renderCandidates() {
    const box = document.getElementById('model-cards');
    if (!box) return;
    P.models.forEach((m, idx) => {
      const { q, b } = recBudget(m);
      const rank = m.rankLabel || (idx === 0 ? '#1 主力' : '#' + (idx + 1) + ' 候選');
      const isPending = m.tier === 'pending' || m.status === 'pending';
      const metaParts = [
        'RAM ' + fmtGiB(b.total) + ' GiB',
        b.ssdGiB > 0 ? 'SSD ' + fmtGiB(b.ssdGiB) + ' GiB' : null,
        'Prefill ' + range(q.prefill.lo, q.prefill.hi),
        'Decode ' + range(q.decode.lo, q.decode.hi) + ' tok/s',
      ].filter(Boolean).join(' · ');
      const plateCls = 'candidate-plate' + (m.id === P.primary ? ' is-primary' : '') + (isPending ? ' is-pending' : '');
      box.append(el('article', { class: plateCls }, [
        el('div', { class: 'cand-head' }, [
          el('span', { class: 'cand-rank', text: rank }),
          el('span', { class: 'tag-chip', text: shortLicense(m.license) }),
        ]),
        el('h3', { class: 'cand-name', text: m.name }),
        el('div', { class: 'cand-meta', text: metaParts }),
        el('p', { class: 'cand-desc', text: m.summary }),
      ]));
    });
  }

  function macText(m) {
    const map = { yes: '✓', no: '✕', main: '△ main', dev: '△ dev', rc: '△ rc', bug: '△ cache bug', ggufbug: '△ cache/GGUF bug', pr: '△ PR 中', cpu: '△ CPU 退回', nvfp4new: '△ Metal 待測' };
    return 'oMLX ' + map[m.mac.omlx] + ' · llama.cpp ' + map[m.mac.llamacpp] + ' · mlx-lm ' + map[m.mac.mlxlm];
  }

  function renderModelTable() {
    const t = document.getElementById('model-table');
    if (!t) return;
    t.append(el('thead', null, el('tr', null, [el('th', { scope: 'col', text: '項目' })].concat(P.models.map((m) => el('th', { scope: 'col', text: m.short }))))));
    const rows = [
      ['Repo', (m) => el('code', { text: m.repo })],
      ['授權', (m) => shortLicense(m.license)],
      ['參數 / Active', (m) => m.params + '（Active：' + m.active + '）'],
      ['原生 Context', (m) => m.ctxNote],
      ['KV（BF16）', (m) => fmt(m.kvBytes.bf16) + ' B/tok（1M 約 ' + fmtGiB(kvGiB(m, m.ctx, 'bf16')) + ' GiB）'],
      ['官方權重', (m) => m.officialWeights],
      ['內建 Draft', (m) => m.draft],
      ['Mac Runtime', (m) => macText(m)],
    ];
    P.benchmarks.forEach((bm) => rows.push([bm.label, (m) => (m.bench[bm.key] == null ? '—' : nf1.format(m.bench[bm.key])), true]));
    const tb = el('tbody');
    rows.forEach(([label, f, num]) => {
      tb.append(el('tr', null, [el('th', { scope: 'row', text: label })].concat(P.models.map((m) => el('td', { class: num ? 'num' : null }, f(m))))));
    });
    t.append(tb);
  }

  const GATE_SHORT_WHY = {
    'DeepSeek V4.1 Flash 1214': '主力首選 · 三榜全過',
    'MiniMax M3.1 Flash': '第二候選 · 非商用',
    'Mistral 5 Flash Preview（12/17）': '缺非 AA 評測 · 進試算',
    'ERNIE 5.5 Flash Preview（11/23）': '缺 Vals/TB · 進試算',
    'Muse Glimmer 1.5 30B（12/18）': 'SWE 74.1 · 缺第三方',
    'Amazon Ergo 1.0（12/01）': '放不下 · 626 GB',
    'Kimi K3.1 Pro（11/25）': '放不下 · 2.78T',
    'MiniMax M4（12/03）': '放不下 · 未釋出權重',
    'GLM-5.3-Flash': '第一備援 · SWE 未過',
    'Qwen4-35B-A3B（12/04）': '高速輔助 · SWE 61.8',
    'Qwen3.8-Flash-Next': '已由 Qwen4 取代',
    'Inkling 2 Small': 'TB 崩盤 · Prefill 慢',
    'Tencent Hy4': '放不下 · 786 GB',
    'MiMo V2.6 Flash': 'DeepSWE 差 2.1 分',
    'Sage S2.1 Flash': 'SWE 未過 · 無第三方',
    'Tencent Hy4-flash': 'SWE / TB 皆未過',
    'Mistral Large 4': '放不下 · 610 GB',
    'Meta Muse Spark Open': '放不下 · TB 崩盤',
    'Reflection Beam-1.0': '各榜分數偏低',
  };

  function compactFit(text) {
    return text
      .replace(/（[^）]*oMLX[^）]*）/g, '')
      .replace(/（583 GiB）|（568 GiB）/g, '')
      .replace('官方 MXFP4 ', '')
      .replace('官方 NVFP4 ', '')
      .replace('原精度（官方 NVFP4 252.4 GB）', '原精度 NVFP4 252 GB')
      .replace('原精度（FP8 343 GB）', '原精度 FP8 343 GB')
      .replace('原精度（510.3 GB，SSD Engram）', '原精度 510 GB (SSD)')
      .replace('原精度（MXFP4 258.3 GB／oQ4e 242.9 GB）', '原精度 243–258 GB')
      .replace('原精度（FP4 165.9 GB／FP8 301.9 GB）', '原精度 166 / 302 GB')
      .replace('原精度（BF16 59.6 GB／INT4 16.0 GB）', '原精度 60 GB (INT4 16)')
      .replace('原精度（BF16 113.7 GB／FP8 60.2 GB）', '原精度 60–114 GB')
      .replace('FP8 786 GB，1M 放不下', '786 GB 放不下')
      .replace('626 GB放不下', '626 GB 放不下')
      .replace('610 GB放不下', '610 GB 放不下')
      .replace('4-bit 約 496 GiB 放不下', '496 GiB 放不下')
      .trim();
  }

  function compactTb41(tb41) {
    if (!tb41 || tb41 === '—') return '—';
    return tb41
      .replace('（Claude Code, max）', ' (CC)')
      .replace('（mini-swe-agent, max）', ' (max)')
      .replace('（mini-swe-agent, xhigh）', ' (xhigh)')
      .replace('（mini-swe-agent, effort: none）', ' (無推理)');
  }

  let showAllGate = false;
  function renderGate() {
    const t = document.getElementById('gate-table');
    if (!t) return;
    t.replaceChildren();
    const cols = ['模型', '480 GiB', 'DeepSWE v1.1', 'Vals TB4.1', 'tbench.ai TB4.1', '判定'];
    t.append(el('thead', null, el('tr', null, cols.map((h) => el('th', { scope: 'col', text: h })))));
    const tb = el('tbody');
    const rows = showAllGate ? P.gate.rows : P.gate.rows.filter((r) => KEY_GATE_MODELS.has(r.name));
    rows.forEach((r) => {
      const [v, label] = GATE_RESULT[r.result];
      const fitCls = r.fit.ok === true ? 'y' : r.fit.ok === false ? 'n' : '';
      const dsCls = r.deepswe.ok === true ? 'y' : r.deepswe.ok === false ? 'n' : '';
      const dsPrefix = r.deepswe.ok === true ? '✓ ' : (r.deepswe.ok === false ? '✕ ' : '');
      const valsObj = r.valsTb41 || { ok: null, v: '—' };
      const valsCls = valsObj.ok === true ? 'y' : valsObj.ok === false ? 'n' : '';
      const valsPrefix = valsObj.ok === true ? '✓ ' : (valsObj.ok === false ? '✕ ' : '');
      const valsSub = [];
      if (r.vibeCode && r.vibeCode !== '—') valsSub.push('Vibe ' + r.vibeCode);
      if (r.valsIndex && r.valsIndex !== '—') valsSub.push('Idx ' + r.valsIndex);
      const tbObj = (typeof r.tb41 === 'object' && r.tb41) ? r.tb41 : { ok: null, v: r.tb41 || '—' };
      const tbCls = tbObj.ok === true ? 'y' : tbObj.ok === false ? 'n' : '';
      const tbPrefix = tbObj.ok === true ? '✓ ' : (tbObj.ok === false ? '✕ ' : '');
      const shortWhy = GATE_SHORT_WHY[r.name] || (r.why ? r.why.slice(0, 18) : '');

      const verdictCell = el('td', { class: 'gate-verdict-cell' }, [
        el('div', { class: 'gate-verdict-row' }, [
          el('span', { class: 'verdict', 'data-v': v, text: label }),
          shortWhy ? el('span', { class: 'verdict-short', text: shortWhy }) : null,
        ]),
      ]);
      if (r.why && r.why.length > 18) {
        verdictCell.classList.add('has-tip');
        bindTip(verdictCell, r.name + '（' + label + '）', r.why);
      }

      tb.append(el('tr', { class: r.result === 'pass' ? 'pick' : null }, [
        el('th', { scope: 'row', text: r.name }),
        el('td', { class: 'num ' + fitCls, text: (r.fit.ok ? '✓ ' : '✕ ') + compactFit(r.fit.text) }),
        el('td', { class: 'num ' + dsCls }, [
          dsPrefix + r.deepswe.v,
          r.mercor && r.mercor !== '—' ? el('small', { text: 'Mercor ' + r.mercor }) : null,
        ]),
        el('td', { class: 'num ' + valsCls }, [
          valsPrefix + valsObj.v,
          valsSub.length ? el('small', { text: valsSub.join(' · ') }) : null,
        ]),
        el('td', { class: 'num ' + tbCls, text: tbObj.v === '—' ? '—' : tbPrefix + compactTb41(tbObj.v) }),
        verdictCell,
      ]));
    });
    t.append(tb);
  }

  function initGateToggle() {
    document.querySelectorAll('[data-gate-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        showAllGate = btn.dataset.gateFilter === 'all';
        document.querySelectorAll('[data-gate-filter]').forEach((b) => {
          b.setAttribute('aria-pressed', String(b === btn));
        });
        renderGate();
      });
    });
  }

  // ---------- Ch 03: Hero Map, Multiples, Planner, Charts, Quant Table ----------
  function renderHeroAndMultiples() {
    const m = model(P.primary);
    const { q, b } = recBudget(m);
    const wired = P.hardware.wiredRaisedGiB;
    const heroMap = document.getElementById('hero-map');
    if (heroMap) {
      heroMap.append(renderMap(b, {
        wired, size: 'lg', legend: true,
        aria: m.name + ' 主力配置共用 ' + fmtGiB(b.total) + ' GiB，GPU 上限 ' + wired + ' GiB',
      }));
    }
    const heroSub = document.getElementById('hero-map-sub');
    if (heroSub) {
      heroSub.textContent = q.label + ' · ' + ctxText(m.rec.ctx) + ' · RAM ' + fmtGiB(b.total) + ' / ' + wired + ' GiB';
    }

    const box = document.getElementById('multiples');
    if (!box) return;
    P.models.forEach((cm) => {
      const res = recBudget(cm);
      const st = fitStatus(res.b.total, wired);
      box.append(el('div', { class: 'multiple' }, [
        el('div', { class: 'multiple-head' }, [
          el('span', { class: 'name', text: cm.short }),
          el('span', { class: 'cfg', text: res.q.label + ' · ' + ctxText(cm.rec.ctx) }),
        ]),
        renderMap(res.b, { wired, size: 'sm', ruler: false, aria: cm.name + ' 共用 ' + fmtGiB(res.b.total) + ' GiB' }),
        el('div', { class: 'multiple-total' }, [
          st.icon + ' ', el('b', { text: fmtGiB(res.b.total) }), ' / ' + wired + ' GiB',
          res.b.ssdGiB > 0 ? el('div', { text: 'SSD ' + fmtGiB(res.b.ssdGiB) + ' GiB' }) : null,
        ]),
      ]));
    });
    box.append(el('div', { class: 'multiples-axis' }, ruler()));
  }

  const state = {};
  function radioGroup(container, name, items, current, onChange, rich) {
    container.replaceChildren();
    items.forEach((it) => {
      const input = el('input', { type: 'radio', name, value: it.value });
      input.checked = String(it.value) === String(current);
      input.addEventListener('change', () => onChange(it.value));
      const span = rich ? el('span', null, [it.label, el('small', { text: it.sub })]) : el('span', { text: it.label });
      container.append(el('label', null, [input, span]));
    });
  }

  function setModel(id) {
    const m = model(id);
    const hadFocus = document.activeElement && document.activeElement.name === 'model';
    Object.assign(state, { model: id, quant: m.rec.quant, ctx: m.rec.ctx, kv: m.rec.kv, cache: m.rec.cacheGiB });
    const slider = document.getElementById('p-cache');
    if (slider) slider.value = state.cache;
    buildControls();
    renderPlanner();
    if (hadFocus) {
      const inp = document.querySelector('#p-model input[value="' + id + '"]');
      if (inp) inp.focus();
    }
  }

  function buildControls() {
    const m = model(state.model);
    radioGroup(document.getElementById('p-model'), 'model', P.models.map((x) => ({ value: x.id, label: x.short })), state.model, setModel);
    radioGroup(document.getElementById('p-quant'), 'quant', m.quants.map((q) => ({
      value: q.id,
      label: q.label,
      sub: fmt(q.weightsGB) + ' GB' + (q.ssdGB ? ' · SSD ' + fmt(q.ssdGB) + ' GB' : '') + ' · ' + VERDICT[q.verdict],
    })), state.quant, (v) => { state.quant = v; renderPlanner(); }, true);
    radioGroup(document.getElementById('p-ctx'), 'ctx', m.ctxOptions.map((c) => ({ value: c.tokens, label: c.label })), state.ctx, (v) => { state.ctx = Number(v); renderPlanner(); });
    radioGroup(document.getElementById('p-kv'), 'kv', [{ value: 'bf16', label: 'BF16' }, { value: 'q8', label: '8-bit' }], state.kv, (v) => { state.kv = v; renderPlanner(); });
    const wiredOpts = [
      { value: P.hardware.wiredRaisedGiB, label: '建議 ' + P.hardware.wiredRaisedGiB + ' GiB' },
      { value: Math.round(P.hardware.ramGiB * 0.75), label: '保守 75%（' + Math.round(P.hardware.ramGiB * 0.75) + ' GiB）' },
    ];
    radioGroup(document.getElementById('p-wired'), 'wired', wiredOpts, state.wired, (v) => { state.wired = Number(v); renderPlanner(); });
  }

  function renderPlanner() {
    const m = model(state.model);
    const q = quant(m, state.quant);
    const b = budget(m, q, state.ctx, state.kv, state.cache);
    const st = fitStatus(b.total, state.wired);

    document.getElementById('p-cache-out').textContent = state.cache + ' GiB';
    document.getElementById('p-status').replaceChildren(el('div', { class: 'status-banner', 'data-s': st.s }, [
      el('span', { text: st.icon + ' ' + st.text }),
      el('span', { class: 'why', text: st.why }),
    ]));

    const mapBox = document.getElementById('p-map');
    mapBox.replaceChildren(renderMap(b, { wired: state.wired, size: 'lg', legend: true, aria: '試算結果共用 ' + fmtGiB(b.total) + ' GiB' }));

    const ttftLo = state.ctx / q.prefill.hi, ttftHi = state.ctx / q.prefill.lo;
    const items = [
      ['RAM 合計', fmtGiB(b.total) + ' GiB', '上限 ' + state.wired + ' GiB'],
      ['SSD Offload', b.ssdGiB > 0 ? fmtGiB(b.ssdGiB) + ' GiB' : '0 GiB', b.ssdGiB > 0 ? 'Engram 查表不佔 RAM' : '全權重常駐 RAM'],
      ['KV Cache', fmtGiB(b.parts[1].gib) + ' GiB', ctxText(state.ctx) + ' · ' + (state.kv === 'bf16' ? 'BF16' : '8-bit')],
      ['Decode', range(q.decode.lo, q.decode.hi) + ' tok/s', CONF[q.decode.conf]],
      ['Prefill', range(q.prefill.lo, q.prefill.hi) + ' tok/s', CONF[q.prefill.conf]],
      ['冷啟動讀滿 Context', duration(ttftLo, ttftHi), '無 cache 命中時'],
    ];
    document.getElementById('p-breakdown').replaceChildren(...items.map(([k, v, s]) => el('div', null, [
      el('dt', { text: k }),
      el('dd', null, [v, el('small', { text: s })]),
    ])));

    const notes = ['精度：' + q.quality + '。Runtime：' + q.runtime + '。'];
    if (state.kv === 'q8' && m.id === 'mm') notes.push('MiniMax M3.1 的 8-bit KV 尚未在 Mac 上驗證。');
    if (state.kv === 'q8' && m.id !== 'mm') notes.push('此模型 KV 本身很小，壓成 8-bit 省不了多少空間。');
    document.getElementById('p-notes').textContent = notes.join(' ');
    requestAnimationFrame(() => fitLabels(mapBox));
  }

  function initPlanner() {
    if (!document.getElementById('p-model')) return;
    state.wired = P.hardware.wiredRaisedGiB;
    document.getElementById('p-cache').addEventListener('input', (e) => { state.cache = Number(e.target.value); renderPlanner(); });
    setModel(P.primary);
  }

  function niceMax(v, step) { return Math.ceil(v / step) * step; }

  function renderRangeChart(id, rows, opts) {
    const fig = document.getElementById(id);
    if (!fig) return;
    const body = fig.querySelector('.chart-body');
    const max = niceMax(Math.max(...rows.map((r) => r.hi)) * 1.12, opts.step);
    const ticks = [];
    for (let v = 0; v <= max; v += opts.step) ticks.push(v);
    const pos = (v) => (v / max) * 100;

    const rp = el('div', { class: 'rp' });
    rows.forEach((r) => {
      const plot = el('div', { class: 'rp-plot' });
      ticks.forEach((v) => plot.append(el('div', { class: 'rp-grid' + (v === 0 ? ' zero' : ''), style: { left: pos(v) + '%' } })));
      const left = pos(r.lo);
      const width = Math.max(pos(r.hi) - left, 0);
      plot.append(el('div', { class: 'rp-bar', 'data-c': r.conf, style: { left: left + '%', width: width + '%' } }));
      const valText = opts.format(r.lo, r.hi);
      const valLeft = pos(r.hi);
      const val = el('span', { class: 'rp-val', text: valText + ' · ' + CONF[r.conf] });
      if (valLeft > 64) {
        val.style.right = (100 - left) + '%';
        val.style.paddingRight = '8px';
      } else {
        val.style.left = 'calc(' + valLeft + '% + 6px)';
      }
      plot.append(val);
      const hit = el('div', { class: 'rp-hit', style: { left: '0', right: '0' } });
      bindTip(hit, valText + opts.unit, r.name + '（' + CONF[r.conf] + '）');
      plot.append(hit);
      rp.append(el('div', { class: 'rp-row' }, [
        el('div', { class: 'rp-label' }, [r.name, el('small', { text: r.cfg })]),
        plot,
      ]));
    });
    const axis = el('div', { class: 'rp-axis', 'aria-hidden': 'true' });
    ticks.forEach((v) => axis.append(el('span', { style: { left: pos(v) + '%' }, text: fmt(v) })));
    rp.append(el('div', { class: 'rp-axis-wrap' }, axis));
    body.append(rp);

    const tv = el('table', { class: 'spec-table' }, [
      el('thead', null, el('tr', null, ['模型', opts.colLabel, '類型'].map((h) => el('th', { scope: 'col', text: h })))),
      el('tbody', null, rows.map((r) => el('tr', null, [
        el('th', { scope: 'row', text: r.name }),
        el('td', { class: 'num', text: opts.format(r.lo, r.hi) }),
        el('td', null, confChip(r.conf)),
      ]))),
    ]);
    fig.querySelector('.tv').append(el('div', { class: 'table-wrap' }, tv));
  }

  function renderSpeed() {
    const decodeRows = [];
    const ttftRows = [];
    P.models.forEach((m) => {
      const q = quant(m, m.rec.quant);
      decodeRows.push({ name: m.short, cfg: q.label.split('，')[0], lo: q.decode.lo, hi: q.decode.hi, conf: q.decode.conf });
      ttftRows.push({ name: m.short, cfg: 'Prefill ' + range(q.prefill.lo, q.prefill.hi) + ' tok/s', lo: BENCH_CTX / q.prefill.hi, hi: BENCH_CTX / q.prefill.lo, conf: q.prefill.conf });
    });
    renderRangeChart('chart-decode', decodeRows, { step: 20, unit: ' tok/s', colLabel: 'Decode tok/s', format: (lo, hi) => range(lo, hi) });
    renderRangeChart('chart-ttft', ttftRows, { step: 100, unit: '', colLabel: '256K 冷啟動', format: (lo, hi) => range(Math.round(lo), Math.round(hi)) + ' 秒' });
  }

  function renderQuantTable() {
    const t = document.getElementById('quant-table');
    if (!t) return;
    t.append(el('thead', null, el('tr', null, ['方案', 'RAM 權重', 'SSD', 'Runtime', '速度 tok/s', '判斷'].map((h) => el('th', { scope: 'col', text: h })))));
    P.models.forEach((m) => {
      const tb = el('tbody');
      tb.append(el('tr', null, el('th', { scope: 'colgroup', colspan: '6', class: 'group', text: m.name })));
      m.quants.forEach((q) => {
        tb.append(el('tr', { class: q.verdict === 'rec' ? 'pick' : null }, [
          el('th', { scope: 'row' }, [q.label, el('small', { text: q.repo })]),
          el('td', { class: 'size' }, [fmt(q.weightsGB) + ' GB', el('small', { text: '≈ ' + fmtGiB(gbToGiB(q.weightsGB)) + ' GiB' })]),
          el('td', { class: 'size', text: q.ssdGB ? fmt(q.ssdGB) + ' GB' : '—' }),
          el('td', { text: q.runtime.split('（')[0] }),
          el('td', null, [
            el('div', { class: 'spd' }, [el('span', { class: 'spd-k', text: 'decode' }), range(q.decode.lo, q.decode.hi), ' ', confChip(q.decode.conf)]),
            el('div', { class: 'spd' }, [el('span', { class: 'spd-k', text: 'prefill' }), range(q.prefill.lo, q.prefill.hi), ' ', confChip(q.prefill.conf)]),
          ]),
          el('td', null, [el('span', { class: 'verdict', 'data-v': q.verdict, text: VERDICT[q.verdict] }), q.verdictText ? el('div', { class: 'cell-note', text: q.verdictText }) : null]),
        ]));
      });
      t.append(tb);
    });
  }

  // ---------- Ch 04: Arrival Checklist (localStorage) ----------
  const STEP_KEY = 'local-llm-arrival-steps-v2';
  function initChecklist() {
    const list = document.getElementById('arrival-checklist');
    if (!list) return;
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(STEP_KEY) || '{}'); } catch (e) {}

    const items = Array.from(list.querySelectorAll('li[data-step-id]'));
    const fill = document.getElementById('prog-fill');
    const txt = document.getElementById('prog-text');

    function sync() {
      let done = 0;
      items.forEach((li) => {
        const cb = li.querySelector('.step-check');
        const checked = !!cb.checked;
        li.classList.toggle('is-done', checked);
        if (checked) done++;
      });
      if (fill) fill.style.width = (items.length ? (done / items.length) * 100 : 0) + '%';
      if (txt) txt.textContent = done + ' / ' + items.length + ' 步完成';
      try { localStorage.setItem(STEP_KEY, JSON.stringify(saved)); } catch (e) {}
    }

    items.forEach((li) => {
      const id = li.dataset.stepId;
      const cb = li.querySelector('.step-check');
      cb.checked = !!saved[id];
      cb.addEventListener('change', () => {
        saved[id] = cb.checked;
        sync();
      });
    });

    const resetBtn = document.getElementById('reset-steps');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        saved = {};
        items.forEach((li) => { li.querySelector('.step-check').checked = false; });
        sync();
      });
    }
    sync();
  }

  // ---------- Ch 05: Secondary Rigs Switcher ----------
  function activateRig(rigId) {
    document.querySelectorAll('[data-rig-tab]').forEach((btn) => {
      const on = btn.dataset.rigTab === rigId;
      btn.setAttribute('aria-selected', String(on));
      btn.tabIndex = on ? 0 : -1;
    });
    document.querySelectorAll('[data-rig-panel]').forEach((panel) => {
      panel.hidden = panel.dataset.rigPanel !== rigId;
    });
  }

  function initRigTabs() {
    const tabs = Array.from(document.querySelectorAll('[data-rig-tab]'));
    tabs.forEach((btn, idx) => {
      btn.addEventListener('click', () => activateRig(btn.dataset.rigTab));
      btn.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault();
          const next = tabs[(idx + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
          activateRig(next.dataset.rigTab);
          next.focus();
        }
      });
    });

    document.querySelectorAll('[data-jump-rig]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activateRig(btn.dataset.jumpRig);
        const sec = document.getElementById('other-rigs');
        if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
  }

  // ---------- Ch 06: Sources ----------
  function renderSources() {
    const box = document.getElementById('source-list');
    if (!box) return;
    P.sources.forEach((g) => {
      box.append(el('div', null, [
        el('h4', { text: g.group + '（' + g.items.length + '）' }),
        el('ul', null, g.items.map(([label, href]) => el('li', null, el('a', { href, text: label, target: '_blank', rel: 'noopener' })))),
      ]));
    });
  }

  // ---------- Boot ----------
  renderCandidates();
  renderModelTable();
  renderGate();
  initGateToggle();
  renderHeroAndMultiples();
  initPlanner();
  renderSpeed();
  renderQuantTable();
  initChecklist();
  initRigTabs();
  renderSources();

  requestAnimationFrame(() => fitLabels());
  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => fitLabels(), 120);
  });
})();
