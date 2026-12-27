#!/usr/bin/env python3
"""Check Jimmy-Prime.github.io against the Swiss Technical Dossier guidelines."""
from __future__ import annotations

import argparse
import colorsys
import json
import re
import sys
from html.parser import HTMLParser
from pathlib import Path

VALID_ARCHETYPES = {"index", "reading", "instrument", "schematic"}
BANNED_FONTS = ("inter", "roboto", "space grotesk", "plus jakarta", "fraunces")
PENDING_LEGACY_DIRS: set[str] = set()
CORE_TOKENS = {
    "--ground", "--plate", "--tint", "--ink", "--ink-body", "--ink-muted", "--ink-soft",
    "--rule", "--rule-heavy", "--signal", "--signal-ink", "--signal-on-inv", "--signal-soft", "--signal-line",
    "--bg", "--surface", "--surface-2", "--surface-3", "--surface-4", "--sheet-surface",
    "--text", "--text-bright", "--text-muted", "--text-soft",
    "--border", "--border-strong", "--hairline",
    "--accent", "--accent-ink", "--accent-soft", "--accent-line",
    "--bar-bg", "--glass", "--glass-edge", "--backdrop", "--menu-shadow",
}
FLOAT_SELECTOR_RE = re.compile(
    r"(\.swiss-bar|\.prime-island|\.prime-popover|\.prime-sheet|dialog|popover|\.search-modal|\.inspector|\.tip\b|\.tooltip)"
)


def strip_css_comments_preserve_allow(css: str) -> tuple[str, list[tuple[int, str]]]:
    allows: list[tuple[int, str]] = []
    out: list[str] = []
    i = 0
    n = len(css)
    while i < n:
        if css[i:i + 2] == "/*":
            end = css.find("*/", i + 2)
            if end == -1:
                end = n
            comment = css[i + 2:end]
            m = re.search(r"brand-allow\s*:\s*([A-Z0-9,\s]+)", comment)
            if m:
                allows.append((i, m.group(1)))
            out.append(" " * ((end + 2 if end < n else n) - i))
            i = end + 2 if end < n else n
        else:
            out.append(css[i])
            i += 1
    return "".join(out), allows


def has_allow(allows: list[tuple[int, str]], pos: int, rule_id: str, window: int = 240) -> bool:
    for apos, ids in allows:
        if 0 <= pos - apos <= window and rule_id in ids:
            return True
    return False


def norm_hex(h: str) -> str | None:
    h = h.strip().lstrip("#").lower()
    if len(h) == 3:
        h = "".join(c * 2 for c in h)
    elif len(h) == 4:
        h = "".join(c * 2 for c in h[:3])
    elif len(h) == 8:
        h = h[:6]
    if len(h) != 6 or not re.fullmatch(r"[0-9a-f]{6}", h):
        return None
    return "#" + h


def hex_to_rgb(h: str) -> tuple[int, int, int]:
    h = h.lstrip("#")
    return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)


def hsl_sl(h: str) -> tuple[float, float]:
    r, g, b = (v / 255.0 for v in hex_to_rgb(h))
    _, l, s = colorsys.rgb_to_hls(r, g, b)
    return s * 100.0, l * 100.0


def rel_lum(h: str) -> float:
    def c(v: int) -> float:
        x = v / 255.0
        return x / 12.92 if x <= 0.03928 else ((x + 0.055) / 1.055) ** 2.4
    r, g, b = hex_to_rgb(h)
    return 0.2126 * c(r) + 0.7152 * c(g) + 0.0722 * c(b)


def contrast_ratio(a: str, b: str) -> float:
    la, lb = rel_lum(a), rel_lum(b)
    return (max(la, lb) + 0.05) / (min(la, lb) + 0.05)


def parse_css_blocks(css: str) -> list[tuple[str, str, int]]:
    results: list[tuple[str, str, int]] = []
    n = len(css)

    def scan(start: int, end: int) -> None:
        idx = start
        while idx < end:
            brace = css.find("{", idx, end)
            if brace == -1:
                break
            sel = css[idx:brace].strip()
            depth = 1
            j = brace + 1
            while j < end and depth > 0:
                if css[j] == "{":
                    depth += 1
                elif css[j] == "}":
                    depth -= 1
                j += 1
            body = css[brace + 1:j - 1]
            if sel.startswith("@media") or sel.startswith("@supports"):
                scan(brace + 1, j - 1)
            elif sel and not sel.startswith("@keyframes") and not sel.startswith("@font-face"):
                results.append((sel, body, brace + 1))
            idx = j

    scan(0, n)
    return results


def extract_root_tokens(css: str, selector_predicate) -> dict[str, str]:
    clean, _ = strip_css_comments_preserve_allow(css)
    tokens: dict[str, str] = {}
    for sel, body, _ in parse_css_blocks(clean):
        if selector_predicate(sel):
            for m in re.finditer(r"(--[a-z0-9-]+)\s*:\s*([^;]+);", body):
                tokens[m.group(1)] = m.group(2).strip()
    return tokens


def resolve_token(toks: dict[str, str], name: str, depth: int = 0) -> str | None:
    if depth > 6:
        return None
    raw = toks.get(name)
    if not raw:
        return None
    m = re.match(r"var\(\s*(--[a-z0-9-]+)\s*\)", raw)
    if m:
        return resolve_token(toks, m.group(1), depth + 1)
    return norm_hex(raw)


class PageParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.archetype: str | None = None
        self.h1_count = 0
        self.links: list[tuple[int, dict[str, str]]] = []
        self.scripts: list[tuple[int, dict[str, str], str]] = []
        self.styles: list[tuple[int, str]] = []
        self.imgs: list[dict[str, str]] = []
        self.has_skip = False
        self.ids: set[str] = set()
        self.duplicate_ids: set[str] = set()
        self.has_path = False
        self.has_chapters = False
        self.chapter_button = False
        self.nav_links: list[str] = []
        self.chapter_links: list[str] = []
        self._menu: list[str] | None = None
        self._menu_tag = ""
        self._menu_depth = 0
        self.has_footer = False
        self.footer_has_link = False
        self._in_style = False
        self._style_buf: list[str] = []
        self._style_pos = 0
        self._in_script = False
        self._script_buf: list[str] = []
        self._script_attrs: dict[str, str] = {}
        self._script_pos = 0
        self._in_footer = False
        self._event_idx = 0

    def handle_starttag(self, tag: str, attrs_list: list[tuple[str, str | None]]) -> None:
        self._event_idx += 1
        attrs = {k.lower(): (v or "") for k, v in attrs_list}
        t = tag.lower()
        cls = attrs.get("class", "").split()
        if attrs.get("id"):
            if attrs["id"] in self.ids:
                self.duplicate_ids.add(attrs["id"])
            self.ids.add(attrs["id"])
        if "swiss-path" in cls:
            self.has_path = True
        if "swiss-bar" in cls and "has-chapters" in cls:
            self.has_chapters = True
        if t == "button" and attrs.get("popovertarget") == "chapterMenu":
            self.chapter_button = True
        if "swiss-nav" in cls or attrs.get("id") == "chapterMenu":
            self._menu = self.nav_links if "swiss-nav" in cls else self.chapter_links
            self._menu_tag = t
        if t == self._menu_tag:
            self._menu_depth += 1
        if t == "html":
            self.archetype = attrs.get("data-archetype")
        elif t == "h1":
            self.h1_count += 1
        elif t == "link":
            self.links.append((self._event_idx, attrs))
        elif t == "style":
            self._in_style = True
            self._style_buf = []
            self._style_pos = self._event_idx
        elif t == "script":
            self._in_script = True
            self._script_buf = []
            self._script_attrs = attrs
            self._script_pos = self._event_idx
        elif t == "img":
            self.imgs.append(attrs)
        elif t == "a":
            if self._menu is not None:
                self._menu.append(attrs.get("href", ""))
            if ("skip-link" in cls or "skip" in cls) and attrs.get("href") == "#mainContent":
                self.has_skip = True
            if self._in_footer and attrs.get("href"):
                self.footer_has_link = True
        elif t == "footer":
            if "swiss-footer" in cls or "prime-footer" in cls:
                self.has_footer = True
                self._in_footer = True

    def handle_endtag(self, tag: str) -> None:
        t = tag.lower()
        if t == self._menu_tag:
            self._menu_depth -= 1
            if self._menu_depth == 0:
                self._menu = None
                self._menu_tag = ""
        if t == "style" and self._in_style:
            self._in_style = False
            self.styles.append((self._style_pos, "".join(self._style_buf)))
        elif t == "script" and self._in_script:
            self._in_script = False
            self.scripts.append((self._script_pos, self._script_attrs, "".join(self._script_buf)))
        elif t == "footer" and self._in_footer:
            self._in_footer = False

    def handle_data(self, data: str) -> None:
        if self._in_style:
            self._style_buf.append(data)
        elif self._in_script:
            self._script_buf.append(data)


def check_css_text(
    css: str,
    label: str,
    is_prime_css: bool,
    errors: list[str],
    warnings: list[str],
) -> dict[str, int]:
    clean, allows = strip_css_comments_preserve_allow(css)
    stats = {"sticky_topbars": 0, "allows": len(allows)}

    low = clean.lower()
    if "fonts.googleapis.com" in low or "fonts.gstatic.com" in low:
        errors.append(f"[{label}] B03: Google Fonts URL found in CSS")
    for bf in BANNED_FONTS:
        if re.search(rf"font-family\s*:[^;]*\b{re.escape(bf)}\b", low):
            errors.append(f"[{label}] B03: overused/banned font family '{bf}' found in CSS")

    for m in re.finditer(r"font-style\s*:\s*(italic|oblique)\b", clean, re.I):
        if not has_allow(allows, m.start(), "B04"):
            errors.append(f"[{label}] B04: disallowed font-style:{m.group(1)}")
    for m in re.finditer(r"font(?:-weight)?\s*:\s*[^;]*\b([89]\d{2})\b", clean, re.I):
        if not has_allow(allows, m.start(), "B04"):
            errors.append(f"[{label}] B04: font-weight {m.group(1)} > 700")

    if not is_prime_css and re.search(r"data-theme\s*=", clean):
        errors.append(f"[{label}] B05: legacy [data-theme] selector remains in CSS")

    for sel, body, body_start in parse_css_blocks(clean):
        if not is_prime_css:
            for m in re.finditer(r"(--[a-z0-9-]+)\s*:", body):
                if m.group(1) in CORE_TOKENS:
                    errors.append(f"[{label}] B07: page CSS redefines core token '{m.group(1)}' in '{sel}'")

            body_no_url = re.sub(r"url\([^)]*\)", "", body)
            for m in re.finditer(r"(--[a-z0-9-]+)?\s*:\s*([^;]+);", body_no_url):
                prop = (m.group(1) or "").strip()
                val = m.group(2)
                pos = body_start + m.start()
                if has_allow(allows, pos, "B08"):
                    continue
                is_band = prop.startswith("--band-")
                for hm in re.finditer(r"#([0-9a-fA-F]{3,8})\b", val):
                    nh = norm_hex(hm.group(0))
                    if not nh:
                        continue
                    s, l = hsl_sl(nh)
                    limit = 72.0 if is_band else 80.0
                    if s >= limit and 8.0 < l < 92.0:
                        errors.append(f"[{label}] B08: color {hm.group(0)} (S={s:.1f}%, L={l:.1f}%) exceeds {limit:.0f}% in '{sel}'")
                for hslm in re.finditer(r"hsl\(\s*[\d.]+\s*,?\s*([\d.]+)%\s*,?\s*([\d.]+)%", val, re.I):
                    s_val = float(hslm.group(1))
                    limit = 72.0 if is_band else 80.0
                    if (is_band and s_val > limit) or (not is_band and s_val >= limit):
                        errors.append(f"[{label}] B08: hsl saturation {s_val:.1f}% exceeds {limit:.0f}% in '{sel}'")

        for m in re.finditer(r"(?:repeating-)?linear-gradient\(", body, re.I):
            pos = body_start + m.start()
            if has_allow(allows, pos, "B10"):
                continue
            errors.append(f"[{label}] B10: disallowed gradient in '{sel}'")

        for m in re.finditer(r"border-(?:left|right)\s*:\s*([\d.]+)px\s+solid", body, re.I):
            if float(m.group(1)) >= 2.5 and not has_allow(allows, body_start + m.start(), "B11"):
                errors.append(f"[{label}] B11: single-side accent border ({m.group(0)}) in '{sel}'")

        for m in re.finditer(r"box-shadow\s*:\s*([^;]+);", body, re.I):
            sval = m.group(1).strip().lower()
            if sval == "none" or has_allow(allows, body_start + m.start(), "B11"):
                continue
            is_ring_only = all(
                re.match(r"^(?:inset\s+)?0\s+0\s+0\s+[\d.]+px", part.strip())
                for part in re.split(r",(?![^()]*\))", sval)
                if part.strip()
            )
            if is_ring_only:
                continue
            if not FLOAT_SELECTOR_RE.search(sel):
                errors.append(f"[{label}] B11: non-floating box-shadow in '{sel}': {sval[:60]}")

        if re.search(r"position\s*:\s*sticky\b", body, re.I) and re.search(r"\btop\s*:", body, re.I):
            if not re.search(r"(thead|\bth\b|\btd\b|\.inspector|\.toc|\.swiss-aside|aside)", sel, re.I):
                if not has_allow(allows, body_start, "B12"):
                    stats["sticky_topbars"] += 1

    if stats["allows"] > 4:
        warnings.append(f"[{label}] {stats['allows']} brand-allow annotations (>4)")
    return stats


def check_prime_css_tokens(prime_css_path: Path, errors: list[str]) -> None:
    css = prime_css_path.read_text(encoding="utf-8")
    light_tokens = extract_root_tokens(css, lambda s: s.strip() == ":root")
    dark_override = extract_root_tokens(
        css,
        lambda s: ":root[data-color-scheme='dark']" in s or ':root[data-color-scheme="dark"]' in s,
    )
    dark_tokens = {**light_tokens, **dark_override}

    for mode, toks in (("light", light_tokens), ("dark", dark_tokens)):
        bg = resolve_token(toks, "--ground")
        sf = resolve_token(toks, "--plate")
        if not bg or not sf:
            errors.append(f"[prime.css] B09: missing --ground or --plate in {mode}")
            continue
        for name in (
            "--ink", "--ink-body", "--ink-muted", "--ink-soft", "--signal",
            "--status-info", "--status-success", "--status-warning", "--status-danger",
        ):
            val = resolve_token(toks, name)
            if not val:
                errors.append(f"[prime.css] B09: missing {name} in {mode}")
                continue
            s, l = hsl_sl(val)
            if s >= 82.0 and 5.0 < l < 95.0:
                errors.append(f"[prime.css] B09: {mode} {name}={val} S={s:.1f}% >= 82%")
            for bg_name, bg_hex in (("--ground", bg), ("--plate", sf)):
                cr = contrast_ratio(val, bg_hex)
                if cr < 4.5:
                    errors.append(f"[prime.css] B09: {mode} {name} ({val}) vs {bg_name} ({bg_hex}) contrast {cr:.2f} < 4.5")
        for i in range(1, 7):
            name = f"--cat-{i}"
            val = resolve_token(toks, name)
            if not val:
                continue
            for bg_name, bg_hex in (("--ground", bg), ("--plate", sf)):
                cr = contrast_ratio(val, bg_hex)
                if cr < 3.0:
                    errors.append(f"[prime.css] B09: {mode} {name} vs {bg_name} contrast {cr:.2f} < 3.0")


def check_page(html_path: Path, site_root: Path, errors: list[str], warnings: list[str]) -> None:
    rel = str(html_path.relative_to(site_root))
    is_pending = html_path.relative_to(site_root).parts[0] in PENDING_LEGACY_DIRS
    text = html_path.read_text(encoding="utf-8")
    parser = PageParser()
    parser.feed(text)

    if parser.archetype not in VALID_ARCHETYPES:
        errors.append(f"[{rel}] B01: missing or invalid data-archetype='{parser.archetype}'")

    if parser.h1_count != 1:
        errors.append(f"[{rel}] B02: expected exactly 1 <h1>, found {parser.h1_count}")

    prime_dir = (site_root / "assets" / "prime").resolve()
    seen_assets = {"css": False, "js": False, "favicon": False, "apple": False, "font": False}
    first_style_pos: int | None = None
    linked_css_files: list[Path] = []
    valid_fonts = {
        prime_dir / "fonts" / "ibm-plex-sans-latin.woff2",
    }

    for pos, attrs in parser.links:
        href = attrs.get("href", "")
        rel_attr = attrs.get("rel", "").lower()
        if "fonts.googleapis.com" in href or "fonts.gstatic.com" in href:
            errors.append(f"[{rel}] B03: Google Fonts <link> found: {href}")
        if "stylesheet" in rel_attr:
            if first_style_pos is None:
                first_style_pos = pos
            clean_href = href.split("?", 1)[0]
            if clean_href and not clean_href.startswith(("http://", "https://", "data:")):
                resolved = (html_path.parent / clean_href).resolve()
                if not resolved.is_file():
                    errors.append(f"[{rel}] B06: stylesheet not found: {href}")
                elif resolved == (prime_dir / "prime.css"):
                    seen_assets["css"] = True
                else:
                    linked_css_files.append(resolved)
        elif "icon" in rel_attr and "apple-touch-icon" not in rel_attr:
            clean_href = href.split("?", 1)[0]
            if clean_href and (html_path.parent / clean_href).resolve() == (prime_dir / "favicon.svg"):
                seen_assets["favicon"] = True
        elif "apple-touch-icon" in rel_attr:
            clean_href = href.split("?", 1)[0]
            if clean_href and (html_path.parent / clean_href).resolve() == (prime_dir / "apple-touch-icon.png"):
                seen_assets["apple"] = True
        elif "preload" in rel_attr and attrs.get("as") == "font":
            clean_href = href.split("?", 1)[0]
            if clean_href and (html_path.parent / clean_href).resolve() in valid_fonts:
                seen_assets["font"] = True

    for pos, _ in parser.styles:
        if first_style_pos is None or pos < first_style_pos:
            first_style_pos = pos

    fouc_pos: int | None = None
    for pos, attrs, body in parser.scripts:
        src = attrs.get("src", "")
        if src:
            clean_src = src.split("?", 1)[0]
            if not clean_src.startswith(("http://", "https://")):
                if (html_path.parent / clean_src).resolve() == (prime_dir / "prime.js"):
                    seen_assets["js"] = True
                    if "defer" not in attrs:
                        errors.append(f"[{rel}] B06: prime.js script must have defer attribute")
        else:
            if "prime-color-scheme" in body and "colorScheme" in body and "matchMedia" in body:
                if fouc_pos is None:
                    fouc_pos = pos
            if "data-theme" in body:
                errors.append(f"[{rel}] B05: legacy data-theme script remains in inline <script>")

    if fouc_pos is None:
        errors.append(f"[{rel}] B05: missing FOUC color-scheme inline script")
    elif first_style_pos is not None and fouc_pos > first_style_pos:
        errors.append(f"[{rel}] B05: FOUC script must appear before first stylesheet/<style>")

    for key, ok in seen_assets.items():
        if not ok:
            errors.append(f"[{rel}] B06: missing required assets/prime reference ({key})")

    sticky_total = 0
    if re.search(r'<header[^>]+class="[^"]*\b(swiss-bar|prime-island)\b', text):
        sticky_total += 1

    for idx, (_, style_body) in enumerate(parser.styles):
        if is_pending:
            continue
        st = check_css_text(style_body, f"{rel}<style#{idx + 1}>", False, errors, warnings)
        sticky_total += st["sticky_topbars"]

    for css_file in linked_css_files:
        if is_pending:
            warnings.append(f"[{rel}] pending Swiss v2 migration (legacy CSS skipped)")
            continue
        css_rel = str(css_file.relative_to(site_root))
        st = check_css_text(css_file.read_text(encoding="utf-8"), css_rel, False, errors, warnings)
        sticky_total += st["sticky_topbars"]

    if sticky_total > 1:
        errors.append(f"[{rel}] B12: found {sticky_total} page-level sticky topbars (max 1)")

    if not parser.has_skip or "mainContent" not in parser.ids:
        errors.append(f"[{rel}] B13: missing skip-link -> #mainContent pair")

    for img in parser.imgs:
        if "alt" not in img:
            errors.append(f"[{rel}] B14: <img> missing alt: {img.get('src', '')}")
        if not (img.get("width") and img.get("height")):
            errors.append(f"[{rel}] B14: <img> missing width/height: {img.get('src', '')}")

    if parser.duplicate_ids:
        examples = ", ".join(sorted(parser.duplicate_ids)[:5])
        errors.append(f"[{rel}] B15: duplicate IDs: {examples}")
    if not parser.has_path:
        errors.append(f"[{rel}] B15: missing responsive .swiss-path")
    if parser.has_chapters or parser.chapter_button or "chapterMenu" in parser.ids:
        if not (parser.has_chapters and parser.chapter_button and parser.chapter_links):
            errors.append(f"[{rel}] B15: incomplete mobile chapter navigation")
        elif parser.nav_links != parser.chapter_links:
            errors.append(f"[{rel}] B15: desktop and mobile navigation links differ in order or target")
    for href in parser.nav_links:
        if href.startswith("#") and href[1:] not in parser.ids:
            errors.append(f"[{rel}] B15: navigation target not found: {href}")

    if not parser.has_footer or not parser.footer_has_link:
        warnings.append(f"[{rel}] B16: missing .swiss-footer/.prime-footer or link inside footer")

    if rel == "index.html":
        rows = len(re.findall(r'class="[^"]*\bidx-row\b', text))
        leaves = len(re.findall(r'class="[^"]*\bidx-leaf\b', text))
        has_rules = len(re.findall(r'main:has\(\.idx-list\s+li:nth-child\(\d+\)', text))
        if rows != leaves or rows != has_rules:
            errors.append(
                f"[{rel}] B17: homepage catalogue mismatch (idx-row={rows}, idx-leaf={leaves}, :has={has_rules})"
            )


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--site-root", default=".", help="Path to published site root")
    ap.add_argument("--strict", action="store_true", help="Treat warnings as errors")
    ap.add_argument("--json", action="store_true", help="Output JSON summary")
    args = ap.parse_args()

    site_root = Path(args.site_root).resolve()
    errors: list[str] = []
    warnings: list[str] = []

    prime_css = site_root / "assets" / "prime" / "prime.css"
    if not prime_css.exists():
        errors.append(f"[site] missing {prime_css}")
    else:
        check_prime_css_tokens(prime_css, errors)
        pcss_text = prime_css.read_text(encoding="utf-8")
        if "prefers-reduced-motion" not in pcss_text or "0s" not in pcss_text:
            errors.append("[prime.css] B13: missing prefers-reduced-motion:reduce 0s reset")

    html_files = sorted(
        p for p in site_root.rglob("*.html")
        if ".git" not in p.parts and "tools" not in p.parts and "brand" not in p.parts and "__preview" not in p.parts
    )
    for html_file in html_files:
        check_page(html_file, site_root, errors, warnings)

    if args.json:
        print(json.dumps({"pages": len(html_files), "errors": errors, "warnings": warnings}, ensure_ascii=False, indent=2))
    else:
        print(f"Checked {len(html_files)} HTML page(s): {len(errors)} error(s), {len(warnings)} warning(s)")
        for e in errors:
            print(f"  ERROR: {e}")
        for w in warnings:
            print(f"  WARN : {w}")

    if errors or (args.strict and warnings):
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
