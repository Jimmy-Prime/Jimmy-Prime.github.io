(function () {
  'use strict';

  const { models, budgetGiB, tightGiB } = window.PLAN;
  const byId = id => document.getElementById(id);
  const settings = byId('settings');
  const modelSelect = byId('model');
  const variantSelect = byId('variant');
  const cacheInput = byId('cache');
  const day = 256 * 1024;
  const full = 1024 ** 2;
  const integer = n => n.toLocaleString('en-US');
  const lengthLabel = n => n === full ? '1M' : n % 1024 === 0 ? `${n / 1024}K` : integer(n);
  const decimal = n => n.toFixed(1);
  const score = n => n == null ? '—' : n.toFixed(2);
  const repoURL = v => `https://huggingface.co/${v.repo}`;
  const benchmarkURL = run => 'https://omlx.ai/benchmarks/performance/' + run.id;
  const glmReport = 'https://github.com/sethforprivacy/GLM-5.3-Flash-M5-Ultra-oMLX/issues/2';

  // Single active request. Reserve the entire hot cache even if prefixes can be shared.
  function estimate(model, variant, tokens, bits, cache) {
    const weights = variant.residentGiB ?? (variant.fileGB - (variant.offloadGB ?? 0)) * 1e9 / 2 ** 30;
    const bytes = model.kvBytes * bits / 16;
    const kv = tokens * bytes / 2 ** 30;
    const parts = [
      ['weights', '常駐權重', weights],
      ['kv', 'KV 與固定狀態', kv + model.fixedGiB],
      ['temp', '推論暫存', model.actGiB],
      ['cache', '提示快取', cache],
    ];
    const total = parts.reduce((sum, [, , amount]) => sum + amount, 0);
    return { parts, total, kv, bytes, left: budgetGiB - total };
  }

  const baseline = (model, tokens) => estimate(model, model.variants[0], tokens, 16, model.cacheGiB);
  const half = key => Math.max(...models.map(model => model[key] ?? 0)) / 2;
  const valsMin = half('vals');
  const tbenchMin = half('tbench');

  function renderComparison() {
    const rows = byId('model-rows');
    let position = 0;
    for (const m of models) {
      const daily = baseline(m, day).total;
      const stress = baseline(m, full).total;
      const passesScore = (m.vals != null && m.vals >= valsMin) ||
        (m.tbench != null && m.tbench >= tbenchMin);
      const eligible = daily <= budgetGiB && passesScore;
      if (eligible) position++;
      const rank = !eligible ? '待評測' : position === 1 ? '主力'
        : `第${position.toLocaleString('zh-TW-u-nu-hanidec')}候選`;
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <th scope="row">
          <span class="name">${m.name}</span>
          <span class="descriptor"><b>${rank}</b> · ${m.params} · ${m.variants[0].label}</span>
        </th>
        <td data-label="Vals TB4.1">${score(m.vals)}</td>
        <td data-label="tbench.ai TB4.1">${score(m.tbench)}</td>
        <td data-label="Vibe Code">${score(m.vibe)}</td>
        <td class="compare-memory" data-label="256K / 1M（GiB）">
          <div class="mini-bar" aria-hidden="true">
            <span style="width:${daily * 100 / budgetGiB}%"></span>
            <span style="width:${(stress - daily) * 100 / budgetGiB}%"></span>
          </div>
          <span class="pair">${decimal(daily)} / ${decimal(stress)}</span>
        </td>
        <td class="jump"><a href="#planner" aria-label="試算 ${m.name}">試算<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3 3 13 13M4 13h9V4" fill="none" stroke="currentColor" stroke-width="1.5"/></svg></a></td>`;
      tr.querySelector('a').addEventListener('click', event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        selectModel(m);
        byId('planner-title').focus({ preventScroll: true });
      });
      rows.append(tr);
      modelSelect.add(new Option(m.name, m.id));
    }
    byId('thresholds').textContent = `目前 Vals 約 ${decimal(valsMin)} 分，tbench.ai 約 ${decimal(tbenchMin)} 分。`;
    const disk = models.reduce((sum, m) => sum + m.variants[0].fileGB, 0);
    byId('disk-total').textContent = `五款預設權重若全保留，合計約 ${(disk / 1000).toFixed(2)} TB。`;
  }

  function renderBudget(m, v, tokens, bits, cache) {
    const { parts, total, kv, bytes, left } = estimate(m, v, tokens, bits, cache);
    byId('used').textContent = decimal(total);
    byId('limit').textContent = `/ ${budgetGiB} GiB`;
    byId('capacity').dataset.state = left < 0 ? 'over' : left < tightGiB ? 'tight' : 'ok';
    const status = left < 0 ? `超出預算 ${decimal(-left)} GiB` : `還有 ${decimal(left)} GiB${left < tightGiB ? '，餘裕偏小' : ''}`;
    byId('balance').textContent = `${lengthLabel(tokens)} · ${status}`;
    const scale = Math.max(total, budgetGiB);
    const width = n => `${n * 100 / scale}%`;
    const track = byId('track');
    for (const [key, , amount] of parts) track.querySelector('.' + key).style.width = width(amount);
    track.querySelector('.over-budget').style.width = width(Math.max(0, -left));
    track.classList.toggle('over', left < 0);
    byId('axis-mid').textContent = decimal(scale / 2);
    byId('axis-end').textContent = `${left < 0 ? decimal(scale) : budgetGiB} GiB`;
    byId('breakdown').innerHTML = parts.map(([key, label, n]) =>
      `<div><dt><i aria-hidden="true" class="${key}"></i>${label}</dt><dd>${decimal(n)} GiB</dd></div>`).join('');
    byId('allocation').textContent = `KV 本身約 ${kv.toFixed(2)} GiB。暫存與固定狀態是預留量。`;
    const file = `<a href="${repoURL(v)}">權重檔 ${decimal(v.fileGB)} GB</a>`;
    const ssd = v.offloadGB ? `，其中 ${decimal(v.offloadGB)} GB 的 Engram 由 SSD 供應` : '';
    const note = v.noteUrl ? `<a href="${v.noteUrl}">${v.note}</a>` : v.note;
    byId('weight-info').innerHTML = `${file}${ssd}。${note}`;
    const fit = Math.floor(cache * 2 ** 30 / bytes);
    byId('cache-info').textContent = cache === 0 ? '未替額外的提示快取保留記憶體。' :
      `若只存 KV，${cache} GiB 最多約能存 ${integer(Math.floor(fit / 10000))} 萬個 token。${fit < tokens ? '放不下整個視窗，但仍能重用部分開頭。' : '實際容量還要扣除索引與管理開銷。'}`;
    byId('kv-warning').hidden = bits === 16;
    const source = m.formulaUrl ? ` <a href="${m.formulaUrl}">oMLX 估算公式</a>` : '';
    byId('formula').innerHTML = `${m.name} 的 BF16 KV 每個 token 約 ${integer(m.kvBytes)} bytes。${m.formula}${source} 目前按 ${integer(tokens)} 個 token × ${integer(bytes)} bytes，另加 ${m.fixedGiB} GiB 固定狀態。`;
    const allowance = byId('allowance-note');
    allowance.hidden = !v.run?.peakGiB;
    if (!allowance.hidden) {
      const [n] = v.run.rows.at(-1);
      const residual = v.run.peakGiB - parts[0][2] - m.kvBytes * n / 2 ** 30 - m.fixedGiB;
      allowance.innerHTML = `<a href="${benchmarkURL(v.run)}">GLM 的 ${integer(n)} token 紀錄</a>中，MLX 峰值為 ${v.run.peakGiB} GiB。扣掉檔案換算的權重、BF16 KV 和固定狀態，還有約 ${decimal(residual)} GiB。這裡先為轉換與暫存預留 ${m.actGiB} GiB。`;
    } else {
      allowance.replaceChildren();
    }
    cacheInput.setAttribute('aria-valuetext', `${cache} GiB`);
    byId('cache-value').value = `${cache} GiB`;
  }

  function renderSpeed(m, v, tokens, bits) {
    const { run, cardSample, scenario } = v;
    const title = byId('cold-time');
    const note = byId('speed-note');
    const observations = byId('observations');
    const scope = lengthLabel(tokens);
    const inMinutes = tokens >= 524288;
    const time = rate => {
      const seconds = tokens / rate;
      return inMinutes ? `${decimal(seconds / 60)} 分鐘` : `${Math.round(seconds)} 秒`;
    };
    observations.replaceChildren();
    note.textContent = '';
    if (scenario) {
      const [low, high] = scenario;
      title.textContent = `${scope} 情境試算約 ${time(high)} 到 ${time(low)}。`;
      note.textContent = `尚缺這台機型搭配官方權重的實測。假設讀入維持每秒 ${integer(low)} 到 ${integer(high)} 個 token，僅供安排測試時間，生成速度待測。`;
      return;
    }
    if (!run || run.referenceOnly) {
      title.textContent = '缺少相同權重與載入方式的紀錄，冷讀時間待測。';
    } else {
      // Use the closest measured length below the request. For SSD Engram use
      // the matching model card, not a run with a different offload setting.
      const [length, rate] = run.rows.filter(([n]) => n <= tokens).at(-1);
      const base = cardSample || { tokens: length, rate };
      const source = cardSample ? `<a href="${repoURL(v)}">模型卡的 SSD 測試</a>` : '同機型的社群測試';
      const extrapolated = tokens > base.tokens;
      const stress = tokens === full && extrapolated;
      title.innerHTML = stress
        ? `${scope} 若降速 21%，冷讀約 <strong>${time(base.rate * 0.79)}</strong>。維持原速則約 ${time(base.rate)}。`
        : `${scope} 等速推估約 <strong>${time(base.rate)}</strong>。`;
      note.innerHTML = `以${source}（${lengthLabel(base.tokens)}，${integer(base.rate)} tok/s）換算。` +
        (stress ? `降幅參考 <a href="${glmReport}">GLM oQ4e 從 128K 到 1.04M 的變化</a>，只用來估算等待時間。` : '') +
        (extrapolated ? `${scope} 的實際速度仍待測。` : '') +
        (bits === 8 ? '切換 KV 精度只調整容量估算。' : '');
    }
    if (!run) return;
    const source = benchmarkURL(run);
    observations.innerHTML = `
      <table class="rates">
        <caption><a href="${source}">M5 Ultra 512GB 社群紀錄</a><span>oMLX ${run.setup}。</span></caption>
        <thead><tr><th scope="col">輸入長度</th><th scope="col">讀入 <span>tok/s</span></th><th scope="col">生成 <span>tok/s</span></th></tr></thead>
        <tbody>${run.rows.map(([n, pp, tg]) => `
          <tr><th scope="row">${lengthLabel(n)}</th><td>${integer(pp)}</td><td>${decimal(tg)}</td></tr>`).join('')}
        </tbody>
      </table>`;
    if (m.id === 'glm') {
      observations.insertAdjacentHTML('beforeend', `<p><a href="${glmReport}">1.04M 長文測試</a>用的是修改過的 oMLX 和 oQ4e-mtp。首字約等 600 秒，生成每秒 36.4 到 39.0 個 token。整組 36 次測試有 30 次用完推理額度，仍須另驗答案是否完整。</p>`);
    }
  }

  function renderPlan() {
    const model = models[modelSelect.selectedIndex];
    const variant = model.variants[variantSelect.selectedIndex];
    const tokens = Number(settings.elements.context.value);
    const bits = Number(settings.elements.precision.value);
    renderBudget(model, variant, tokens, bits, Number(cacheInput.value));
    renderSpeed(model, variant, tokens, bits);
  }

  function selectModel(model) {
    modelSelect.value = model.id;
    variantSelect.replaceChildren(...model.variants.map((v, i) => new Option(v.label, i)));
    variantSelect.disabled = model.variants.length === 1;
    cacheInput.value = model.cacheGiB;
    renderPlan();
  }

  function initChecklist() {
    const key = 'local-llm-arrival-steps-v2';
    const boxes = Array.from(byId('checklist').querySelectorAll('input'));
    const reset = byId('reset-steps');
    let previous;
    function showProgress() {
      const done = boxes.filter(box => box.checked).length;
      byId('progress').textContent = `${done} / ${boxes.length} 已完成`;
      reset.disabled = done === 0 && !previous;
      reset.textContent = previous ? '復原勾選' : '清除勾選';
    }
    function save() {
      showProgress();
      const saved = Object.fromEntries(boxes.map(box => [box.value, box.checked]));
      try {
        localStorage.setItem(key, JSON.stringify(saved));
      } catch {
        byId('save-note').textContent = '瀏覽器無法儲存進度，重新整理後勾選會消失。';
      }
    }
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      for (const box of boxes) box.checked = saved?.[box.value] === true;
    } catch {
      byId('save-note').textContent = '無法讀取先前進度，可以重新勾選。';
    }
    byId('checklist').addEventListener('change', () => {
      previous = null;
      save();
    });
    reset.addEventListener('click', () => {
      if (previous) {
        boxes.forEach((box, i) => { box.checked = previous[i]; });
        previous = null;
      } else {
        previous = boxes.map(box => box.checked);
        for (const box of boxes) box.checked = false;
      }
      save();
    });
    showProgress();
  }

  renderComparison();
  settings.addEventListener('change', event => {
    if (event.target === modelSelect) selectModel(models[modelSelect.selectedIndex]);
    else if (event.target !== cacheInput) renderPlan();
  });
  cacheInput.addEventListener('input', () => {
    const model = models[modelSelect.selectedIndex];
    renderBudget(model, model.variants[variantSelect.selectedIndex],
      Number(settings.elements.context.value), Number(settings.elements.precision.value), Number(cacheInput.value));
  });
  byId('reset-plan').addEventListener('click', () => {
    settings.reset();
    selectModel(models[0]);
  });
  selectModel(models[0]);
  initChecklist();
})();
