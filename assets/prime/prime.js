/* Prime Brand Runtime — Classic IIFE (defer), compatible with https:// and file:// */
(function () {
  if (window.__primeBooted) return;
  window.__primeBooted = true;

  var STORAGE_KEY = 'prime-color-scheme';
  var LEGACY_KEY = 'theme';
  var CHANGE_EVENT = 'prime:color-scheme';
  var LEAVE_MS = 300;
  var root = document.documentElement;
  var systemDark = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  var reducedMotion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var nativePopover = typeof HTMLElement !== 'undefined' && 'showPopover' in HTMLElement.prototype;

  /* 1. Appearance 3-state (light | dark | auto) + legacy migration + cross-tab sync */
  function readStoredPreference() {
    try {
      var val = localStorage.getItem(STORAGE_KEY);
      if (val === 'light' || val === 'dark') return val;
      var legacy = localStorage.getItem(LEGACY_KEY);
      if (legacy === 'light' || legacy === 'dark') {
        localStorage.setItem(STORAGE_KEY, legacy);
        localStorage.removeItem(LEGACY_KEY);
        return legacy;
      }
    } catch (e) {}
    return 'auto';
  }

  var preference = readStoredPreference();
  var lastApplied = '';

  function resolveScheme(choice) {
    if (choice === 'light' || choice === 'dark') return choice;
    return systemDark && systemDark.matches === false ? 'light' : 'dark';
  }

  function applyScheme(announce) {
    var scheme = resolveScheme(preference);
    var key = preference + ':' + scheme;
    if (lastApplied === key) return;
    lastApplied = key;
    root.dataset.colorSchemeChoice = preference;
    root.dataset.colorScheme = scheme;
    syncSchemeButtons();
    if (announce) {
      window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: { preference: preference, scheme: scheme } }));
    }
  }

  function setPreference(choice) {
    preference = choice === 'light' || choice === 'dark' ? choice : 'auto';
    try {
      if (preference === 'auto') localStorage.removeItem(STORAGE_KEY);
      else localStorage.setItem(STORAGE_KEY, preference);
    } catch (e) {}
    applyScheme(true);
  }

  function syncSchemeButtons() {
    var scheme = resolveScheme(preference);
    var buttons = document.querySelectorAll('[data-scheme-choice]');
    for (var i = 0; i < buttons.length; i++) {
      var btn = buttons[i];
      var c = btn.dataset.schemeChoice;
      btn.setAttribute('aria-pressed', String(c === preference));
      if (c === 'auto') {
        btn.title = '跟隨裝置的外觀設定，目前是' + (scheme === 'light' ? '淺色' : '深色');
      }
    }
  }

  /* 2. Exit animation helper (ported from Dashboard dismiss.js) */
  function leave(element, close, closedEvent) {
    if (!element) { close(); return; }
    if (reducedMotion && reducedMotion.matches) { close(); return; }
    if (element.dataset.leaving) return;
    element.dataset.leaving = 'true';
    var timer = 0;
    function finish(event) {
      if (event && event.type === 'transitionend' && event.target !== element) return;
      if (event && event.type === 'toggle' && event.newState !== 'closed') return;
      element.removeEventListener('transitionend', finish);
      if (closedEvent) element.removeEventListener(closedEvent, finish);
      clearTimeout(timer);
      delete element.dataset.leaving;
      if (!closedEvent || !event || event.type !== closedEvent) close();
    }
    element.addEventListener('transitionend', finish);
    if (closedEvent) element.addEventListener(closedEvent, finish);
    timer = setTimeout(finish, LEAVE_MS + 100);
  }

  /* 3. Popovers (schemeMenu, chapterMenu, and any [data-prime-popover]) */
  var popovers = [];

  function isPopoverOpen(el) {
    if (nativePopover) {
      try { return el.matches(':popover-open'); } catch (e) {}
    }
    return el.classList.contains('is-open');
  }

  function openPopover(el) {
    if (isPopoverOpen(el)) return;
    for (var i = 0; i < popovers.length; i++) {
      if (popovers[i].el !== el && isPopoverOpen(popovers[i].el)) {
        closePopover(popovers[i].el, popovers[i].opener, false);
      }
    }
    el.hidden = false;
    if (nativePopover) {
      try { el.showPopover(); return; } catch (e) {}
    }
    el.classList.add('is-open');
  }

  function closePopover(el, opener, restoreFocus) {
    if (!isPopoverOpen(el)) return;
    if (restoreFocus && opener && el.contains(document.activeElement)) {
      opener.focus({ preventScroll: true });
    }
    leave(el, function () {
      if (!isPopoverOpen(el)) return;
      if (nativePopover) {
        try { el.hidePopover(); } catch (e) { el.classList.remove('is-open'); }
      } else {
        el.classList.remove('is-open');
      }
    }, nativePopover ? 'toggle' : null);
  }

  function wirePopovers() {
    var nodes = document.querySelectorAll('[data-prime-popover], #schemeMenu');
    var seen = [];
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (seen.indexOf(el) !== -1) continue;
      seen.push(el);
      var id = el.id;
      var opener = id ? document.querySelector('[popovertarget="' + id + '"], [data-prime-popover-for="' + id + '"]') : null;
      popovers.push({ el: el, opener: opener });

      if (opener) {
        (function (menuEl, btnEl) {
          btnEl.addEventListener('click', function (event) {
            if (isPopoverOpen(menuEl)) {
              event.preventDefault();
              closePopover(menuEl, btnEl, true);
            } else if (!nativePopover) {
              event.preventDefault();
              openPopover(menuEl);
            }
          });
        })(el, opener);
      }

      /* Close list popover when selecting a link or menu item button inside it */
      (function (menuEl, btnEl) {
        menuEl.addEventListener('click', function (event) {
          var target = event.target && event.target.closest ? event.target.closest('a[href], [data-close-popover]') : null;
          if (target) closePopover(menuEl, btnEl, false);
        });
      })(el, opener);
    }

    /* Capture-phase Escape: only intercept when a Prime popover is actually open */
    document.addEventListener('keydown', function (event) {
      if (event.key !== 'Escape') return;
      for (var j = 0; j < popovers.length; j++) {
        if (isPopoverOpen(popovers[j].el)) {
          event.preventDefault();
          event.stopPropagation();
          closePopover(popovers[j].el, popovers[j].opener, true);
          return;
        }
      }
    }, true);

    /* Outside pointerdown closes open popover without blocking page clicks */
    document.addEventListener('pointerdown', function (event) {
      for (var j = 0; j < popovers.length; j++) {
        var entry = popovers[j];
        if (!isPopoverOpen(entry.el)) continue;
        if (entry.el.contains(event.target)) continue;
        if (entry.opener && entry.opener.contains(event.target)) continue;
        closePopover(entry.el, entry.opener, false);
      }
    }, true);
  }

  /* 4. Focus modality, skip link & keyboard scroll regions (ported from Dashboard focus.js) */
  function trapDialogTab(event, dialog) {
    if (event.key !== 'Tab' || !dialog) return;
    var all = dialog.querySelectorAll('button:not(:disabled),a[href],input:not(:disabled):not([type="hidden"]),select:not(:disabled),textarea:not(:disabled),summary,[tabindex="0"]');
    var controls = [];
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (el.getClientRects().length && !el.closest('[inert]')) controls.push(el);
    }
    if (!controls.length) return;
    event.preventDefault();
    var idx = controls.indexOf(document.activeElement);
    var next = idx < 0 ? (event.shiftKey ? controls.length - 1 : 0) : (idx + (event.shiftKey ? -1 : 1) + controls.length) % controls.length;
    controls[next].focus();
  }

  function wireFocusAndScroll() {
    root.dataset.inputModality = 'pointer';

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Tab' || (!event.metaKey && !event.ctrlKey && !event.altKey && ['Shift', 'Control', 'Alt', 'Meta'].indexOf(event.key) === -1)) {
        root.dataset.inputModality = 'keyboard';
      }
      var region = event.target;
      if (event.metaKey || event.ctrlKey || event.altKey || !region || !region.matches || !region.matches('[data-keyboard-scroll][tabindex="0"]')) return;
      var horizontal = region.scrollWidth > region.clientWidth + 1;
      var vertical = region.scrollHeight > region.clientHeight + 1;
      var moves = { ArrowLeft: [-40, 0], ArrowRight: [40, 0], ArrowUp: [0, -40], ArrowDown: [0, 40] };
      var move = moves[event.key];
      if (move && ((move[0] && horizontal) || (move[1] && vertical))) {
        event.preventDefault();
        region.scrollBy({ left: move[0], top: move[1], behavior: 'auto' });
      } else if (['Home', 'End', 'PageUp', 'PageDown'].indexOf(event.key) !== -1 && (horizontal || vertical)) {
        event.preventDefault();
        var axis = vertical ? 'top' : 'left';
        if (event.key === 'Home' || event.key === 'End') {
          var opts = { behavior: 'auto' };
          opts[axis] = event.key === 'Home' ? 0 : (vertical ? region.scrollHeight : region.scrollWidth);
          region.scrollTo(opts);
        } else {
          var opts2 = { behavior: 'auto' };
          opts2[axis] = (event.key === 'PageUp' ? -1 : 1) * (vertical ? region.clientHeight : region.clientWidth) * 0.9;
          region.scrollBy(opts2);
        }
      }
    }, true);

    function setPointer() { root.dataset.inputModality = 'pointer'; }
    document.addEventListener('pointerdown', setPointer, true);
    document.addEventListener('touchstart', setPointer, { capture: true, passive: true });

    /* Dynamic tabindex for overflowing [data-keyboard-scroll] containers */
    if (typeof ResizeObserver === 'function') {
      var regions = [];
      function updateRegion(el) {
        var st = getComputedStyle(el);
        var scrollable = el.clientWidth > 0 && (
          (/auto|scroll/.test(st.overflowX) && el.scrollWidth > el.clientWidth + 1) ||
          (/auto|scroll/.test(st.overflowY) && el.scrollHeight > el.clientHeight + 1)
        );
        if (scrollable) el.setAttribute('tabindex', '0');
        else el.removeAttribute('tabindex');
      }
      var ro = new ResizeObserver(function (entries) {
        for (var i = 0; i < entries.length; i++) updateRegion(entries[i].target);
      });
      function syncRegions() {
        var found = document.querySelectorAll('[data-keyboard-scroll]');
        for (var i = 0; i < found.length; i++) {
          if (regions.indexOf(found[i]) === -1) {
            regions.push(found[i]);
            ro.observe(found[i]);
          }
          updateRegion(found[i]);
        }
      }
      syncRegions();
      if (typeof MutationObserver === 'function' && document.body) {
        var scheduled = false;
        new MutationObserver(function () {
          if (scheduled) return;
          scheduled = true;
          requestAnimationFrame(function () { scheduled = false; syncRegions(); });
        }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
      }
    }

    /* Skip link lands on first real focusable control inside target */
    var skips = document.querySelectorAll('.skip-link, .skip');
    for (var s = 0; s < skips.length; s++) {
      skips[s].addEventListener('click', function (event) {
        var href = this.getAttribute('href') || '#mainContent';
        var target = document.querySelector(href);
        if (!target) return;
        var focusable = target.querySelectorAll('button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled),summary,[data-keyboard-scroll][tabindex="0"]');
        for (var k = 0; k < focusable.length; k++) {
          if (focusable[k].getClientRects().length) {
            event.preventDefault();
            focusable[k].focus();
            return;
          }
        }
      });
    }
  }

  /* 5. Wire appearance buttons & listeners */
  function init() {
    var btns = document.querySelectorAll('[data-scheme-choice]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].addEventListener('click', function () {
        setPreference(this.dataset.schemeChoice);
      });
    }
    if (systemDark && systemDark.addEventListener) {
      systemDark.addEventListener('change', function () { applyScheme(true); });
    }
    window.addEventListener('storage', function (event) {
      if (event.key === STORAGE_KEY || event.key === null) {
        preference = readStoredPreference();
        applyScheme(true);
      } else if (event.key === LEGACY_KEY && (event.newValue === 'light' || event.newValue === 'dark')) {
        setPreference(event.newValue);
      }
    });

    applyScheme(false);
    wirePopovers();
    wireFocusAndScroll();
  }

  window.Prime = {
    version: '20261211c',
    leave: leave,
    trapDialogTab: trapDialogTab,
    scheme: {
      get: function () { return preference; },
      resolve: function (c) { return resolveScheme(c || preference); },
      set: setPreference,
      onChange: function (fn) {
        window.addEventListener(CHANGE_EVENT, function (e) { fn(e.detail); });
      }
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
