#!/usr/bin/env python3
"""Apply Anthropic 2023-2025 backfill JSON into ai-lab-controversies/index.html and root index.html."""
from __future__ import annotations

import json
import re
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DOSSIER_PATH = ROOT / "ai-lab-controversies" / "index.html"
INDEX_PATH = ROOT / "index.html"
BACKFILL_PATH = ROOT / "ai-lab-controversies" / "anthropic-2023-2025-backfill.json"


def main() -> None:
    payload = json.loads(BACKFILL_PATH.read_text(encoding="utf-8"))
    compiled_date: str = payload["compiledDate"]
    status_fixes: dict[str, dict[str, str]] = payload["statusFixes"]
    new_events: list[dict] = payload["newEvents"]

    html = DOSSIER_PATH.read_text(encoding="utf-8")
    root_html = INDEX_PATH.read_text(encoding="utf-8")

    m_ev = re.search(r"(var EVENTS\s*=\s*)(\[.*?\])(;\s*\n\s*var ALL_SOURCES)", html, re.S)
    m_src = re.search(r"(var ALL_SOURCES\s*=\s*)(\[.*?\])(;)", html, re.S)
    if not m_ev or not m_src:
        raise RuntimeError("Could not locate EVENTS or ALL_SOURCES in ai-lab-controversies/index.html")

    events: list[dict] = json.loads(m_ev.group(2))
    all_sources: list[dict] = json.loads(m_src.group(2))

    # 1. Apply status fixes
    for ev in events:
        if ev["code"] in status_fixes:
            ev["statusKey"] = status_fixes[ev["code"]]["statusKey"]
            ev["statusLabel"] = status_fixes[ev["code"]]["statusLabel"]

    # 2. Idempotently insert new events (skip any code already present)
    existing_codes = {ev["code"] for ev in events}
    to_add = [ev for ev in new_events if ev["code"] not in existing_codes]
    if to_add:
        last_a_idx = max(i for i, e in enumerate(events) if e["company"] == "anthropic")
        events = events[: last_a_idx + 1] + to_add + events[last_a_idx + 1 :]

    # 3. Merge deduplicated sources
    src_by_url = {s["url"]: s for s in all_sources}
    for ev in to_add:
        for url in ev.get("sources", []):
            if url in src_by_url:
                if "anthropic" not in src_by_url[url]["companies"]:
                    src_by_url[url]["companies"].append("anthropic")
                src_by_url[url]["peer"] = False
            else:
                entry = {"url": url, "companies": ["anthropic"], "peer": False}
                all_sources.append(entry)
                src_by_url[url] = entry
    all_sources.sort(key=lambda x: x["url"])

    # 4. Recompute counts
    total_events = len(events)
    c_counts = Counter(e["company"] for e in events)
    s_counts = Counter(e["statusKey"] for e in events)
    y26_counts = Counter(e["company"] for e in events if e["year"] == "2026")
    y26_total = sum(y26_counts.values())

    total_sources = len(all_sources)
    o_src = sum(1 for s in all_sources if "openai" in s["companies"])
    a_src = sum(1 for s in all_sources if "anthropic" in s["companies"])
    g_src = sum(1 for s in all_sources if "gemini" in s["companies"])
    shared_src = sum(1 for s in all_sources if len(s["companies"]) > 1)

    # 5. Splice updated JSON back into HTML
    html_out = re.sub(
        r"(var EVENTS\s*=\s*)\[.*?\](;\s*\n\s*var ALL_SOURCES)",
        lambda m: m.group(1) + json.dumps(events, ensure_ascii=False, indent=2) + m.group(2),
        html,
        count=1,
        flags=re.S,
    )
    html_out = re.sub(
        r"(var ALL_SOURCES\s*=\s*)\[.*?\](;)",
        lambda m: m.group(1) + json.dumps(all_sources, ensure_ascii=False, indent=2) + m.group(2),
        html_out,
        count=1,
        flags=re.S,
    )

    # 6. Refresh counts & dates in dossier header/controls
    s2_idx = html_out.find("var CATEGORIES = {")
    head, tail = html_out[:s2_idx], html_out[s2_idx:]

    head = re.sub(
        r"OpenAI（\d+ 起）、Anthropic（\d+ 起）與 Gemini（\d+ 起）共 \d+ 起",
        f"OpenAI（{c_counts['openai']} 起）、Anthropic（{c_counts['anthropic']} 起）與 Gemini（{c_counts['gemini']} 起）共 {total_events} 起",
        head,
    )
    head = re.sub(
        r"OpenAI（2015–2026，\d+ 起）、Anthropic（2022–2026，\d+ 起）與 Gemini（2022–2026，\d+ 起）共 \d+ 起",
        f"OpenAI（2015–2026，{c_counts['openai']} 起）、Anthropic（2022–2026，{c_counts['anthropic']} 起）與 Gemini（2022–2026，{c_counts['gemini']} 起）共 {total_events} 起",
        head,
    )
    head = re.sub(
        r"OpenAI \d+ · Anthropic \d+ · Gemini \d+",
        f"OpenAI {c_counts['openai']} · Anthropic {c_counts['anthropic']} · Gemini {c_counts['gemini']}",
        head,
    )
    head = re.sub(
        r"OpenAI \d+ 起・Anthropic \d+ 起・Gemini \d+ 起",
        f"OpenAI {c_counts['openai']} 起・Anthropic {c_counts['anthropic']} 起・Gemini {c_counts['gemini']} 起",
        head,
    )
    head = re.sub(r"事件檔案（\d+ 起）", f"事件檔案（{total_events} 起）", head)
    head = re.sub(r"檢視 \d+ 起事件", f"檢視 {total_events} 起事件", head)
    head = re.sub(r'(<span class="tile-n">)\d+(</span>\s*<span class="tile-l">收錄核心事件)', rf"\g<1>{total_events}\g<2>", head)
    head = re.sub(r'(<span class="tile-n">)\d+ / \d+(</span>\s*<span class="tile-l">已證實／官方承認)', rf"\g<1>{s_counts['confirmed']} / {total_events}\g<2>", head)
    head = re.sub(
        r"另 \d+ 起訴訟調查、\d+ 起判決撤銷、\d+ 起媒體研究、\d+ 起指控爭議",
        f"另 {s_counts['litigation']} 起訴訟調查、{s_counts['ruled']} 起判決撤銷、{s_counts['reported']} 起媒體研究、{s_counts['disputed']} 起指控爭議",
        head,
    )
    head = re.sub(r'(<span class="tile-n">)\d+ 起(</span>\s*<span class="tile-l">2026 單年紀錄高峰)', rf"\g<1>{y26_total} 起\g<2>", head)
    head = re.sub(
        r"Anthropic \d+ 起・OpenAI \d+ 起・Gemini \d+ 起",
        f"Anthropic {y26_counts['anthropic']} 起・OpenAI {y26_counts['openai']} 起・Gemini {y26_counts['gemini']} 起",
        head,
    )
    head = re.sub(r'(data-company="all"[^>]*>全部 <span class="ctrl-count">)\d+(</span>)', rf"\g<1>{total_events}\g<2>", head)
    head = re.sub(r'(data-company="anthropic"[^>]*>.*?Anthropic <span class="ctrl-count">)\d+(</span>)', rf"\g<1>{c_counts['anthropic']}\g<2>", head)
    head = re.sub(r"狀態：全部（\d+）", f"狀態：全部（{total_events}）", head)
    head = re.sub(r"已證實／官方承認（\d+）", f"已證實／官方承認（{s_counts['confirmed']}）", head)
    head = re.sub(r"指控／爭議中（\d+）", f"指控／爭議中（{s_counts['disputed']}）", head)
    head = re.sub(r"訴訟／調查中（\d+）", f"訴訟／調查中（{s_counts['litigation']}）", head)
    head = re.sub(r"媒體揭露／安全研究（\d+）", f"媒體揭露／安全研究（{s_counts['reported']}）", head)
    head = re.sub(r"判決／撤銷（\d+）", f"判決／撤銷（{s_counts['ruled']}）", head)
    head = re.sub(r"顯示 \d+ / \d+ 起事件", f"顯示 {total_events} / {total_events} 起事件", head)

    # Source counts
    head = re.sub(r"\d+ 筆去重原始來源清單", f"{total_sources} 筆去重原始來源清單", head)
    head = re.sub(r"完整來源清單（\d+ 筆）", f"完整來源清單（{total_sources} 筆）", head)
    head = re.sub(r"合併去重後的 \d+ 筆原始來源", f"合併去重後的 {total_sources} 筆原始來源", head)
    head = re.sub(r"跳至 \d+ 筆去重來源清單", f"跳至 {total_sources} 筆去重來源清單", head)
    head = re.sub(r"\d+ Deduplicated URLs", f"{total_sources} Deduplicated URLs", head)
    head = re.sub(r'(<span class="tile-n">)\d+(</span>\s*<span class="tile-l">去重參考來源)', rf"\g<1>{total_sources}\g<2>", head)
    head = re.sub(
        r"OpenAI \d+ 筆・Anthropic \d+ 筆・Gemini \d+ 筆・多方共用 \d+ 筆",
        f"OpenAI {o_src} 筆・Anthropic {a_src} 筆・Gemini {g_src} 筆・多方共用 {shared_src} 筆",
        head,
    )
    head = re.sub(
        r"OpenAI（\d+ 筆）、Anthropic（\d+ 筆）與 Gemini（\d+ 筆）三份清單合併去重後的全部 <strong>\d+ 筆獨立網址</strong>（其中 \d+ 筆為多方共用文獻",
        f"OpenAI（{o_src} 筆）、Anthropic（{a_src} 筆）與 Gemini（{g_src} 筆）三份清單合併去重後的全部 <strong>{total_sources} 筆獨立網址</strong>（其中 {shared_src} 筆為多方共用文獻",
        head,
    )
    head = re.sub(
        r"OpenAI（\d+ 筆）、Anthropic（\d+ 筆）與 Gemini（\d+ 筆）三份清單合併去重後的全部 <strong>\d+ 筆獨立網址</strong>（重疊 \d+ 筆",
        f"OpenAI（{o_src} 筆）、Anthropic（{a_src} 筆）與 Gemini（{g_src} 筆）三份清單合併去重後的全部 <strong>{total_sources} 筆獨立網址</strong>（重疊 {shared_src} 筆",
        head,
    )
    head = re.sub(r'(data-scope="all"[^>]*>全部 <span class="ctrl-count">)\d+(</span>)', rf"\g<1>{total_sources}\g<2>", head)
    head = re.sub(r'(data-scope="anthropic"[^>]*>Anthropic <span class="ctrl-count">)\d+(</span>)', rf"\g<1>{a_src}\g<2>", head)
    head = re.sub(r'(data-scope="openai"[^>]*>OpenAI <span class="ctrl-count">)\d+(</span>)', rf"\g<1>{o_src}\g<2>", head)
    head = re.sub(r'(data-scope="gemini"[^>]*>Gemini <span class="ctrl-count">)\d+(</span>)', rf"\g<1>{g_src}\g<2>", head)
    head = re.sub(r'(data-scope="shared"[^>]*>多方共用 <span class="ctrl-count">)\d+(</span>)', rf"\g<1>{shared_src}\g<2>", head)
    head = re.sub(r"複製全部 \d+ 筆網址", f"複製全部 {total_sources} 筆網址", head)
    head = re.sub(r"顯示 \d+ / \d+ 筆來源", f"顯示 {total_sources} / {total_sources} 筆來源", head)
    head = re.sub(r'(<time datetime=")\d{4}-\d{2}-\d{2}(">)\d{4}-\d{2}-\d{2}(</time>)', rf"\g<1>{compiled_date}\g<2>{compiled_date}\g<3>", head)

    DOSSIER_PATH.write_text(head + tail, encoding="utf-8")

    # 7. Refresh root index.html card for ai-lab-controversies
    root_out = re.sub(
        r'(<time class="idx-date" datetime=")\d{4}-\d{2}-\d{2}(">)\d{4}-\d{2}-\d{2}(</time>\s*<span class="idx-kind">調查報告</span>\s*</div>\s*<div class="idx-main">\s*<h2 class="idx-title"><a class="idx-link" href="ai-lab-controversies/">)',
        rf"\g<1>{compiled_date}\g<2>{compiled_date}\g<3>",
        root_html,
        count=1,
    )
    root_out = re.sub(
        r"OpenAI（\d+ 起）、Anthropic（\d+ 起）與 Gemini（\d+ 起）共 \d+ 起公開爭議事件",
        f"OpenAI（{c_counts['openai']} 起）、Anthropic（{c_counts['anthropic']} 起）與 Gemini（{c_counts['gemini']} 起）共 {total_events} 起公開爭議事件",
        root_out,
        count=1,
    )
    root_out = re.sub(
        r"完整 \d+ 筆去重原始來源清單",
        f"完整 {total_sources} 筆去重原始來源清單",
        root_out,
        count=1,
    )
    root_out = re.sub(
        r"DOSSIER · \d+ EVENTS",
        f"DOSSIER · {total_events} EVENTS",
        root_out,
        count=1,
    )
    INDEX_PATH.write_text(root_out, encoding="utf-8")

    print(
        f"Updated: {total_events} events "
        f"(OpenAI {c_counts['openai']}, Anthropic {c_counts['anthropic']}, Gemini {c_counts['gemini']}), "
        f"{total_sources} deduplicated sources, compiled {compiled_date}."
    )


if __name__ == "__main__":
    main()
