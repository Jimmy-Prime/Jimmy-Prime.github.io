import { escapeHtml, setHtml } from './dom-safe.js';
import { places as addresses } from './atlas.js';
import { monument } from './orrery.js';
import { createScene } from './scene.js';
export { prepareMaterials } from './surfaces.js';

const symbols = {
  slower: 'M11 5L3 12L11 19Z M21 5L13 12L21 19Z',
  faster: 'M3 5L11 12L3 19Z M13 5L21 12L13 19Z',
  pause: 'M8 5V19 M16 5V19',
  play: 'M6 4L19 12L6 20Z',
  book: 'M12 6Q8 3 2 5V20Q8 18 12 21Q16 18 22 20V5Q16 3 12 6V21',
  home: 'M3 9V4H8 M16 4H21V9 M21 15V20H16 M8 20H3V15 M9 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0',
  show: 'M2 12Q12 -3 22 12Q12 27 2 12Z M9 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0',
  q: 'M8 6L3 11L8 16 M3 11C6 4 21 5 21 12Q21 17 12 18',
  e: 'M16 6L21 11L16 16 M21 11C18 4 3 5 3 12Q3 17 12 18',
  '+': 'M5 12H19 M12 5V19', '-': 'M5 12H19', close: 'M6 6L18 18 M18 6L6 18',
};
const icon = key => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${symbols[key]}"/></svg>`;
const tool = (key, label, attr = '') => `<button type="button" data-tool="${key}" title="${label}" aria-label="${label}" ${attr}>${icon(key)}</button>`;
const crest = `<svg class="town-crest" viewBox="0 0 38 46" aria-hidden="true">
  <path fill="#13110f" stroke="#d4b36f" d="M2 4L19 1L36 4V24Q36 35 19 44Q2 35 2 24Z"/>
  <path fill="#d4b36f" stroke="none" d="M19 5L20.4 9L24 10L20.4 11L19 15L17.6 11L14 10L17.6 9Z
    M7 25V15L11 18H14L17 15V24Q12 30 7 25 M21 25V15L24 18H27L31 15V24Q26 30 21 25 M14 32H24L19 37Z"/>
</svg>`;

function directory(places) {
  return places.filter(p => p.landmark).map(route => `<section><h3><span>${route.thread}</span>${route.name}</h3>
    ${places.filter(p => p.name === route.name).map(p => `<button type="button" data-place="${places.indexOf(p)}">
      ${p.title}<small>${escapeHtml(p.subject)}</small></button>`).join('')}</section>`).join('');
}

export function mountTown(root) {
  const places = [...addresses, monument];
  let show = false;
  const abort = new AbortController();
  const { signal } = abort;
  setHtml(root, `
    <canvas class="town-map" aria-label="雙貓城立體地圖，亦可透過城鎮誌探索"></canvas>
    <div class="town-labels"></div>
    <button type="button" class="town-sun" aria-label="擎日天儀" data-place="${places.indexOf(monument)}"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><ellipse cx="12" cy="12" rx="11" ry="4" transform="rotate(-40 12 12)"/><circle cx="12" cy="12" r="1.6"/></svg><span>擎日天儀</span></button>
    <div class="town-clock" role="group" aria-label="城鎮時間">
      <time role="timer" title="雙貓城時間"></time><span class="town-rate"></span>
      ${tool('slower', '減速')}${tool('pause', '暫停時間')}${tool('faster', '加速')}
    </div>
    <div class="town-hud">
      <div class="town-titlebar">
        <span class="town-brand">${crest}<h1>雙貓城</h1></span>
        <button class="town-book" type="button" aria-label="城鎮誌" aria-controls="townIndex" aria-expanded="false">
          ${icon('book')}<span>城鎮誌</span>
        </button>
      </div>
      <div class="town-tools" role="group" aria-label="視角">
        ${tool('show', '地名', `aria-pressed="${show}"`)}${tool('q', '向左旋轉 (Q)')}${tool('e', '向右旋轉 (E)')}
        ${tool('-', '縮小')}${tool('+', '放大')}${tool('home', '回到全景 (Home)')}
      </div>
    </div>
    <p class="town-guide"><span>拖曳旋轉　右鍵平移　滾輪縮放　點建築看故事　F 切換船艇</span><span>單指旋轉　雙指移動與縮放　輕點建築或船艇</span></p>
    <section class="town-panel town-index" id="townIndex" hidden>
      <header><h2>城鎮誌</h2>${tool('close', '收起城鎮誌')}</header>
      <div class="town-list">${directory(places)}<button data-place="${places.indexOf(monument)}">擎日天儀<small>日輪廣場 · 紀念碑</small></button></div>
    </section>
    <section class="town-panel town-story" aria-live="polite" hidden></section>`);
  const $ = selector => root.querySelector(selector);
  const book = $('.town-book');
  const index = $('#townIndex');
  const story = $('.town-story');
  const labels = $('.town-labels');
  const eye = $('[data-tool="show"]');
  const canvas = $('canvas');
  const clock = $('.town-clock time');
  const pause = $('[data-tool="pause"]');
  function displayTime(minutes) {
    const pad = n => String(n).padStart(2, '0');
    clock.textContent = pad(Math.floor(minutes / 60)) + ':' + pad(minutes % 60);
  }
  function displayRate(rate, paused) {
    $('.town-rate').textContent = rate + '×';
    $('[data-tool="slower"]').disabled = rate === .25;
    $('[data-tool="faster"]').disabled = rate === 4;
    pause.title = paused ? '繼續時間' : '暫停時間';
    pause.setAttribute('aria-label', pause.title);
    setHtml(pause, icon(paused ? 'play' : 'pause'));
  }
  let current, map;
  const routes = places.filter(p => p.landmark);
  const pins = routes.map(route => {
    const pin = document.createElement('button');
    pin.type = 'button';
    pin.hidden = true;
    pin.className = 'town-pin';
    pin.dataset.thread = route.thread;
    pin.dataset.place = places.indexOf(route);
    pin.textContent = route.name;
    pin.title = `${route.thread} · ${route.title}`;
    labels.append(pin);
    return pin;
  });
  const tip = document.createElement('div');
  tip.className = 'town-tip';
  tip.hidden = true;
  labels.append(tip);

  // Measure controls only when the viewport or an open panel changes.
  // Reading layout between pin writes would force a reflow while orbiting.
  const controls = root.querySelectorAll('.town-clock, .town-sun, .town-hud, .town-guide, .town-panel');
  let labelBounds;
  function positionLabels(project, hovered, selected, width, height) {
    const active = hovered || (show && selected);
    if (!active && !show && tip.hidden && pins.every(pin => pin.hidden)) return;
    if (labelBounds?.width !== width || labelBounds.height !== height) {
      const origin = canvas.getBoundingClientRect();
      const blocked = Array.from(controls, el => el.getBoundingClientRect())
        .filter(r => r.width && r.height)
        .map(r => ({
          left: r.left - origin.left - 46, right: r.right - origin.left + 46,
          top: r.top - origin.top - 10, bottom: r.bottom - origin.top + 4
        }));
      labelBounds = { width, height, blocked };
    }
    const used = [];
    const position = (el, p) => {
      const [x, y] = project(p);
      const top = y - (el === tip ? 30 : 44);
      const fits = x > 42 && x < width - 42 && top > 0 && y < height - 6 &&
        !labelBounds.blocked.some(r => x > r.left && x < r.right && y > r.top && top < r.bottom);
      const hidden = !fits || used.some(([u, v]) => Math.abs(x - u) < 94 && Math.abs(y - v) < 52);
      if (el.hidden !== hidden) el.hidden = hidden;
      if (!el.hidden) {
        el.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px) translate(-50%,-100%)`;
        used.push([x, y]);
      }
    };
    if (active) {
      if (tip.textContent !== active.title) tip.textContent = active.title;
      position(tip, active);
    } else if (!tip.hidden) tip.hidden = true;
    pins.forEach((el, i) => {
      if (show && !selected && routes[i] !== hovered) position(el, routes[i]);
      else if (!el.hidden) el.hidden = true;
    });
  }

  function toggleIndex(open) {
    labelBounds = null;
    index.hidden = !open;
    book.setAttribute('aria-expanded', String(open));
    story.hidden = open || !current || !!current.craft;
    map?.requestDraw();
    if (open) $('header button').focus({ preventScroll: true });
  }
  function select(p) {
    if (!index.hidden && !p) { toggleIndex(false); return; }
    if (!p && !current) return;
    current = p;
    toggleIndex(false);
    if (!p || p.craft) return map?.focus(p);
    const stops = places.filter(item => item.name === p.name);
    const next = p === monument ? places[0] : stops[(stops.indexOf(p) + 1) % stops.length];
    story.scrollTop = 0;
    const linkHtml = p.href
      ? `<a class="town-link" href="${escapeHtml(p.href)}">${escapeHtml(p.hrefLabel || '查看對應作品')} ↗</a>`
      : '';
    setHtml(story, `
      <header><span>${p.thread}　${p.name}</span>${tool('close', '關閉故事')}</header>
      <h2>${p.title}</h2><strong>${escapeHtml(p.subject)}</strong>
      <p>${escapeHtml(p.story)}</p>
      ${linkHtml}
      <button type="button" data-place="${places.indexOf(next)}">下一站　${next.title}　›</button>`);
    map?.focus(p);
    $('.town-story header button').focus({ preventScroll: true });
  }
  function reset() {
    current = null;
    toggleIndex(false);
    map?.focus(null);
  }
  const titlebar = $('.town-titlebar');
  titlebar.querySelector('.town-brand')?.addEventListener('click', () => toggleIndex(index.hidden), { signal });
  book.onclick = () => toggleIndex(index.hidden);
  root.addEventListener('click', e => {
    const button = e.target.closest('button');
    if (!button) return;
    const { place, tool } = button.dataset;
    if (place != null) return select(places[place]);
    if (button.closest('.town-clock')) return map?.changeTime(tool);
    if (tool === 'close') {
      if (!index.hidden) toggleIndex(false);
      else reset();
      book.focus({ preventScroll: true });
    } else if (tool === 'home') reset();
    else if (tool === 'show') {
      show = !show;
      eye.setAttribute('aria-pressed', String(show));
      map?.requestDraw();
    } else if (tool) map?.command(tool);
  }, { signal });
  document.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey || document.querySelector(':popover-open,dialog[open]')) return;
    if (e.key === 'Escape' && (!index.hidden || current)) {
      if (!index.hidden) toggleIndex(false);
      else reset();
      book.focus({ preventScroll: true });
    } else if (index.hidden && e.key === 'Home') reset();
    else if (index.hidden && map?.command(e.key)) e.preventDefault();
  }, { signal });
  try {
    map = createScene(canvas, { select, positionLabels, displayTime, displayRate, signal });
  } catch (error) {
    console.error(error);
    $('.town-clock').hidden = $('.town-tools').hidden = labels.hidden = true;
    $('.town-guide').textContent = '無法開啟 3D 地圖，仍可在城鎮誌閱讀故事。';
    toggleIndex(true);
  }
  return () => {
    abort.abort();
    root.replaceChildren();
  };
}
