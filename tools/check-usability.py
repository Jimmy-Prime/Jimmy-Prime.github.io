#!/usr/bin/env -S uv run
# /// script
# requires-python = ">=3.11"
# dependencies = [
#   "playwright>=1.49",
#   "axe-playwright-python>=0.1.5",
# ]
# ///
"""Runtime usability & WCAG 2.2 AA audit for Jimmy-Prime.github.io.

Complements tools/check-brand.py (static checks) with real Chromium execution:
  - Zero console/page/HTTP errors and zero external network requests
  - axe-core WCAG 2.2 AA violations (desktop light/dark + mobile light)
  - ARIA 1.2 prohibited attribute warnings (e.g. aria-label on generic <div>)
  - Horizontal overflow on desktop (1280x800) and mobile (390x844)
  - Touch target sizing on mobile (<24px WCAG 2.5.8 error, <44px brand warning)
  - Keyboard Tab traversal, visible focus rings, skip-link -> #mainContent,
    sticky .swiss-bar focus occlusion (WCAG 2.4.11), and theme popover keyboard flow
  - prefers-reduced-motion: reduce (0s transitions/animations)
  - Cross-tab localStorage theme sync
  - CLS layout stability
"""
from __future__ import annotations

import argparse
import functools
import http.server
import json
import socketserver
import sys
import threading
import time
from pathlib import Path
from typing import Any

from axe_playwright_python.sync_playwright import Axe
from playwright.sync_api import Browser, Page, sync_playwright

WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]

CLS_INIT_SCRIPT = """
window.__clsTotal = 0;
try {
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      if (!entry.hadRecentInput) {
        window.__clsTotal += entry.value;
      }
    }
  }).observe({ type: 'layout-shift', buffered: true });
} catch (e) {}
"""


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
        return


class ReusableTCPServer(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


def start_static_server(site_root: Path) -> tuple[ReusableTCPServer, int]:
    handler = functools.partial(QuietHandler, directory=str(site_root))
    server = ReusableTCPServer(("127.0.0.1", 0), handler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server, port


def discover_pages(site_root: Path, filters: list[str] | None) -> list[tuple[str, str]]:
    pages: list[tuple[str, str]] = []
    for html in sorted(site_root.rglob("index.html")):
        if any(p in html.parts for p in (".git", "tools", "brand", "__preview", "node_modules")):
            continue
        rel = html.relative_to(site_root).as_posix()
        if rel == "index.html":
            slug = "index"
            url_path = "/index.html"
        else:
            slug = rel[: -len("/index.html")]
            url_path = f"/{slug}/"
        if filters and slug not in filters and rel not in filters:
            continue
        pages.append((slug, url_path))
    return pages


def launch_browser(p: Any) -> Browser:
    try:
        return p.chromium.launch(headless=True)
    except Exception:
        return p.chromium.launch(channel="chrome", headless=True)


def check_overflow(page: Page) -> dict[str, Any]:
    return page.evaluate("""() => {
      const iw = window.innerWidth;
      const docSW = document.documentElement.scrollWidth;
      const bodySW = document.body ? document.body.scrollWidth : 0;
      const offenders = [];
      if (docSW > iw || bodySW > iw) {
        for (const el of document.querySelectorAll('*')) {
          const r = el.getBoundingClientRect();
          if (r.width > 0 && r.height > 0 && r.right > iw + 0.5) {
            const st = getComputedStyle(el);
            if (st.visibility !== 'hidden' && st.display !== 'none') {
              offenders.push({
                tag: el.tagName.toLowerCase(),
                id: el.id || '',
                cls: typeof el.className === 'string' ? el.className.trim().slice(0, 50) : '',
                right: Math.round(r.right * 10) / 10,
              });
            }
          }
        }
      }
      return {
        innerWidth: iw,
        docScrollWidth: docSW,
        hasOverflow: docSW > iw || bodySW > iw,
        offenders: offenders.slice(0, 8),
      };
    }""")


def check_touch_targets(page: Page) -> dict[str, Any]:
    """Check visible non-inline interactive controls on mobile viewport."""
    return page.evaluate("""() => {
      function isInlineProseLink(el) {
        if (el.tagName.toLowerCase() !== 'a') return false;
        if (el.closest('nav, header, footer, [role="navigation"], [role="menu"]')) return false;
        const st = getComputedStyle(el);
        if (st.display !== 'inline') return false;
        // WCAG 2.5.8 Inline Exception: link inside a sentence or block of text
        const block = el.closest('p, li, dd, td, th, blockquote, figcaption, .swiss-note, .swiss-lede, .lead-deck, .note, .callout, .turn, .text, .src, .refs, .quote, article div');
        if (!block) return false;
        const blockText = (block.innerText || '').trim();
        const linkText = (el.innerText || '').trim();
        if (blockText.length > linkText.length + 2) return true;
        return false;
      }
      function effectiveRect(el) {
        if (el.tagName.toLowerCase() === 'input' && (el.type === 'checkbox' || el.type === 'radio')) {
          const lbl = el.closest('label') || (el.id ? document.querySelector(`label[for="${CSS.escape(el.id)}"]`) : null);
          if (lbl) {
            const lr = lbl.getBoundingClientRect();
            if (lr.width > 0 && lr.height > 0) return lr;
          }
        }
        return el.getBoundingClientRect();
      }
      function describe(el) {
        let s = el.tagName.toLowerCase();
        if (el.id) s += '#' + el.id;
        if (el.className && typeof el.className === 'string') {
          const c = el.className.trim().split(/\\s+/).filter(Boolean).slice(0, 2);
          if (c.length) s += '.' + c.join('.');
        }
        const txt = (el.innerText || el.getAttribute('aria-label') || '').trim().replace(/\\s+/g, ' ').slice(0, 28);
        return txt ? `${s}("${txt}")` : s;
      }
      const selector = 'a[href], button:not([disabled]), input:not([type="hidden"]):not([disabled]), select:not([disabled]), summary, [role="button"], [tabindex="0"]';
      const nodes = [];
      for (const el of document.querySelectorAll(selector)) {
        if (el.classList.contains('skip-link')) continue;
        const st = getComputedStyle(el);
        if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) === 0) continue;
        if (el.closest('[popover]:not(:popover-open)')) continue;
        if (el.closest('details:not([open])') && el.tagName.toLowerCase() !== 'summary') continue;
        if (isInlineProseLink(el)) continue;
        const r = effectiveRect(el);
        if (r.width <= 1 || r.height <= 1) continue;
        nodes.push({ el, r, desc: describe(el) });
      }

      const under24 = [];
      const under44 = [];
      for (let i = 0; i < nodes.length; i++) {
        const { r, desc } = nodes[i];
        const w = Math.round(r.width * 10) / 10;
        const h = Math.round(r.height * 10) / 10;
        if (w < 24 || h < 24) {
          // WCAG 2.5.8 spacing exception: 24px circle centered on target doesn't overlap another target
          const cx = r.left + r.width / 2;
          const cy = r.top + r.height / 2;
          let overlaps = false;
          for (let j = 0; j < nodes.length; j++) {
            if (i === j) continue;
            const o = nodes[j].r;
            const ox = Math.max(o.left, Math.min(cx, o.right));
            const oy = Math.max(o.top, Math.min(cy, o.bottom));
            const dist = Math.hypot(cx - ox, cy - oy);
            if (dist < 12) { overlaps = true; break; }
          }
          if (overlaps) {
            under24.push({ desc, w, h });
          } else {
            under44.push({ desc, w, h, wcag258Exempt: true });
          }
        } else if (w < 44 || h < 44) {
          under44.push({ desc, w, h, wcag258Exempt: false });
        }
      }
      return { checked: nodes.length, under24, under44 };
    }""")


def check_reduced_motion(page: Page) -> list[dict[str, Any]]:
    return page.evaluate("""() => {
      const offenders = [];
      for (const el of document.querySelectorAll('*')) {
        const st = getComputedStyle(el);
        if (st.display === 'none' || st.visibility === 'hidden') continue;
        const td = parseFloat(st.transitionDuration || '0');
        const ad = parseFloat(st.animationDuration || '0');
        const an = st.animationName || 'none';
        if ((td > 0.01 && st.transitionProperty !== 'none') || (ad > 0.01 && an !== 'none')) {
          offenders.push({
            tag: el.tagName.toLowerCase(),
            cls: typeof el.className === 'string' ? el.className.trim().slice(0, 40) : '',
            transitionDuration: st.transitionDuration,
            animationName: an,
            animationDuration: st.animationDuration,
          });
          if (offenders.length >= 10) break;
        }
      }
      return offenders;
    }""")


def check_keyboard_and_popover(page: Page, max_tabs: int = 45) -> dict[str, Any]:
    # 1. Tab to skip-link
    page.keyboard.press("Tab")
    first_info = page.evaluate("""() => {
      const el = document.activeElement;
      if (!el) return null;
      const st = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return {
        isSkip: el.classList.contains('skip-link'),
        modality: document.documentElement.dataset.inputModality || null,
        visible: r.width > 10 && r.height > 10 && st.clipPath === 'none',
        hasFocusRing: st.boxShadow !== 'none' || (st.outlineStyle !== 'none' && parseFloat(st.outlineWidth) > 0),
      };
    }""")

    skip_works = False
    if first_info and first_info.get("isSkip"):
        page.keyboard.press("Enter")
        page.wait_for_timeout(120)
        skip_works = page.evaluate("""() => {
          const main = document.getElementById('mainContent');
          const el = document.activeElement;
          return Boolean(main && el && (el === main || main.contains(el)));
        }""")

    # Reset to top and sweep Tab / Shift+Tab for focus visibility & sticky topbar occlusion
    page.evaluate("window.scrollTo(0, 0); if (document.activeElement) document.activeElement.blur();")
    page.wait_for_timeout(80)

    missing_focus: list[str] = []
    occluded_forward: list[dict[str, Any]] = []
    occluded_backward: list[dict[str, Any]] = []
    seen_steps = 0

    def inspect_active() -> dict[str, Any]:
        return page.evaluate("""() => {
          const el = document.activeElement;
          if (!el || el === document.body || el === document.documentElement) return { body: true };
          const st = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          const bar = document.querySelector('.swiss-bar');
          const barRect = bar ? bar.getBoundingClientRect() : null;
          const inBar = Boolean(bar && bar.contains(el));
          const isSkip = el.classList.contains('skip-link');
          let s = el.tagName.toLowerCase();
          if (el.id) s += '#' + el.id;
          if (el.className && typeof el.className === 'string') {
            const c = el.className.trim().split(/\\s+/).filter(Boolean).slice(0, 2);
            if (c.length) s += '.' + c.join('.');
          }
          const txt = (el.innerText || el.getAttribute('aria-label') || '').trim().replace(/\\s+/g, ' ').slice(0, 28);
          const desc = txt ? `${s}("${txt}")` : s;
          const hasFocusRing =
            (st.boxShadow && st.boxShadow !== 'none') ||
            (st.outlineStyle && st.outlineStyle !== 'none' && parseFloat(st.outlineWidth || '0') > 0);
          const occluded = Boolean(
            barRect && !inBar && !isSkip &&
            r.width > 0 && r.height > 0 &&
            r.top < barRect.bottom - 1 && r.bottom > 0
          );
          return {
            body: false,
            desc,
            hasFocusRing,
            occluded,
            top: Math.round(r.top * 10) / 10,
            barBottom: barRect ? Math.round(barRect.bottom * 10) / 10 : 0,
          };
        }""")

    for _ in range(max_tabs):
        page.keyboard.press("Tab")
        info = inspect_active()
        if info.get("body"):
            break
        seen_steps += 1
        if not info["hasFocusRing"] and info["desc"] not in missing_focus:
            missing_focus.append(info["desc"])
        if info["occluded"]:
            occluded_forward.append({"desc": info["desc"], "top": info["top"], "barBottom": info["barBottom"]})

    for _ in range(min(seen_steps, max_tabs)):
        page.keyboard.press("Shift+Tab")
        info = inspect_active()
        if info.get("body"):
            break
        if info["occluded"]:
            occluded_backward.append({"desc": info["desc"], "top": info["top"], "barBottom": info["barBottom"]})

    # Popover keyboard & aria-expanded check
    popover_result: dict[str, Any] = {"present": False}
    btn = page.locator('button[popovertarget="schemeMenu"]').first
    if btn.count() > 0:
        popover_result["present"] = True
        btn.focus()
        page.keyboard.press("Enter")
        page.wait_for_timeout(120)
        state_open = page.evaluate("""() => {
          const b = document.querySelector('button[popovertarget="schemeMenu"]');
          const m = document.getElementById('schemeMenu');
          return {
            open: Boolean(m && m.matches(':popover-open')),
            ariaExpanded: b ? b.getAttribute('aria-expanded') : null,
          };
        }""")
        page.keyboard.press("Escape")
        try:
            page.wait_for_function(
                "() => { const m = document.getElementById('schemeMenu'); return !m || !m.matches(':popover-open'); }",
                timeout=1200,
            )
        except Exception:
            pass
        state_closed = page.evaluate("""() => {
          const b = document.querySelector('button[popovertarget="schemeMenu"]');
          const m = document.getElementById('schemeMenu');
          return {
            open: Boolean(m && m.matches(':popover-open')),
            focusReturned: document.activeElement === b,
          };
        }""")
        popover_result.update({
            "opened": state_open["open"],
            "ariaExpandedOnOpen": state_open["ariaExpanded"],
            "closedByEsc": not state_closed["open"],
            "focusReturned": state_closed["focusReturned"],
        })

    return {
        "skipLinkPresent": bool(first_info and first_info.get("isSkip")),
        "skipLinkVisible": bool(first_info and first_info.get("visible")),
        "skipLinkWorks": skip_works,
        "tabStepsChecked": seen_steps,
        "missingFocusRing": missing_focus,
        "occludedForward": occluded_forward[:5],
        "occludedBackward": occluded_backward[:5],
        "popover": popover_result,
    }


def check_cross_tab_theme_sync(browser: Browser, url: str) -> bool:
    ctx = browser.new_context(viewport={"width": 1280, "height": 800}, color_scheme="light")
    try:
        p1 = ctx.new_page()
        p2 = ctx.new_page()
        p1.goto(url, wait_until="networkidle", timeout=30000)
        p2.goto(url, wait_until="networkidle", timeout=30000)
        p1.evaluate("""() => {
          const btn = document.querySelector('button[popovertarget="schemeMenu"]');
          if (btn) btn.click();
        }""")
        p1.wait_for_timeout(80)
        dark_btn = p1.locator('#schemeMenu [data-scheme-choice="dark"]').first
        if dark_btn.count() == 0:
            return False
        dark_btn.click()
        p2.wait_for_timeout(200)
        scheme_p2 = p2.evaluate("() => document.documentElement.dataset.colorScheme")
        return scheme_p2 == "dark"
    finally:
        ctx.close()


def audit_single_config(
    browser: Browser,
    origin: str,
    url: str,
    viewport: dict[str, int],
    color_scheme: str,
    is_mobile: bool,
    run_axe: bool,
    run_keyboard: bool,
) -> dict[str, Any]:
    ctx = browser.new_context(
        viewport=viewport,
        color_scheme=color_scheme,
        is_mobile=is_mobile,
        has_touch=is_mobile,
    )
    page = ctx.new_page()
    page.add_init_script(CLS_INIT_SCRIPT)

    console_errors: list[str] = []
    page_errors: list[str] = []
    http_errors: list[str] = []
    external_requests: list[str] = []

    page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: page_errors.append(str(e)))
    page.on("response", lambda r: http_errors.append(f"{r.status} {r.url}") if r.status >= 400 else None)
    page.on(
        "request",
        lambda r: external_requests.append(r.url)
        if not (r.url.startswith(origin) or r.url.startswith(("data:", "blob:")))
        else None,
    )

    t0 = time.monotonic()
    page.goto(url, wait_until="networkidle", timeout=30000)
    page.wait_for_timeout(300)
    load_ms = round((time.monotonic() - t0) * 1000, 1)

    scheme_applied = page.evaluate("() => document.documentElement.dataset.colorScheme || null")
    cls_val = round(float(page.evaluate("() => window.__clsTotal || 0")), 4)
    overflow = check_overflow(page)
    touch = check_touch_targets(page) if is_mobile else None

    axe_violations: list[dict[str, Any]] = []
    aria_prohibited: list[dict[str, Any]] = []
    if run_axe:
        axe_res = Axe().run(
            page,
            options={"runOnly": {"type": "tag", "values": WCAG_TAGS}},
        )
        raw = axe_res.response
        for v in raw.get("violations", []):
            axe_violations.append({
                "id": v["id"],
                "impact": v.get("impact"),
                "count": len(v.get("nodes", [])),
                "targets": [n["target"][0] for n in v.get("nodes", [])[:4] if n.get("target")],
                "help": v.get("help"),
            })
        for inc in raw.get("incomplete", []):
            if inc["id"] == "aria-prohibited-attr":
                aria_prohibited.append({
                    "id": inc["id"],
                    "count": len(inc.get("nodes", [])),
                    "targets": [n["target"][0] for n in inc.get("nodes", [])[:5] if n.get("target")],
                })

    keyboard = check_keyboard_and_popover(page) if run_keyboard else None
    ctx.close()

    return {
        "loadMs": load_ms,
        "schemeApplied": scheme_applied,
        "cls": cls_val,
        "consoleErrors": console_errors,
        "pageErrors": page_errors,
        "httpErrors": http_errors,
        "externalRequests": external_requests,
        "overflow": overflow,
        "touch": touch,
        "axeViolations": axe_violations,
        "ariaProhibited": aria_prohibited,
        "keyboard": keyboard,
    }


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--site-root", default=".", help="Path to published site root")
    ap.add_argument("--pages", default="", help="Comma-separated page slugs to audit (default: all)")
    ap.add_argument("--skip-axe", action="store_true", help="Skip axe-core WCAG scan for faster runs")
    ap.add_argument("--strict", action="store_true", help="Treat warnings as errors")
    ap.add_argument("--json", action="store_true", help="Output full JSON report")
    args = ap.parse_args()

    site_root = Path(args.site_root).resolve()
    filters = [s.strip() for s in args.pages.split(",") if s.strip()] or None
    pages = discover_pages(site_root, filters)
    if not pages:
        print("No HTML pages matched.", file=sys.stderr)
        return 2

    server, port = start_static_server(site_root)
    origin = f"http://127.0.0.1:{port}"
    errors: list[str] = []
    warnings: list[str] = []
    report: dict[str, Any] = {"pages": {}, "summary": {}}

    try:
        with sync_playwright() as p:
            browser = launch_browser(p)
            try:
                for slug, url_path in pages:
                    url = f"{origin}{url_path}"
                    d_light = audit_single_config(
                        browser, origin, url, {"width": 1280, "height": 800}, "light", False,
                        run_axe=not args.skip_axe, run_keyboard=True,
                    )
                    d_dark = audit_single_config(
                        browser, origin, url, {"width": 1280, "height": 800}, "dark", False,
                        run_axe=not args.skip_axe, run_keyboard=False,
                    )
                    m_light = audit_single_config(
                        browser, origin, url, {"width": 390, "height": 844}, "light", True,
                        run_axe=not args.skip_axe, run_keyboard=False,
                    )

                    # Reduced-motion check
                    rm_ctx = browser.new_context(
                        viewport={"width": 1280, "height": 800},
                        reduced_motion="reduce",
                    )
                    rm_page = rm_ctx.new_page()
                    rm_page.goto(url, wait_until="networkidle", timeout=30000)
                    rm_page.wait_for_timeout(150)
                    rm_offenders = check_reduced_motion(rm_page)
                    rm_ctx.close()

                    cross_tab_ok = check_cross_tab_theme_sync(browser, url)

                    report["pages"][slug] = {
                        "urlPath": url_path,
                        "desktopLight": d_light,
                        "desktopDark": d_dark,
                        "mobileLight": m_light,
                        "reducedMotionOffenders": rm_offenders,
                        "crossTabSync": cross_tab_ok,
                    }

                    # Collect errors & warnings
                    for label, cfg in (("desktop-light", d_light), ("desktop-dark", d_dark), ("mobile-light", m_light)):
                        for err in cfg["consoleErrors"]:
                            errors.append(f"[{slug}:{label}] U01 console error: {err}")
                        for err in cfg["pageErrors"]:
                            errors.append(f"[{slug}:{label}] U01 uncaught pageerror: {err}")
                        for err in cfg["httpErrors"]:
                            errors.append(f"[{slug}:{label}] U01 HTTP error: {err}")
                        for ext in cfg["externalRequests"]:
                            errors.append(f"[{slug}:{label}] U02 external request: {ext}")
                        if cfg["overflow"]["hasOverflow"]:
                            ov = cfg["overflow"]
                            errors.append(
                                f"[{slug}:{label}] U03 horizontal overflow ({ov['docScrollWidth']}px > {ov['innerWidth']}px)"
                            )
                        if cfg["cls"] > 0.1:
                            errors.append(f"[{slug}:{label}] U08 CLS={cfg['cls']} (> 0.1)")
                        elif cfg["cls"] > 0.01:
                            warnings.append(f"[{slug}:{label}] U08 minor CLS={cfg['cls']}")
                        for v in cfg["axeViolations"]:
                            errors.append(
                                f"[{slug}:{label}] U04 axe[{v['impact']}] {v['id']} ({v['count']}x): {', '.join(v['targets'])}"
                            )
                        for ap_item in cfg["ariaProhibited"]:
                            warnings.append(
                                f"[{slug}:{label}] U05 ARIA 1.2 prohibited aria-label on generic element ({ap_item['count']}x): {', '.join(ap_item['targets'])}"
                            )

                    if d_dark["schemeApplied"] != "dark":
                        errors.append(f"[{slug}] U06 dark color-scheme not applied (got {d_dark['schemeApplied']})")
                    if not cross_tab_ok:
                        errors.append(f"[{slug}] U06 cross-tab localStorage theme sync failed")
                    if rm_offenders:
                        errors.append(
                            f"[{slug}] U07 prefers-reduced-motion active animations/transitions ({len(rm_offenders)}x): "
                            + ", ".join(f"{o['tag']}.{o['cls']}" for o in rm_offenders[:3])
                        )

                    touch = m_light["touch"]
                    if touch:
                        for t in touch["under24"]:
                            errors.append(f"[{slug}:mobile] U09 WCAG 2.5.8 target <24px: {t['desc']} ({t['w']}x{t['h']}px)")
                        for t in touch["under44"]:
                            warnings.append(f"[{slug}:mobile] U09 touch target <44px: {t['desc']} ({t['w']}x{t['h']}px)")

                    kb = d_light["keyboard"]
                    if kb:
                        if not kb["skipLinkPresent"] or not kb["skipLinkWorks"]:
                            errors.append(f"[{slug}:keyboard] U10 skip-link -> #mainContent failed")
                        if kb["missingFocusRing"]:
                            errors.append(
                                f"[{slug}:keyboard] U10 missing visible focus ring: {', '.join(kb['missingFocusRing'][:4])}"
                            )
                        if kb["occludedForward"] or kb["occludedBackward"]:
                            occ = kb["occludedForward"] + kb["occludedBackward"]
                            errors.append(
                                f"[{slug}:keyboard] U10 WCAG 2.4.11 focus occluded by sticky bar: "
                                + ", ".join(o["desc"] for o in occ[:3])
                            )
                        pop = kb["popover"]
                        if pop.get("present"):
                            if not (pop.get("opened") and pop.get("closedByEsc") and pop.get("focusReturned")):
                                errors.append(f"[{slug}:keyboard] U10 theme popover keyboard flow failed: {pop}")
                            if pop.get("ariaExpandedOnOpen") != "true":
                                warnings.append(f"[{slug}:keyboard] U11 theme popover trigger missing aria-expanded='true' on open")
            finally:
                browser.close()
    finally:
        server.shutdown()
        server.server_close()

    report["summary"] = {
        "pages": len(pages),
        "errors": len(errors),
        "warnings": len(warnings),
        "errorList": errors,
        "warningList": warnings,
    }

    if args.json:
        print(json.dumps(report, ensure_ascii=False, indent=2))
    else:
        print(f"Audited {len(pages)} page(s) in real Chromium: {len(errors)} error(s), {len(warnings)} warning(s)")
        for e in errors:
            print(f"  ERROR: {e}")
        for w in warnings:
            print(f"  WARN : {w}")

    if errors or (args.strict and warnings):
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
