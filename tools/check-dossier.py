# /// script
# requires-python = ">=3.11"
# dependencies = []
# ///
"""離線檢查事件檔案，可選擇連線查找 Claude、OpenAI 或 Google 的事故紀錄。"""

import argparse
import calendar
import html
import json
import re
import time
from collections import Counter
from datetime import date, timedelta
from http.client import IncompleteRead
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import unquote, urljoin, urlsplit
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
PAGE = ROOT / "ai-lab-controversies/index.html"
LABS = {"openai": "O", "anthropic": "A", "gemini": "G"}
STATUS = "https://status.claude.com"


def embedded(page, name):
    start = re.search(rf"\bvar {name}\s*=\s*", page)
    if not start:
        raise ValueError(f"找不到 {name}")
    return json.JSONDecoder().raw_decode(page[start.end():])[0]


def check(page, home, events, sources):
    registry = {row["url"]: row for row in sources}
    if len(registry) != len(sources):
        raise ValueError("來源清單有重複網址")
    categories = set(embedded(page, "CATEGORY_ORDER"))
    codes = set()
    cited = set()
    for event in events:
        code, lab, urls = event["code"], event["company"], event["sources"]
        if code in codes or code != f"{LABS[lab]}{event['num']:02d}":
            raise ValueError(f"{code} 重複或與公司、編號不符")
        codes.add(code)
        if (
            not event["categories"]
            or event["category"] != event["categories"][0]
            or len(event["categories"]) != len(set(event["categories"]))
            or event["year"] != event["date"][:4]
            or not categories.issuperset(event["categories"])
            or event["year"] != event["sortDate"][:4]
        ):
            raise ValueError(f"{code} 分類或年份不符")
        if not urls or len(urls) != len(set(urls)):
            raise ValueError(f"{code} 缺少來源或重複引用")
        for url in urls:
            row = registry.get(url)
            if not row or lab not in row["companies"] or row["peer"]:
                raise ValueError(f"{code} 來源歸屬不符 {url}")
            cited.add(url)
    for url, row in registry.items():
        if not re.fullmatch(r'https?://[^\s<>"]+', url):
            raise ValueError(f"網址格式有誤 {url}")
        labs = row["companies"]
        if not labs or not set(labs).issubset(LABS) or len(labs) != len(set(labs)):
            raise ValueError(f"來源公司的標籤有誤 {url}")
        if not row["peer"] and url not in cited:
            raise ValueError(f"來源沒有對應事件 {url}")
    for code in re.findall(r'data-jump-event="([^"]+)"', page):
        if code not in codes:
            raise ValueError(f"對照表指向不存在的事件 {code}")

    companies = Counter(e["company"] for e in events)
    scopes = Counter(lab for row in sources for lab in row["companies"])
    scopes["peer"] = sum(row["peer"] for row in sources)
    scopes["shared"] = sum(len(row["companies"]) > 1 for row in sources)
    for attr, counts, total in [("company", companies, len(events)), ("src-scope", scopes, len(sources))]:
        pairs = re.findall(rf'data-{attr}="([^"]+)"[^>\n]*>.*?class="ctrl-count">(\d+)<', page)
        counts["all"] = total
        if {k: int(n) for k, n in pairs} != dict(counts):
            raise ValueError(f"data-{attr} 篩選筆數應為 {dict(counts)}")
    states = Counter(e["statusKey"] for e in events)
    states["all"] = len(events)
    options = re.findall(r'<option value="([^"]+)">[^<]+（(\d+)）</option>', page)
    if {k: int(n) for k, n in options} != dict(states):
        raise ValueError(f"證據狀態筆數應為 {dict(states)}")
    tiles = re.findall(r'<span class="tile-n">([^<]+)</span>', page)
    year = max(e["year"] for e in events)
    annual = sum(e["year"] == year for e in events)
    if tiles != [str(len(events)), f"{states['confirmed']} / {len(events)}", f"{annual} 起", str(len(sources))]:
        raise ValueError("頁首事件、證據狀態、年度或來源總數過期")
    articles = re.findall(r'<article class="idx-row">.*?</article>', home, re.S)
    entry = next((a for a in articles if 'href="ai-lab-controversies/"' in a), "")
    if f"DOSSIER · {len(events)} EVENTS" not in entry or f"{len(sources)} 筆" not in entry:
        raise ValueError("首頁事件或來源筆數過期")
    # These strings are visible before JavaScript updates the interactive controls.
    labels = {"openai": "OpenAI", "anthropic": "Anthropic", "gemini": "Gemini"}
    latest = Counter(e["company"] for e in events if e["year"] == year)
    header = page.split('<div class="overview-grid">', 1)[0]
    for lab, title in labels.items():
        if f"{title}（{companies[lab]} 起）" not in entry or f"{title} {companies[lab]} 起" not in header:
            raise ValueError(f"{title} 的首頁或頁首收錄數過期")
        if f"{title} {latest[lab]} 起" not in header:
            raise ValueError(f"{title} 的 {year} 年收錄數過期")
        if f"{title} {scopes[lab]} 筆" not in header or f"{title}（{scopes[lab]} 筆）" not in page:
            raise ValueError(f"{title} 的來源摘要過期")
    if f'事件檔案（{len(events)} 起）' not in header or f'完整來源清單（{len(sources)} 筆）' not in header:
        raise ValueError("章節選單筆數過期")
    if f'複製全部 {len(sources)} 筆網址' not in page:
        raise ValueError("複製來源按鈕數量過期")
    stamp = re.search(r'<p class="byline">.*?datetime="([\d-]+)"', page)
    updated = re.search(r'Updated <time datetime="([\d-]+)"', home)
    if not stamp or not updated or updated[1] < stamp[1] or f'datetime="{stamp[1]}"' not in entry:
        raise ValueError("首頁日期與檔案更新日不符")


def has_domain(url, domain):
    # Count the original site in Wayback captures, but ignore referral parameters.
    parsed = urlsplit(url)
    hosts = [parsed.hostname or ""]
    if parsed.hostname == "web.archive.org":
        capture = re.match(r"/web/[^/]+/(https?://.+)", unquote(parsed.path), re.I)
        if capture:
            hosts.append(urlsplit(capture[1]).hostname or "")
    return any(host == domain or host.endswith("." + domain) for host in hosts)


def report(events, domain):
    for lab in LABS:
        group = [e for e in events if e["company"] == lab]
        years = Counter(e["year"] for e in group)
        urls = {url for e in group for url in e["sources"]}
        single = [e["code"] for e in group if len(e["sources"]) == 1]
        print(f"{lab}  {len(group)} 起，事件直接引用 {len(urls)} 個網址，單一網址 {len(single)} 起")
        print("  " + "  ".join(f"{year}={years[year]}" for year in sorted(years)))
        if single:
            print("  單一網址  " + " ".join(single))
        if domain:
            found = [e["code"] for e in group if any(has_domain(u, domain) for u in e["sources"])]
            print(f"  {domain}  {len(found)} 起  {' '.join(found)}".rstrip())


def fetch_history(url):
    for attempt in range(3):
        try:
            with urlopen(url, timeout=30) as response:
                return response.read().decode()
        except (OSError, IncompleteRead) as exc:
            if attempt == 2 or (isinstance(exc, HTTPError) and exc.code < 500):
                raise ValueError(f"無法讀取 {url}，{exc}") from exc
            time.sleep(2 ** attempt)


def history(years):
    """Read all requested months, failing explicitly if pagination skips a month."""
    today = date.today()
    wanted = {(y, m) for y in years for m in range(1, 13) if (y, m) <= (today.year, today.month)}
    previous_start = None
    incidents = {}
    page = 0
    while wanted:
        page += 1
        url = f"{STATUS}/history?page={page}"
        doc = fetch_history(url)
        match = re.search(r'data-react-class="HistoryIndex" data-react-props="([^"]+)"', doc)
        if not match:
            raise ValueError(f"無法辨識事故歷史頁面 {url}")
        data = json.loads(html.unescape(match[1]))
        start = date.fromisoformat(data["start_time"][:10])
        end = date.fromisoformat(data["end_time"][:10])
        if start > end or (previous_start and end + timedelta(days=1) != previous_start):
            raise ValueError(f"事故頁日期不連續，請檢查分頁 {url}")
        previous_start = start
        for month in data["months"]:
            key = month["year"], list(calendar.month_name).index(month["name"])
            if key not in wanted:
                continue
            wanted.remove(key)
            for item in month["incidents"]:
                incidents[item["code"]] = (key, item["name"], item["message"] or "")
        if wanted and min(wanted) >= (start.year, start.month):
            raise ValueError(f"事故歷史未涵蓋所有指定月份，請檢查分頁 {url}")
    return incidents


def leads(years, pattern, events):
    prefixes = (f"{STATUS}/incidents/", "https://status.anthropic.com/incidents/")
    linked = {
        urlsplit(u).path.rstrip("/").split("/")[-1]
        for e in events for u in e["sources"] if u.startswith(prefixes)
    }
    records = history(years)
    print(f"Claude Status 共 {len(records)} 筆，已引用 {len(records.keys() & linked)} 筆。下列未引用網址仍須逐筆核對。")
    for code, ((year, month), name, message) in sorted(records.items(), key=lambda pair: pair[1][0]):
        if code not in linked and (not pattern or pattern.search(name + " " + message)):
            print(f"{year}-{month:02d}  {' '.join(name.split())}  {STATUS}/incidents/{code}")


def month_number(name, short=False):
    months = calendar.month_abbr if short else calendar.month_name
    return list(months).index(name)


def openai_records(page, years):
    """The archive shows a rolling quarter. Read the day under its month, in UTC."""
    page.goto("https://status.openai.com/history", wait_until="load")
    # Server-rendered dates are local to the network. Let the first render
    # replace them with the browser's UTC dates before reading any rows.
    page.wait_for_timeout(1800)
    prev = page.get_by_role("button", name="Previous period")
    previous = last_url = last_period = None
    rows = {}
    while True:
        # The period label changes before the previous list is replaced. Take
        # one DOM snapshot only after both have changed and rows are visible.
        text, items = page.wait_for_function("""([last, period]) => {
          const label = document.querySelector('button[aria-label="Previous period"] + div');
          const links = [...document.querySelectorAll('a[href*="/incidents/"]')];
          if (!label || label.innerText === period || !links.length ||
              links.some(a => a.href === last)) return false;
          const rows = links.map(a => {
            const day = a.parentElement.parentElement;
            const month = day.parentElement.parentElement.firstElementChild;
            return [a.href, month.textContent.trim(),
                    day.firstElementChild.firstElementChild.textContent.trim(), a.innerText];
          });
          return [label.innerText, rows];
        }""", arg=[last_url, last_period]).json_value()
        parts = re.findall(r"([A-Z][a-z]{2}) (20\d{2})", text)
        if len(parts) != 2:
            raise ValueError(f"無法辨識 OpenAI 事故頁的月份 {text}")
        start, end = [(int(y), month_number(m, short=True)) for m, y in parts]
        if start > end or (previous and end != previous):
            raise ValueError(f"OpenAI 事故頁日期不連續，請檢查分頁 {text}")
        for url, month, day, body in items:
            if not body.strip():
                raise ValueError(f"無法讀取 OpenAI 事故標題 {url}")
            number = month_number(month)
            year = end[0] - (number > end[1])
            if not start <= (year, number) <= end:
                raise ValueError(f"OpenAI 事故日期超出 {text} 的範圍，請檢查 {url}")
            stamp = date(year, number, int(day))
            rows[url] = stamp, body.splitlines()[0], body, url
        if start < (min(years), 1) or prev.is_disabled():
            break
        previous, last_url, last_period = start, items[0][0], text
        prev.click()
    return list(rows.values())


def studio_records(page):
    """AI Studio can post several updates for one incident under different days."""
    url = "https://aistudio.google.com/status"
    page.goto(url, wait_until="domcontentloaded")
    titles = page.locator("ms-status-daily-log .incident-title-wrapper")
    titles.first.wait_for(state="attached")
    entries = titles.evaluate_all("""els => els.map(el => {
      const day = el.closest('ms-status-daily-log').parentElement.querySelector('.daily-log-date');
      const updates = [];
      for (let n = el.nextElementSibling; n?.classList.contains('incident-event'); n = n.nextElementSibling) {
        updates.push(n.innerText);
      }
      return [day.innerText, el.innerText, updates.join(' ')];
    })""")
    records = []
    for stamp, name, body in entries:
        month, day, year = stamp.replace(",", "").split()
        if not name.strip() or not body.strip():
            raise ValueError(f"AI Studio 公告缺少標題或更新內容，請檢查 {stamp}")
        when = date(int(year), month_number(month, short=True), int(day))
        records.append((when, name, body, url))
    return records


def google_records(base):
    # The JSON feeds have a limited date range. Search updates too, since an
    # incident affecting multiple products can have a generic title.
    feed = json.loads(fetch_history(base + "incidents.json"))
    if not feed:
        raise ValueError(f"事故清單是空的，請檢查 {base}")
    print(f"  {base}  本次資料的起始日範圍 {min(r['begin'] for r in feed)[:10]} 至 {max(r['begin'] for r in feed)[:10]}")
    records = []
    for item in feed:
        title = item["external_desc"].strip()
        updates = " ".join(r["text"] for r in item["updates"])
        products = " ".join(p["title"] for p in item["affected_products"])
        body = " ".join([title, products, item["service_name"], updates])
        if re.search(r"Gemini|NotebookLM", body, re.I):
            summary = re.sub(r"^\s*\*+(?:summary|title):?\*+\s*:?\s*", "", title, flags=re.I)
            records.append((date.fromisoformat(item["begin"][:10]), summary, body, urljoin(base, item["uri"])))
    return records


def print_records(name, records, years, pattern, events, shared_page=False):
    linked = {url for e in events for url in e["sources"]}
    selected = sorted(row for row in records if row[0].year in years)
    coverage = ""
    if records:
        coverage = f"（本次可見 {min(records)[0]} 至 {max(records)[0]}）"
    if shared_page:
        print(f"{name}{coverage} 指定年度共 {len(selected)} 則更新。共用同一網址，保留全部符合條件的日期供比對。")
    else:
        cited = sum(url in linked for _, _, _, url in selected)
        print(f"{name}{coverage} 指定年度共 {len(selected)} 筆，已引用 {cited} 筆。下列未引用網址仍須逐筆核對。")
    for stamp, title, body, url in selected:
        if not shared_page and url in linked:
            continue
        if not pattern or pattern.search(title + " " + body):
            print(f"{stamp}  {' '.join(title.split())}  {url}")


def browser_leads(args, pattern, events):
    try:
        from playwright.sync_api import Error, sync_playwright
    except ImportError as exc:
        raise ValueError("請以 uv run --no-project --with playwright tools/check-dossier.py 加上查詢條件執行") from exc
    try:
        with sync_playwright() as pw:
            try:
                browser = pw.chromium.launch(headless=True)
            except Error:
                browser = pw.chromium.launch(channel="chrome", headless=True)
            try:
                page = browser.new_page(locale="en-US", timezone_id="Etc/UTC")
                if args.openai_history:
                    rows = openai_records(page, args.openai_history)
                    print_records("OpenAI Status", rows, args.openai_history, pattern, events)
                if args.gemini_history:
                    print_records("AI Studio", studio_records(page), args.gemini_history, pattern, events, shared_page=True)
            finally:
                browser.close()
    except Error as exc:
        raise ValueError(f"無法載入官方歷史頁或辨識分頁，{exc}") from exc
    if args.gemini_history:
        for name, base in [
            ("Google Workspace", "https://www.google.com/appsstatus/dashboard/"),
            ("Google Cloud", "https://status.cloud.google.com/"),
        ]:
            print_records(name, google_records(base), args.gemini_history, pattern, events)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--domain", help="依網域統計直接引用的事件，含子網域和網頁存檔")
    parser.add_argument("--claude-history", nargs="+", type=int, metavar="YEAR", help="連線讀指定年度的官方事故紀錄")
    parser.add_argument("--openai-history", nargs="+", type=int, metavar="YEAR", help="連線讀取 OpenAI Status，需要 Playwright")
    parser.add_argument("--gemini-history", nargs="+", type=int, metavar="YEAR", help="查 AI Studio、Workspace 與 Cloud 公告，需要 Playwright")
    parser.add_argument("--match", help="以正規表示式篩選事故標題或更新，忽略大小寫")
    args = parser.parse_args()
    if args.match and not (args.claude_history or args.openai_history or args.gemini_history):
        parser.error("--match 需要 --claude-history、--openai-history 或 --gemini-history")
    for name, years, first in [
        ("Claude Status", args.claude_history, 2023),
        ("OpenAI Status", args.openai_history, 2021),
        ("Gemini", args.gemini_history, 2022),
    ]:
        if years and not all(first <= year <= date.today().year for year in years):
            parser.error(f"{name} 年份範圍為 {first} 至今年")
    try:
        page = PAGE.read_text(encoding="utf-8")
        events, sources = embedded(page, "EVENTS"), embedded(page, "ALL_SOURCES")
        check(page, (ROOT / "index.html").read_text(encoding="utf-8"), events, sources)
        print(f"事件 {len(events)} 起，來源清單 {len(sources)} 個網址")
        report(events, args.domain.lower() if args.domain else None)
        pattern = re.compile(args.match, re.I) if args.match else None
        if args.claude_history:
            leads(args.claude_history, pattern, events)
        if args.openai_history or args.gemini_history:
            browser_leads(args, pattern, events)
    except (OSError, KeyError, TypeError, ValueError, re.error) as exc:
        parser.exit(1, f"檢查未完成，{exc}\n")


if __name__ == "__main__":
    main()
