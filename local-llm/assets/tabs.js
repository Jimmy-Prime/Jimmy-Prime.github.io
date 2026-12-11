// 機隊切換 + Bento 駕駛艙 + 右側檢視抽屜（含組內頁籤與 L2/L3 景深撥盤）+ 跨機隊搜尋 + 互動步驟清單
(function () {
  'use strict';

  const tabs = Array.from(document.querySelectorAll('.fleet-bar [role="tab"]'));
  const panels = tabs.map((t) => document.getElementById(t.getAttribute('aria-controls')));
  const panelNames = new Map(tabs.map((t) => [t.getAttribute('aria-controls'), t.dataset.label || t.textContent.trim()]));

  const inspector = document.getElementById('inspector');
  const backdrop = document.getElementById('inspector-backdrop');
  const insMachine = document.getElementById('ins-machine');
  const insTitle = document.getElementById('ins-title');
  const insSubtabs = document.getElementById('ins-subtabs');
  const insBody = document.getElementById('ins-body');
  const insDepthMeta = document.getElementById('ins-depth-meta');
  const insDepthCount = document.getElementById('ins-depth-count');
  const insDepthToggleAll = document.getElementById('ins-depth-toggle-all');
  const insWideBtn = document.getElementById('ins-wide-btn');
  const insCloseBtn = document.getElementById('ins-close-btn');
  const depthButtons = Array.from(document.querySelectorAll('.depth-dial button'));
  const fullReadBtn = document.getElementById('full-read-toggle');
  const exitFullReadBtn = document.getElementById('exit-full-read');

  // 搜尋面板
  const searchBtn = document.getElementById('search-open-btn');
  const searchModal = document.getElementById('search-modal');
  const searchInput = document.getElementById('search-input');
  const searchResults = document.getElementById('search-results');
  const searchCloseBtn = document.getElementById('search-close-btn');
  const fleetMenuBtn = document.getElementById('fleet-menu-btn');
  const fleetMenuItems = Array.from(document.querySelectorAll('#fleetMenu [data-fleet-pick]'));
  let searchTriggerEl = null;

  // 紀錄每個 section 在 vault 中的原始佔位節點，方便搬移與無損歸還
  const placeholders = new Map();
  let mountedSection = null;
  let activeGroup = null; // { panelId, title, ids: string[], activeId: string, triggerCard: Element|null }
  let depthMode = '2'; // '2' 實戰 | '3' 鑑識

  function pushHash(hash) {
    try { history.pushState(null, '', hash); }
    catch (e) { try { location.hash = hash; } catch (e2) {} }
  }

  function getSectionTitle(sec) {
    if (!sec) return '';
    if (sec.dataset.shortTitle) return sec.dataset.shortTitle;
    const h2 = sec.querySelector('h2');
    return h2 ? h2.textContent.trim() : sec.id;
  }

  function panelOf(node) {
    if (!node) return null;
    if (node.matches && node.matches('[role="tabpanel"]')) return node;
    const direct = node.closest('[role="tabpanel"]');
    if (direct) return direct;
    // 如果節點目前正搬在抽屜裡，從 placeholder 反查原本所屬分頁
    const sec = node.closest('section[id]');
    if (sec && placeholders.has(sec)) {
      return placeholders.get(sec).parentNode.closest('[role="tabpanel"]');
    }
    return null;
  }

  // ---------- 1. 自動化 L3 鑑識區塊打包（Spot Zoom） ----------

  function previewLabelFor(node) {
    if (node.dataset.depthLabel) return node.dataset.depthLabel;
    const h = node.querySelector('h3, strong');
    const raw = (h ? h.textContent : node.textContent).replace(/\s+/g, ' ').trim();
    return raw.length > 46 ? raw.slice(0, 46) + '…' : raw;
  }

  function wrapSpotZoom(node) {
    if (!node || !node.parentNode || node.closest('.spot-zoom-wrap')) return;
    const textLen = node.textContent.replace(/\s+/g, '').length;
    const label = previewLabelFor(node);
    const wrap = document.createElement('div');
    wrap.className = 'spot-zoom-wrap';
    wrap.dataset.spotOpen = 'false';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'spot-zoom-toggle';
    btn.setAttribute('aria-expanded', 'false');

    const left = document.createElement('span');
    left.className = 'sz-left';
    const badge = document.createElement('span');
    badge.className = 'sz-badge';
    badge.textContent = 'L3 鑑識';
    const prev = document.createElement('span');
    prev.className = 'sz-preview';
    prev.textContent = label + '（約 ' + textLen + ' 字）';
    left.append(badge, prev);

    const act = document.createElement('span');
    act.className = 'sz-action';
    act.textContent = '+ 展開';

    btn.append(left, act);

    const content = document.createElement('div');
    content.className = 'spot-zoom-content';

    node.parentNode.insertBefore(wrap, node);
    content.appendChild(node);
    wrap.append(btn, content);

    btn.addEventListener('click', () => {
      if (depthMode === '3') {
        // 在 L3 模式點擊，切回 L2 並收合這一塊
        setDepthMode('2');
        wrap.dataset.spotOpen = 'false';
        btn.setAttribute('aria-expanded', 'false');
        act.textContent = '+ 展開';
        return;
      }
      const next = wrap.dataset.spotOpen !== 'true';
      wrap.dataset.spotOpen = next ? 'true' : 'false';
      btn.setAttribute('aria-expanded', next ? 'true' : 'false');
      act.textContent = next ? '− 收合' : '+ 展開';
      if (next && window.__fitMaps) requestAnimationFrame(() => window.__fitMaps(wrap));
    });
  }

  function enhanceDepthLayers() {
    // 1) 更新紀錄：保留最新 3 筆在 L2，較早歷史自動打包進一個 L3 區塊
    document.querySelectorAll('section[id$="changelog"]').forEach((sec) => {
      const h3s = Array.from(sec.querySelectorAll(':scope > h3'));
      if (h3s.length <= 3) return;
      const olderBox = document.createElement('div');
      olderBox.dataset.depth = '3';
      olderBox.dataset.depthLabel = '較早的更新紀錄（共 ' + (h3s.length - 3) + ' 次歷史變動）';
      const fourth = h3s[3];
      sec.insertBefore(olderBox, fourth);
      let cur = fourth;
      while (cur) {
        const next = cur.nextSibling;
        olderBox.appendChild(cur);
        cur = next;
      }
    });

    // 2) 標記好的 data-depth="3" 與較長的 .note（> 140 字）
    document.querySelectorAll('.sections-vault section').forEach((sec) => {
      const explicit = Array.from(sec.querySelectorAll('[data-depth="3"]'));
      explicit.forEach((n) => wrapSpotZoom(n));

      const notes = Array.from(sec.querySelectorAll(':scope > p.note'));
      notes.forEach((p) => {
        if (p.closest('.spot-zoom-wrap')) return;
        const len = p.textContent.replace(/\s+/g, '').length;
        if (len >= 140) {
          p.dataset.depthLabel = '方法學註記與資料來源細節';
          wrapSpotZoom(p);
        }
      });
    });
  }

  function updateDepthMeta() {
    if (!mountedSection) {
      insDepthMeta.hidden = true;
      return;
    }
    const wraps = mountedSection.querySelectorAll('.spot-zoom-wrap');
    if (wraps.length === 0) {
      insDepthMeta.hidden = true;
      return;
    }
    insDepthMeta.hidden = false;
    if (depthMode === '3') {
      insDepthCount.textContent = '目前為 L3 完整鑑識（已展開本節全部 ' + wraps.length + ' 處深讀）';
      insDepthToggleAll.textContent = '切回 L2 精簡實戰';
    } else {
      insDepthCount.textContent = '目前為 L2 實戰視圖（已收合 ' + wraps.length + ' 處鑑識註記，可單點展開）';
      insDepthToggleAll.textContent = '展開本節全部鑑識';
    }
  }

  function setDepthMode(mode) {
    depthMode = mode === '3' ? '3' : '2';
    document.documentElement.setAttribute('data-depth-mode', depthMode);
    depthButtons.forEach((b) => b.setAttribute('aria-pressed', b.dataset.depth === depthMode ? 'true' : 'false'));
    // 更新每張 spot-zoom 按鈕狀態文字
    document.querySelectorAll('.spot-zoom-wrap').forEach((w) => {
      const act = w.querySelector('.sz-action');
      const btn = w.querySelector('.spot-zoom-toggle');
      if (!act || !btn) return;
      if (depthMode === '3') {
        act.textContent = '已展開';
        btn.setAttribute('aria-expanded', 'true');
      } else {
        const open = w.dataset.spotOpen === 'true';
        act.textContent = open ? '− 收合' : '+ 展開';
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      }
    });
    updateDepthMeta();
    if (window.__fitMaps) requestAnimationFrame(() => window.__fitMaps(insBody));
  }

  depthButtons.forEach((b) => b.addEventListener('click', () => setDepthMode(b.dataset.depth)));
  if (insDepthToggleAll) {
    insDepthToggleAll.addEventListener('click', () => setDepthMode(depthMode === '3' ? '2' : '3'));
  }

  // ---------- 2. 抽屜 DOM 搬移與歸還 ----------

  function unmountCurrentSection() {
    if (!mountedSection) return;
    const ph = placeholders.get(mountedSection);
    if (ph && ph.parentNode) {
      ph.parentNode.insertBefore(mountedSection, ph);
    }
    mountedSection = null;
  }

  function mountSectionById(id) {
    const sec = document.getElementById(id);
    if (!sec || sec.tagName !== 'SECTION') return null;

    if (mountedSection && mountedSection !== sec) {
      unmountCurrentSection();
    }
    if (!placeholders.has(sec)) {
      const ph = document.createComment('section-home:' + id);
      sec.parentNode.insertBefore(ph, sec);
      placeholders.set(sec, ph);
    }
    if (mountedSection !== sec) {
      insBody.replaceChildren(sec);
      mountedSection = sec;
    }
    insBody.scrollTop = 0;
    updateDepthMeta();
    requestAnimationFrame(() => {
      window.dispatchEvent(new Event('resize'));
      if (window.__fitMaps) window.__fitMaps(insBody);
    });
    return sec;
  }

  function clearActiveCards() {
    document.querySelectorAll('.bento-card.is-active').forEach((c) => c.classList.remove('is-active'));
  }

  function openInspector(panelId, groupTitle, sectionIds, focusId, triggerCard) {
    // 若在全文模式，先離開全文模式再進抽屜
    if (document.body.classList.contains('full-read-mode')) {
      setFullReadMode(false);
    }
    const ids = sectionIds.filter((id) => document.getElementById(id));
    if (ids.length === 0) return;
    const activeId = focusId && ids.includes(focusId) ? focusId : ids[0];

    activeGroup = { panelId, title: groupTitle, ids, activeId, triggerCard: triggerCard || null };
    clearActiveCards();
    if (triggerCard && triggerCard.classList.contains('bento-card')) {
      triggerCard.classList.add('is-active');
    }

    insMachine.textContent = panelNames.get(panelId) || '';
    insTitle.textContent = groupTitle || getSectionTitle(document.getElementById(activeId));

    // 建立組內子頁籤
    if (ids.length > 1) {
      insSubtabs.hidden = false;
      insSubtabs.replaceChildren();
      ids.forEach((sid) => {
        const sec = document.getElementById(sid);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'ins-subtab';
        btn.setAttribute('role', 'tab');
        btn.setAttribute('aria-selected', sid === activeId ? 'true' : 'false');
        btn.textContent = getSectionTitle(sec);
        btn.addEventListener('click', () => {
          activeGroup.activeId = sid;
          insSubtabs.querySelectorAll('.ins-subtab').forEach((b) => b.setAttribute('aria-selected', b === btn ? 'true' : 'false'));
          mountSectionById(sid);
          pushHash('#' + sid);
        });
        insSubtabs.appendChild(btn);
      });
    } else {
      insSubtabs.hidden = true;
      insSubtabs.replaceChildren();
    }

    mountSectionById(activeId);
    document.body.classList.add('inspector-open');
    inspector.setAttribute('aria-hidden', 'false');
    if (insCloseBtn) requestAnimationFrame(() => insCloseBtn.focus({ preventScroll: true }));

    // 重新計算左側記憶體地圖標籤寬度
    setTimeout(() => {
      window.dispatchEvent(new Event('resize'));
      if (window.__fitMaps) window.__fitMaps();
    }, 240);
  }

  function closeInspector(updateUrl) {
    if (!document.body.classList.contains('inspector-open')) return;
    const restoreEl = activeGroup && activeGroup.triggerCard;
    document.body.classList.remove('inspector-open', 'inspector-wide');
    inspector.setAttribute('aria-hidden', 'true');
    if (insWideBtn) insWideBtn.setAttribute('aria-pressed', 'false');
    unmountCurrentSection();
    clearActiveCards();
    const curPanel = panels.find((p) => !p.hidden);
    if (updateUrl && curPanel) pushHash('#' + curPanel.id);
    activeGroup = null;
    if (restoreEl && typeof restoreEl.focus === 'function') restoreEl.focus({ preventScroll: true });
    setTimeout(() => {
      window.dispatchEvent(new Event('resize'));
      if (window.__fitMaps) window.__fitMaps();
    }, 240);
  }

  if (insCloseBtn) insCloseBtn.addEventListener('click', () => closeInspector(true));
  if (backdrop) backdrop.addEventListener('click', () => closeInspector(true));
  if (insWideBtn) {
    insWideBtn.addEventListener('click', () => {
      const wide = document.body.classList.toggle('inspector-wide');
      insWideBtn.setAttribute('aria-pressed', wide ? 'true' : 'false');
      insWideBtn.title = wide ? '還原抽屜寬度' : '加寬抽屜以便瀏覽大表格';
      setTimeout(() => {
        window.dispatchEvent(new Event('resize'));
        if (window.__fitMaps) window.__fitMaps();
      }, 220);
    });
  }

  // ---------- 3. 機隊分頁切換與全文模式 ----------

  function activatePanel(panel, keepInspector) {
    if (!panel) return;
    if (!keepInspector) closeInspector(false);
    panels.forEach((p, i) => {
      const on = p === panel;
      p.hidden = !on;
      tabs[i].setAttribute('aria-selected', on ? 'true' : 'false');
      tabs[i].tabIndex = on ? 0 : -1;
      if (on && fleetMenuBtn) fleetMenuBtn.textContent = tabs[i].textContent.trim();
    });
    fleetMenuItems.forEach((btn) => {
      const active = btn.dataset.fleetPick === panel.id;
      if (active) btn.setAttribute('aria-current', 'true');
      else btn.removeAttribute('aria-current');
    });
    requestAnimationFrame(() => {
      window.dispatchEvent(new Event('resize'));
      if (window.__fitMaps) window.__fitMaps(panel);
    });
  }

  function setFullReadMode(on) {
    if (on) {
      closeInspector(false);
      document.body.classList.add('full-read-mode');
      setDepthMode('3');
    } else {
      document.body.classList.remove('full-read-mode');
    }
    if (fullReadBtn) fullReadBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    requestAnimationFrame(() => {
      window.dispatchEvent(new Event('resize'));
      if (window.__fitMaps) window.__fitMaps();
    });
  }

  if (fullReadBtn) {
    fullReadBtn.addEventListener('click', () => {
      setFullReadMode(!document.body.classList.contains('full-read-mode'));
    });
  }
  if (exitFullReadBtn) {
    exitFullReadBtn.addEventListener('click', () => setFullReadMode(false));
  }

  // 依 sectionId 找到其歸屬的駕駛艙卡片（讓組內頁籤與標題一致）
  function findCardForSection(panel, secId) {
    if (!panel) return null;
    const triggers = panel.querySelectorAll('[data-open-sections]');
    for (const tr of triggers) {
      const ids = tr.dataset.openSections.split(',').map((s) => s.trim());
      if (ids.includes(secId)) return tr;
    }
    return null;
  }

  function navigateToHash(hash, push) {
    const clean = decodeURIComponent((hash || '').replace(/^#/, ''));
    if (!clean) {
      const def = document.getElementById('mac') || panels[0];
      activatePanel(def, false);
      return;
    }
    const target = document.getElementById(clean);
    if (!target) {
      activatePanel(document.getElementById('mac') || panels[0], false);
      return;
    }

    // 1) 目標是分頁本身（#fleet, #mac, #duo, #m1p, #sff）
    if (target.matches('[role="tabpanel"]')) {
      activatePanel(target, false);
      window.scrollTo({ top: 0, behavior: 'instant' });
      if (push) pushHash('#' + target.id);
      return;
    }

    // 2) 目標是某個分頁內的 section 或 summary
    const p = panelOf(target);
    if (!p) return;

    if (clean.endsWith('summary') || clean === 'main' || clean.endsWith('-main')) {
      activatePanel(p, false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      if (push) pushHash('#' + p.id);
      return;
    }

    const sec = target.tagName === 'SECTION' ? target : target.closest('section[id]');
    if (!sec) {
      activatePanel(p, false);
      return;
    }

    // 如果在全文模式，切分頁後直接捲過去
    if (document.body.classList.contains('full-read-mode')) {
      activatePanel(p, false);
      requestAnimationFrame(() => sec.scrollIntoView({ behavior: 'smooth' }));
      if (push) pushHash('#' + sec.id);
      return;
    }

    // 正常駕駛艙模式：切分頁並打開對應抽屜
    const samePanel = !p.hidden;
    activatePanel(p, samePanel);
    const card = findCardForSection(p, sec.id);
    if (card) {
      const ids = card.dataset.openSections.split(',').map((s) => s.trim());
      openInspector(p.id, card.dataset.groupTitle || getSectionTitle(sec), ids, sec.id, card);
    } else {
      openInspector(p.id, getSectionTitle(sec), [sec.id], sec.id, null);
    }
    if (push) pushHash('#' + sec.id);
  }

  // 綁定機隊分頁按鈕
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => {
      const pid = panels[i].id;
      activatePanel(panels[i], false);
      window.scrollTo({ top: 0, behavior: 'instant' });
      pushHash('#' + pid);
    });
    tab.addEventListener('keydown', (e) => {
      const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!d) return;
      e.preventDefault();
      const next = tabs[(i + d + tabs.length) % tabs.length];
      next.focus();
      next.click();
    });
  });

  // 綁定所有觸發抽屜或跳轉機隊的按鈕／卡片
  document.addEventListener('click', (e) => {
    // 1) 總覽卡跳轉到特定機器
    const jumpTab = e.target.closest('[data-jump-panel]');
    if (jumpTab && !e.target.closest('a')) {
      const pid = jumpTab.dataset.jumpPanel;
      const focusSec = jumpTab.dataset.jumpSection;
      navigateToHash('#' + (focusSec || pid), true);
      return;
    }

    // 2) 駕駛艙卡片／晶片／決策卡開啟抽屜
    const trigger = e.target.closest('[data-open-sections]');
    if (trigger && !e.target.closest('a')) {
      const panel = trigger.closest('[role="tabpanel"]');
      if (!panel) return;
      const ids = trigger.dataset.openSections.split(',').map((s) => s.trim());
      const focusId = trigger.dataset.focusSection || ids[0];
      const title = trigger.dataset.groupTitle || '';
      openInspector(panel.id, title, ids, focusId, trigger);
      pushHash('#' + focusId);
      return;
    }

    // 3) 站內 # 連結智慧路由
    const a = e.target.closest('a[href^="#"]');
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const href = a.getAttribute('href');
    if (href.length <= 1) return;
    e.preventDefault();
    navigateToHash(href, true);
  });

  fleetMenuItems.forEach((btn) => {
    btn.addEventListener('click', () => {
      const pid = btn.dataset.fleetPick;
      const target = document.getElementById(pid);
      if (!target) return;
      activatePanel(target, false);
      window.scrollTo({ top: 0, behavior: 'instant' });
      pushHash('#' + pid);
    });
  });

  // 鍵盤無障礙：彈窗焦點迴圈與快捷鍵
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Tab' && window.Prime && window.Prime.trapDialogTab) {
      if (!searchModal.hidden) { window.Prime.trapDialogTab(e, searchModal); return; }
      if (document.body.classList.contains('inspector-open')) { window.Prime.trapDialogTab(e, inspector); return; }
    }
    if (e.key === 'Escape') {
      if (!searchModal.hidden) { closeSearch(); return; }
      if (document.body.classList.contains('inspector-open')) { closeInspector(true); return; }
    }
    if ((e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) {
      e.preventDefault();
      openSearch();
    }
  });

  window.addEventListener('popstate', () => navigateToHash(location.hash, false));
  window.addEventListener('hashchange', () => navigateToHash(location.hash, false));

  // ---------- 4. 跨機隊即時搜尋 ----------

  function buildSearchIndex() {
    const items = [];
    panels.forEach((p) => {
      if (!p || p.id === 'fleet') return;
      const rigName = panelNames.get(p.id) || p.id;
      // 收集該分頁全部 section（包含目前正掛在抽屜裡的）
      const secs = new Set(Array.from(p.querySelectorAll('.sections-vault section[id]')));
      if (mountedSection && panelOf(mountedSection) === p) secs.add(mountedSection);
      secs.forEach((sec) => {
        const title = getSectionTitle(sec);
        const text = sec.textContent.replace(/\s+/g, ' ').trim();
        items.push({ panelId: p.id, rigName, secId: sec.id, title, text, textLower: text.toLowerCase() });
      });
    });
    return items;
  }

  let searchIndex = null;

  function openSearch() {
    searchTriggerEl = document.activeElement;
    if (!searchIndex) searchIndex = buildSearchIndex();
    searchModal.hidden = false;
    searchInput.value = '';
    renderSearchResults('');
    requestAnimationFrame(() => searchInput.focus());
  }

  function closeSearch(restoreFocus) {
    searchModal.hidden = true;
    if (restoreFocus !== false && searchTriggerEl && typeof searchTriggerEl.focus === 'function') {
      searchTriggerEl.focus({ preventScroll: true });
    }
    searchTriggerEl = null;
  }

  function highlightAndScrollInInspector(query) {
    if (!mountedSection || !query) return;
    const q = query.toLowerCase();
    // 若命中藏在未展開的 spot-zoom 區塊內，自動展開該塊
    mountedSection.querySelectorAll('.spot-zoom-wrap').forEach((w) => {
      if (w.textContent.toLowerCase().includes(q)) {
        w.dataset.spotOpen = 'true';
        const btn = w.querySelector('.spot-zoom-toggle');
        const act = w.querySelector('.sz-action');
        if (btn) btn.setAttribute('aria-expanded', 'true');
        if (act && depthMode === '2') act.textContent = '− 收合';
      }
    });
    const candidates = mountedSection.querySelectorAll('h2, h3, p, li, tr');
    for (const el of candidates) {
      if (el.textContent.toLowerCase().includes(q)) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.classList.remove('flash-hit');
        void el.offsetWidth;
        el.classList.add('flash-hit');
        break;
      }
    }
  }

  function renderSearchResults(rawQuery) {
    const q = rawQuery.trim();
    searchResults.replaceChildren();
    if (!q) {
      const hint = document.createElement('div');
      hint.className = 'search-empty';
      hint.textContent = '輸入關鍵字搜尋 4 台機器的全部章節（例如：Ergo、30944、CED、RDMA、3060、Claude Code、Unsloth）';
      searchResults.appendChild(hint);
      return;
    }
    const qLower = q.toLowerCase();
    const hits = [];
    for (const it of searchIndex) {
      const idx = it.textLower.indexOf(qLower);
      const titleHit = it.title.toLowerCase().includes(qLower);
      if (idx === -1 && !titleHit) continue;
      const start = Math.max(0, idx - 34);
      const end = Math.min(it.text.length, (idx === -1 ? 0 : idx) + q.length + 66);
      hits.push({ ...it, score: titleHit ? 0 : 1, idx, start, end });
    }
    hits.sort((a, b) => a.score - b.score);

    if (hits.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'search-empty';
      empty.textContent = '找不到符合「' + q + '」的內容';
      searchResults.appendChild(empty);
      return;
    }

    hits.slice(0, 18).forEach((h) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'search-hit';

      const top = document.createElement('div');
      top.className = 'search-hit-top';
      const ttl = document.createElement('span');
      ttl.className = 'search-hit-title';
      ttl.textContent = h.title;
      const rig = document.createElement('span');
      rig.className = 'search-hit-rig';
      rig.textContent = h.rigName;
      top.append(ttl, rig);

      const snip = document.createElement('div');
      snip.className = 'search-hit-snip';
      const rawSnip = (h.start > 0 ? '…' : '') + h.text.slice(h.start, h.end) + (h.end < h.text.length ? '…' : '');
      // 用安全的文字節點高亮命中字
      const lowerSnip = rawSnip.toLowerCase();
      const pos = lowerSnip.indexOf(qLower);
      if (pos !== -1) {
        snip.append(
          document.createTextNode(rawSnip.slice(0, pos)),
          Object.assign(document.createElement('mark'), { textContent: rawSnip.slice(pos, pos + q.length) }),
          document.createTextNode(rawSnip.slice(pos + q.length))
        );
      } else {
        snip.textContent = rawSnip;
      }

      btn.append(top, snip);
      btn.addEventListener('click', () => {
        closeSearch(false);
        navigateToHash('#' + h.secId, true);
        setTimeout(() => highlightAndScrollInInspector(q), 120);
      });
      searchResults.appendChild(btn);
    });
  }

  if (searchBtn) searchBtn.addEventListener('click', openSearch);
  if (searchCloseBtn) searchCloseBtn.addEventListener('click', closeSearch);
  if (searchModal) {
    searchModal.addEventListener('click', (e) => { if (e.target === searchModal) closeSearch(); });
  }
  if (searchInput) searchInput.addEventListener('input', (e) => renderSearchResults(e.target.value));

  // ---------- 5. 互動步驟清單（localStorage 進度同步） ----------

  const STEP_STORE = 'local-llm-steps-v1';
  function loadStepState() {
    try { return JSON.parse(localStorage.getItem(STEP_STORE) || '{}'); }
    catch (e) { return {}; }
  }
  function saveStepState(map) {
    try { localStorage.setItem(STEP_STORE, JSON.stringify(map)); } catch (e) {}
  }

  function initChecklists() {
    const saved = loadStepState();
    const stepLists = document.querySelectorAll('ol.steps');
    stepLists.forEach((ol) => {
      const sec = ol.closest('section[id]');
      if (!sec) return;
      const items = Array.from(ol.querySelectorAll(':scope > li'));
      const updateProgress = () => {
        let done = 0;
        items.forEach((li) => { if (li.classList.contains('step-done')) done++; });
        const fill = document.querySelector('[data-prog-fill="' + sec.id + '"]');
        const txt = document.querySelector('[data-prog-text="' + sec.id + '"]');
        if (fill) fill.style.width = (items.length ? Math.round((done / items.length) * 100) : 0) + '%';
        if (txt) txt.textContent = done + ' / ' + items.length + ' 步完成';
      };

      items.forEach((li, idx) => {
        const key = sec.id + ':' + idx;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'step-check';
        btn.setAttribute('aria-label', '標記第 ' + (idx + 1) + ' 步為完成');
        btn.textContent = '✓';
        if (saved[key]) {
          li.classList.add('step-done');
          btn.setAttribute('aria-pressed', 'true');
        } else {
          btn.setAttribute('aria-pressed', 'false');
        }
        btn.addEventListener('click', () => {
          const isDone = li.classList.toggle('step-done');
          btn.setAttribute('aria-pressed', isDone ? 'true' : 'false');
          const cur = loadStepState();
          if (isDone) cur[key] = true; else delete cur[key];
          saveStepState(cur);
          updateProgress();
        });
        li.prepend(btn);
      });
      updateProgress();
    });
  }

  // ---------- 動態同步 Header 高度（讓桌機抽屜精準對齊頂部導覽列下方） ----------

  function syncHeaderHeight() {
    const hdr = document.querySelector('.site-header');
    if (hdr) document.documentElement.style.setProperty('--header-h', hdr.offsetHeight + 'px');
  }
  syncHeaderHeight();
  window.addEventListener('resize', syncHeaderHeight);

  // ---------- 啟動 ----------
  document.querySelectorAll('.table-wrap').forEach((w) => w.setAttribute('data-keyboard-scroll', ''));
  enhanceDepthLayers();
  setDepthMode('2');
  initChecklists();

  if (location.hash.length > 1) {
    navigateToHash(location.hash, false);
    window.addEventListener('load', () => navigateToHash(location.hash, false), { once: true });
  } else {
    activatePanel(document.getElementById('mac') || panels[0], false);
  }
})();
