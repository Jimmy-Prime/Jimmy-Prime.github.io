export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[char]));
}

export function setHtml(target, html) {
  target.replaceChildren(document.createRange().createContextualFragment(html));
}

export function canvasDpr() {
  const raw = window.devicePixelRatio || 1;
  const mobile = window.matchMedia?.('(max-width: 720px)').matches
    || window.matchMedia?.('(pointer: coarse)').matches;
  return Math.min(raw, mobile ? 1.5 : 2);
}
