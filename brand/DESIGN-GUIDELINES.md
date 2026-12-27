# Jimmy-Prime 公開站設計規範（Swiss Technical Dossier v2.2）

> 適用範圍：`Jimmy-Prime.github.io` 全部公開頁面。
> `v2.2`（2026-12-16）統一技術文章、寬圖表與互動工具的版面。

---

## 1. 雙站定位與設計分流

- **`Jimmy-Prime.github.io`（本站）**：以**長時間閱讀、研究查證、硬體圖解與瀏覽器端工具**為主，採用 **Swiss Technical Dossier（瑞士技術檔案）** 視覺系統——礦物灰白紙底為主、冷靜銳利、高閱讀節奏，並提供對等的深色暗房版。
- **`Prime Dashboard`（獨立系統）**：個人日常高密度金融儀表板，走深色精密儀器方向；本站 `assets/prime/prime.css` **不再**與 `dashboard/styles/themes/lightning.css` 1:1 鎖死同步。

---

## 2. 兩層規範：工程紅線 vs Swiss 視覺 DNA

### A. 不可動搖的工程紅線（全站必守）

1. **三態外觀與無閃爍首屏**：支援「淺色｜深色｜自動」（預設跟隨系統，無偏好時落於淺色），鍵名統一 `prime-color-scheme`，跨分頁 `storage` 即時同步；每頁第一個 stylesheet 之前內嵌防閃爍 `<script>`。
2. **色彩對比與飽和度**：所有正文、次要字與重點色文字對 `--ground` 與 `--plate` 對比 `≥ 4.5:1`；圖表與非文字控制項 `≥ 3:1`；領域色飽和度 `< 80%`；狀態不可只靠顏色傳達。
3. **鍵盤與觸控無障礙**：透過 `data-input-modality` 控制僅鍵盤操作顯示雙層焦點環；每頁必備 `.skip-link` → `#mainContent`、唯一可見 `<h1>`；觸控互動目標 `≥ 44px`。
4. **嚴格減少動態**：`prefers-reduced-motion: reduce` 時全站轉場與動畫時長歸零（`0s`）；hover 樣式須包在 `@media (hover: hover) and (pointer: fine)` 內。
5. **零外部字型請求與離線可用**：全站自架字型與相對路徑引用（`./assets/prime/`、`../assets/prime/`），`prime.js` 用 Classic IIFE + `defer`，確保 `https://` 與本機 `file://` 雙擊開啟皆正常。

### B. Swiss Technical Dossier 視覺 DNA

1. **雙模式紙面與展板**：
   - **淺色（預設 · 礦物灰白）**：底色 `--ground: #f2f3f0`、展板 `--plate: #ffffff`、微底 `--tint: #e7e9e4`、細線 `--rule: #cdd1cb`、主結構線 `--rule-heavy: #111312`、墨字 `--ink: #111312`／`--ink-body: #232725`。
   - **深色（暗房石墨）**：底色 `--ground: #111312`、展板 `--plate: #171a18`、微底 `--tint: #202422`、細線 `--rule: #2a2f2c`、主結構線 `--rule-heavy: #dfe4dd`、墨白 `--ink: #f1f3ef`／`--ink-body: #cfd4cd`。
2. **單一古銅黃銅重點色（對齊 Dashboard Prime Vault）**：淺色 `--signal: #8a631f`（反白深底上 `--signal-on-inv: #e5c57f`）；深色 `--signal: #d4b36f`（反白亮底上 `--signal-on-inv: #785517`）。僅用於品牌小方塊、重點數字、連結、active 指標與關鍵標籤，不濫用。警示狀態 `--status-warning` 改採暖陶土橘（淺 `#b54b1b`／深 `#e88958`），與主色和危險紅拉開區隔。
3. **字型體系**：自架 `IBM Plex Sans`（variable 400–700，39 KB）＋ `IBM Plex Mono`（400/500/600，各 ~10 KB），中文落到系統黑體（`PingFang TC`、`Noto Sans TC`、`Microsoft JhengHei`）。禁止外部 Google Fonts、禁止文字漸層（`background-clip: text`）、禁止全站斜體。
4. **銳利建築幾何**：容器與展板採 `2px–4px` 銳利圓角（`--radius-xs: 2px`、`--radius-sm: 4px`）；以 `1px solid var(--rule)` 與 `2px solid var(--rule-heavy)` 取代模糊大陰影與肥厚圓角卡片；禁止卡片左側單邊粗色條（`border-left >= 2.5px`）。
5. **去裝飾誠實排版**：除非順序本身承載必要資訊（如施工步驟、排行榜名次），否則**不在作品目錄或章節前硬加無意義的 `01 / 02 / 03` 編號**，也不在標題上疊加無意義眉標（eyebrow）。
6. **統一頂列與頁尾**：全寬 `50px` 黏性頂列 `.swiss-bar`（左端`26px` 石墨底 JP 字標，J 上方保留香檳黃銅方塊＋站名路徑，右端精簡導覽＋外觀 popover 鈕；全頁最多 1 層 sticky 頂列）；頁尾 `.swiss-footer` 以 `2px solid var(--rule-heavy)` 收尾。

---

## 3. 四種版面原型（共享 DNA，依任務分流結構）

每頁於 `<html>` 宣告 `data-archetype="index|reading|schematic|instrument"`，外層版心統一 `--page-max: 1180px`（桌機左右內距 `32px`、手機 `18px`）：

| 原型 | 對應頁面 | 專屬版面結構 | 正文行高與欄寬 |
| --- | --- | --- | --- |
| **`index`**（檔案總目） | `index.html` | 左側站名與索引摘要、右側 JP 字標 檔案夾圖。下方三欄：日期與分類、標題與摘要、格式與 `OPEN ↗`。`≤800px` 改單欄。 | 摘要 `15 / 1.75`，`max-width: 74ch` |
| **`reading`**（深度閱讀／調查報告） | `musevis/`、`wristscape/`、`agent-gateway/`、`montage-pipeline/`、`multi-agent-architecture/`、`huang-senate-hearing/`、`lutnick-senate-hearing/`、`ai-lab-controversies/`（`anthropic-controversies/` 保留舊網址轉址） | 封面雙欄規格表，長標題可在同一 `h1` 內用 `.swiss-subtitle` 分主副標。左欄章節標題寬 `280px`，右欄正文最寬 `680px`。寬圖表與雙欄逐字稿可占滿版心。 | 正文 `16 / 1.84`、`letter-spacing: 0.01em` |
| **`schematic`**（硬體施工圖） | `musevis-wiring/`（`wiring.html` 保留舊網址轉址） | 封面規格與安全說明、3D 組裝模型、全寬 SVG 施工圖與故障排除表。 | 正文 `16 / 1.84`，表格與標號 `tabular-nums` |
| **`instrument`**（瀏覽器工具） | `melvor-idle-2/`、`local-llm/`、`thsr/`、`twin-cat-town/` | 篩選列、數據表和地圖沿版心對齊。雙貓城保留滿版 3D 場景與黃銅色操作區，頂列、說明視窗及頁尾沿用全站樣式。 | 數據用 `tabular-nums`，操作目標至少 `44px` |

- 首頁每一筆對應一張 `.idx-leaf`（最新在最前，SVG 最後畫）。增減作品時一併核對圖層、`:has()` 對應、筆數與更新日期。
- 頂列路徑後半段用 `.swiss-path`，手機收起。導覽項目多時使用 `.has-chapters`，`≤960px` 切換到 `#chapterMenu`。桌機與手機的連結目標和順序須一致，動態報表只顯示目前可見的章節。
- 五篇技術文章在 `prime.css` 之後載入 `reading.css`。圖表另起一列用 `.swiss-body.swiss-wide`，上方固定章節標題用 `.swiss-rail` 限制在該段正文內。窄螢幕只讓圖表容器橫向捲動，標題和圖說保持在畫面內。容器加上 `data-keyboard-scroll` 與可辨識的名稱，實際溢出時由 `prime.js` 開啟鍵盤操作。

---

## 4. 共用交付架構與自動化驗證

```text
Jimmy-Prime.github.io/
├── brand/
│   ├── DESIGN-GUIDELINES.md
│   └── WRITING-STYLE.md              # 技術文章與首頁摘要的寫作風格規範
├── assets/prime/
│   ├── prime.css                     # Swiss Technical Dossier v2.2
│   ├── reading.css                   # 技術文章的欄位、圖版、比較表和指標
│   ├── prime.js                      # Classic IIFE (defer)：三態外觀、popover、鍵盤焦點
│   ├── fonts/ibm-plex-{sans,mono}-*.woff2
│   ├── favicon.svg                   # JP 字標
│   └── apple-touch-icon.png
└── tools/
    ├── check-brand.py                # push 前必跑，檢查靜態規格與色彩對比
    └── check-usability.py            # 真實 Chromium + axe-core WCAG 2.2 AA、鍵盤、觸控與跨分頁同步
```

- 每次發版或改完頁面後，從網站根目錄完成下列檢查。
  1. `uv run --no-project tools/check-brand.py`（必須 `0 error`）
  2. `uv run tools/check-usability.py`（必須 `0 error`；單頁快測可加 `--pages index,thsr`）
  3. 執行 `impeccable detect`（大改版加跑 `impeccable critique` 或 `web-design-guidelines`），目視檢查桌機（`1280×800`）與手機（`390×844`）的深淺色首屏截圖，並確認相對路徑與離線字型。
