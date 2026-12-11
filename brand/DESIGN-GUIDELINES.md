# Prime 品牌設計規範（Design Guidelines）

> 適用範圍：`Jimmy-Prime.github.io` 全部現有與未來公開頁面（對齊 Prime Dashboard `Lightning` 主題）。
> 基準來源：`~/source/dashboard`（`DESIGN.md`、`styles/themes/lightning.css`、`index.html`、`scripts/{color-scheme,focus,dismiss,icons}.js`）。
> 版本：`v1.0`（2026-12-10，經 Grok 4.7 + DeepSeek V4.1 Flash Council 討論與使用者定案）。

---

## 1. 品牌識別（Brand Identity）

- **視覺標誌**：圓形 `P` 徽章（32×32 內圓於 44×44 點擊區，`--accent` 底、`--accent-ink` 字、Geist 700）。
- **圖示與主畫面標誌**：Night Glass Cat（OLED 深黑夜底 + `#6f94eb` 微光坐姿小貓 + 藍金雙星芒）。
  - 分頁 Favicon：`assets/prime/favicon.svg`（32×32，`rx=8`）
  - iOS 主畫面圖示：`assets/prime/apple-touch-icon.png`（180×180 不透明方圖）
  - 社群分享預覽圖（選配）：`assets/prime/og.png`（1200×630）
  - **紅線**：Night Glass Cat 僅用於 favicon、主畫面圖示與 OG 圖，不作為頁面內容裝飾插畫。
- **命名約定**：
  - 設計系統／視覺品牌名：**Prime**（Lightning 主題）
  - 公開網站與作者名：**Jimmy-Prime**
  - `<title>` 格式：`{頁名} · Jimmy-Prime`（首頁為 `Jimmy-Prime`）
  - 標誌無障礙名稱：`aria-label="Jimmy-Prime 首頁"`

---

## 2. Brand DNA（12 條不可動搖的核心規範）

以下規範在全站每一頁都必須 100% 一致，由自動化檢查腳本驗證：

1. **純黑白地基與無色偏中性灰**：深色底純黑 `#000`（OLED 友善）、面板 `#181818`→`#313131`；淺色底純白 `#fff`、面板 `#f5f5f5`→`#d4d4d4`。嚴禁暖紙色（`#f6f4ee`、`#faf8f2`）或冷藍灰（`#0f172a`）。
2. **單一品牌重點色**：深色 `#6f94eb`、淺色 `#2756d6`。所有主操作按鈕、正文連結、焦點框、啟用狀態都使用這個重點色；禁止各頁自訂第二個主色。
3. **色彩紀律**：全站任何顏色（含圖表與領域色）HSL 飽和度必須 `< 80%`；文字對 `--bg` 與 `--surface` 對比 `≥ 4.5:1`；圖表線條與非文字控制項 `≥ 3:1`。顏色不可單獨傳遞狀態（必配文字或符號）。
4. **字型收斂與零斜體**：全站唯一 Web Font 為自架 `Geist` Latin variable font（`geist-latin.woff2`，18 KB，字重 400–700）；中文落到系統黑體（`PingFang TC`、`Noto Sans TC`、`Microsoft JhengHei`）；程式碼走系統等寬字型。全面淘汰 Google Fonts（`Noto Serif TC`、`Archivo`、`Barlow Condensed`、`Noto Sans TC`）。字重只用 `400`–`700`；全站禁止斜體（`em, i, cite, var { font-style: normal; }`）。
5. **固定尺度**：
   - 字級走 Tailwind 階梯（`12 / 14 / 16 / 18 / 20 / 24 / 30 / 48 / 60 px`）。
   - 間距只用 `0, 2, 4, 8, 12, 16, 24, 32, 40, 48, 64, 80, 96 px`。
   - 圓角只用 `4, 6, 8, 12, 16, 24, 9999 px`；嵌套元素間距 `< 32 px` 時，`內圓角 = 外圓角 − 間距`。
6. **扁平無框面板**：內容面板只靠底色（`--surface`）與 `16px` 圓角界定邊界——**無外框（`border: 0`）、無陰影（`box-shadow: none`）、無單邊色條（禁止 `border-left` 引用條或卡片色邊）**。橫向細線僅用於表格列與區塊內分隔。
7. **零背景漸層**：背景與面板一律純色。全站唯一允許的漸層是 Hero 文字漸層（深色 `#fff → #9b9b9b`、淺色 `#000 → #666`），且僅限首頁站名與工具頁單一核心指標大數字。
8. **玻璃材質僅限浮層**：玻璃配方統一為 `80%` 底色 + `backdrop-filter: blur(64px) saturate(1.4)` + `1px` `--glass-edge` 內緣 + `--menu-shadow`（sheet 背板模糊 `24px`）。僅用於浮動導覽島、popover 與 sheet，不得用於內容卡片。
9. **單一圖示語言**：一律使用 Phosphor（regular 線條，MIT），以內嵌 SVG 或 CSS mask 呈現，不發起額外網路請求，不使用裝飾插畫。
10. **克制動態**：單一減速曲線 `cubic-bezier(0.22, 1, 0.36, 1)`；微互動（hover／顏色／按壓／離場）`300ms`、位移進場 `500ms`；按壓縮放 `scale(0.98)`；hover 必須包在 `@media (hover: hover) and (pointer: fine)` 內避免觸控殘留；`prefers-reduced-motion: reduce` 時所有轉場與動畫時長直接歸零（`0s`）。
11. **三態外觀與無閃爍首屏**：支援「淺色｜深色｜自動」，鍵名統一 `prime-color-scheme`（含一次性自動遷移舊鍵 `theme`），支援跨分頁 `storage` 同步與系統即時跟隨。每個 HTML 在第一支樣式表之前必內嵌 10 行同步 `<script>` 設定 `data-color-scheme` 與 `data-color-scheme-choice`，確保首屏零閃色（FOUC）。
12. **鍵盤與觸控無障礙**：透過 `data-input-modality` 控制只在鍵盤操作時顯示貼合圓角的雙層焦點環（原生表單欄位用同色 `2px` outline）；每頁必備「跳至主要內容」skip link、單一可見 `<h1>`；觸控與窄螢幕互動目標高度 `≥ 44px`。

---

## 3. 四種版面原型（Content Archetypes）

每一個公開頁面都必須在 `<html>` 宣告 `data-archetype="index|reading|instrument|schematic"`，不得自創第五套風格：

| 原型 | 對應現有頁面 | 版心寬度 | 正文字級／行高 | 頂部外殼 | 允許的專屬擴充 |
| --- | --- | --- | --- | --- | --- |
| **`index`**（站點門面） | `index.html` | 全站統一 **`1280px`**（桌機／iPad 左右內距 `24px`，手機 `≤ 700px` 滿版 + `16px`，含 `safe-area-inset`） | `14 / 20`（摘要 `14 / 22`） | 浮動玻璃島（`P` + 外觀） | 站名 Hero 文字漸層、單欄作品索引（左欄分類與日期、右欄標題與摘要、列間細線；窄螢幕改直排） |
| **`reading`**（長文與調查報告） | `multi-agent-architecture/`、`huang-senate-hearing/`（dossier 擴充） | 全站統一 **`1280px`**（頁內段落、卡片、配圖、表格、頁尾皆滿版對齊同一容器寬度，不再混用 `640px` 窄欄） | 正文 **`16 / 28`**；UI／表頭 `14 / 20`；註記 `12 / 16` | 浮動玻璃島（純文章極簡；dossier 內嵌章節連結／窄螢幕收成「章節」popover） | 引用面板、程式碼區塊、配圖（`16px` 圓角無框）；dossier 另允許圖表、表格、雙欄逐字稿、政黨領域 chip、`<mark>` 重點底色 |
| **`instrument`**（互動工具／駕駛艙） | `local-llm/`、`melvor-idle-2/` | 全站統一 **`1280px`**（含全文檢視與所有說明段皆對齊同一寬度） | 全頁 **`14 / 20`**（`tabular-nums`）；說明長段落可用 `16 / 26` | 浮動玻璃島（多機隊／多視圖者直接把精簡分頁鈕放進島內，同 Dashboard 5 分頁結構；若原有固定頂列不得疊加第二層） | 分頁 pill、篩選 chip、KPI 方塊、核心標題／數字 Hero 漸層、浮動玻璃背板 slide-over sheet、本機 `localStorage` 進度保存 |
| **`schematic`**（硬體與步驟圖解） | `musevis-wiring/`（含 `wiring.html`） | 全站統一 **`1280px`**（精簡版與完整施工圖、文字說明與圖表皆滿版對齊） | 正文 **`16 / 28`**；圖說／接腳標籤 `14 / 20` 或 `12 / 16` | 浮動玻璃島（`P` + 精簡頁名／切換連結 + 外觀） | 可橫向捲動 SVG 面板（`--surface` 底 + `16px` 圓角）、具名接線色 `--wire-*`、步驟編號清單；移除頁首裝飾性彩虹漸層條 |

> **全站統一版心原則**：所有頁面共用 `--page-max: 1280px`（與 Prime Dashboard `.app-shell` 對齊），在 iPad 與 iPhone 上皆以滿版呈現並統一套用 `--gutter-left` / `--gutter-right`（桌機／平板 `24px`、手機 `16px`，自動兼顧 `env(safe-area-inset-*)`）。頁內段落、卡片、配圖與頁尾一律對齊同一個容器邊界，避免跨頁跳動或頁內寬度不一。

---

## 4. 品牌導覽外殼（Shell & Chrome）

**硬紅線**：全站任何頁面**最多只能有一層 `position: sticky` 頂列**，總高度 `≤ 64px`（`Embed` 工具列含次級 tablist 除外，但不得再疊第二層玻璃島）。

### Shell A：浮動玻璃島（全站統一預設 — 含 `index`、`reading`、`schematic`、`melvor-idle-2`、`local-llm`）
- 視覺完全沿用 Dashboard `.app-sidebar`：置中膠囊（`border-radius: 9999px`）、`padding: 4px`、高度 `52px`、距頂 `24px`（手機 `16px`）、`--glass` + `blur(64px) saturate(1.4)` + `1px` `--glass-edge` + `--menu-shadow`。
- **左端**：`P` 標誌連回首頁（`/` 或 `../`），公開站**永不隱藏 `P`**。
- **中段（依原型選配）**：
  - `index`：顯示簡短站名 `Jimmy-Prime`。
  - `reading`（純長文）／`schematic`／`melvor-idle-2`：簡短頁名、「全部作品」或版本切換連結。
  - `reading`（dossier 如 `huang-senate-hearing`）：桌機放精簡章節 pill（可島內橫向捲動）；`< 720px` 收成一顆「章節」popover 鈕（與「外觀」同套玻璃樣式），**取代原本的 52px 全寬白底 nav**。
  - `instrument`（多視圖駕駛艙如 `local-llm`）：比照 Dashboard 5 分頁架構，將精簡分頁按鈕（如 `總覽 / M5 Ultra / 2× M5 / M1 Pro / 3060 Ti`）與搜尋圖示鈕直接整合進浮動玻璃島；原本的「全文檢視」改為頁內低干擾 pill。
- **右端**：Phosphor 半圓對比圖示「外觀」按鈕，開啟原生 `popover="manual"` 選單（`淺色｜深色｜自動`），關閉時套用 `300ms` 淡出離場。

### Shell B：嵌入工具列（選配保留 — 僅供未來無法收斂成單列浮動島的雙層大型工具頁）
- 不渲染獨立浮動島，避免雙層 sticky。
- 將同款 32×32 `P` 標誌置於現有 topbar 最左端（連回首頁），將既有的單顆「深淺色」按鈕直接替換成標準「外觀」按鈕＋玻璃 popover。
- 工具列本體使用純色 `--bg` + 底部 `1px solid var(--border)`，玻璃材質僅保留給彈出的「外觀」popover、搜尋 modal 與 sheet。
- 機隊 `role="tablist"` 改為 Dashboard 風格 pill 軌道（底 `--surface-2`、啟用 `--surface-4` 或 `--accent`）。

### 全站統一頁尾（Footer）
- 與內容區同寬，上方留白 `64px`（手機 `48px`），頂部一條 `1px solid var(--border)` 細線，內距 `24px 0`。
- `12px / 16px`、`--text-soft`，三元素橫排（窄螢幕自動換行）：
  - 左：`P` 迷你標誌或 `Jimmy-Prime`
  - 中：`更新於 YYYY-MM-DD`（有明確日期的頁面）
  - 右：`回到全部作品`（連回首頁）

---

## 5. 完整設計 Token 表（已驗證 WCAG 對比與飽和度）

核心 Token 名稱**與 Prime Dashboard `lightning.css` 保持 1:1 一致**（方便跨專案維護與自動比對）；公開站禁止各頁 CSS 覆寫核心 Token。

### 5.1 中性灰與品牌重點色（Core）

| Token | 深色（預設） | 淺色（`[data-color-scheme='light']`） | 用途與驗證 |
| --- | --- | --- | --- |
| `--bg` | `#000000` | `#ffffff` | 頁面主底色（OLED 純黑／純白） |
| `--surface` | `#181818` | `#f5f5f5` | 第一層面板（卡片、引用、圖表容器） |
| `--surface-2` | `#1f1f1f` | `#ededed` | 面板內次級區塊、hover 底、`pre`/inline code |
| `--surface-3` | `#272727` | `#e5e5e5` | 選中 pill、一般按鈕底 |
| `--surface-4` | `#313131` | `#d4d4d4` | 按鈕 hover、啟用 tab 內層 |
| `--sheet-surface` | `#181818` | `#ffffff` | 浮動 sheet 面板底 |
| `--text` | `#ededed` | `#171717` | 主正文（對 bg 17.9:1 / surface ≥15.1:1） |
| `--text-bright` | `#ffffff` | `#000000` | 標題、強調數值、啟用項文字 |
| `--text-muted` | `#a1a1a1` | `#525252` | 次要說明、表頭、圖說（對 surface ≥6.8:1） |
| `--text-soft` | `#8f8f8f` | `#666666` | 輔助註記、頁尾、時間戳（對 surface ≥5.2:1） |
| `--border` | `#272727` | `#e5e5e5` | 表格列細線、頁尾上線 |
| `--border-strong` | `#313131` | `#d4d4d4` | 表頭／表尾線、輸入框與 tooltip 外框 |
| `--hairline` | `rgba(255,255,255,.06)` | `rgba(0,0,0,.06)` | 玻璃島頂部高光、極細 hover 底 |
| `--accent` | `#6f94eb` | `#2756d6` | 唯一品牌重點色（S≤75.6%，對 surface ≥5.68:1） |
| `--accent-ink` | `#000000` | `#ffffff` | `--accent` 實心按鈕文字色 |
| `--accent-soft` | `rgba(111,148,235,.14)` | `rgba(39,86,214,.10)` | 重點 badge、`mark` 高亮底、選中列底 |
| `--accent-line` | `rgba(111,148,235,.50)` | `rgba(39,86,214,.45)` | 嵌套縮排引導線 |
| `--glass` | `rgba(0,0,0,.80)` | `rgba(255,255,255,.80)` | 玻璃島與 popover 底 |
| `--glass-edge` | `rgba(255,255,255,.08)` | `rgba(0,0,0,.08)` | 玻璃浮層 1px 內緣亮邊 |
| `--backdrop` | `rgba(0,0,0,.80)` | `rgba(255,255,255,.80)` | Dialog / Sheet 背板遮罩 |
| `--hero-from` / `--hero-to` | `#ffffff` / `#9b9b9b` | `#000000` / `#666666` | 僅限 Hero 文字漸層 |
| `--menu-shadow` | `0 16px 48px rgba(0,0,0,.64)` | `0 16px 48px rgba(23,23,23,.12)` | 僅限浮層（島／popover／sheet） |

### 5.2 通用狀態色（取代金融漲跌語意）

公開站**不定義 `--gain` / `--loss`**，避免台灣股市「紅漲綠跌」與通用「綠成功／紅錯誤」打架；直接沿用 Dashboard 已校準過的色值改以語意命名，資訊態沿用 `--accent`：

| Token | 深色 | 淺色 | 飽和度 | 最低對比（對 surface） | 用途 |
| --- | --- | --- | --- | --- | --- |
| `--status-success` | `#2ee0a0` | `#0f704f` | 74.2% / 76.4% | 10.39 / 5.58 | 完成、驗證通過、正向結論 |
| `--status-warning` | `#e8bc54` | `#885812` | 76.3% / 76.6% | 9.94 / 5.58 | 提醒、部分達成、注意事項 |
| `--status-danger` | `#ea6c63` | `#cc2f27` | 76.3% / 67.9% | 5.77 / 4.81 | 錯誤、風險警告、失敗 |
| `--status-*-soft` | 對應色 `12–14%` 透明 | 對應色 `10–12%` 透明 | — | — | 狀態提示條與狀態 chip 填底 |

### 5.3 資料視覺化系列色（CVD 色覺無障礙已驗證）

直接沿用 Dashboard 6 組資產系列色，改名 `--cat-1..6`。**僅用於圖表線條、長條、色塊（≥ 3:1）**，不可當正文文字色；圖例文字一律維持 `--text`：

| Token | 深色 | 淺色 | 飽和度（深／淺） | 最低對比（對 surface） |
| --- | --- | --- | --- | --- |
| `--cat-1`（藍） | `#5697da` | `#3a4fcf` | 64.1% / 60.8% | 5.78 / 6.02 |
| `--cat-2`（紫） | `#7545d7` | `#ac76d8` | 64.6% / 55.7% | 3.03 / 3.04 |
| `--cat-3`（青） | `#2ba2c2` | `#1e9aba` | 63.7% / 72.2% | 5.96 / 3.02 |
| `--cat-4`（洋紅） | `#bc1c83` | `#9b187d` | 74.1% / 73.2% | 3.07 / 6.83 |
| `--cat-5`（金） | `#a8931a` | `#956e13` | 73.2% / 77.4% | 5.79 / 4.26 |
| `--cat-6`（橘） | `#b15f1c` | `#dc701c` | 72.7% / 77.4% | 3.82 / 3.02 |

### 5.4 領域白名單色（Domain Overrides，需寫於頁面 CSS 頂部註解塊）

| 頁面 | Token | 深色 | 淺色 | 說明 |
| --- | --- | --- | --- | --- |
| `huang-senate-hearing` | `--party-r` / `--party-d` | `#e07b72` / `#5697da` | `#b83a32` / `#3a4fcf` | 僅用於參議員 R/D chip（必附「R／D」文字），與 `--accent` 區隔，S≤64%、對比≥5.2:1 |
| `musevis-wiring` | `--wire-power` / `--wire-data` / `--wire-gnd` | `#ea6c63` / `#3fbf86` / `#a1a1a1` | `#cc2f27` / `#0f704f` / `#525252` | 實體配線色（紅 5V／綠 DATA／灰 GND），取代原本 100% 飽和度的 `#ff7a6b`；SVG 內 14 欄 LED 頻譜色帶限制 `S ≤ 72%` |

### 5.5 字型與排版階層

- `--font-body`: `'Geist', 'PingFang TC', 'Noto Sans TC', 'Microsoft JhengHei', system-ui, sans-serif`
- `--font-mono`: `ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, monospace`

| 角色 | 字級 / 行高 | 字重 | 字距 | 適用範圍 |
| --- | --- | --- | --- | --- |
| Hero 數值 | `60 / 60`（手機 `48 / 48`） | 600 | `-0.035em` | 僅 `instrument` 單一主數字 |
| 頁面標題 `h1` | `30 / 36`（手機 `24 / 32`） | 600 | `-0.02em` | 全站每頁唯一 `<h1>`（`text-wrap: balance`） |
| 長文章節 `h2` | `20 / 28` 或 `24 / 32` | 600 | `-0.015em` | `reading` / `schematic` 主章節 |
| 面板標題 `h2` / `h3` | `18 / 28` | 600 | `-0.01em` | `instrument` / `index` 面板與子節標題 |
| 導言（lead / dek） | `18 / 28` | 400 | `0` | 文章開頭摘要（`--text-muted`） |
| 長文正文（prose） | **`16 / 28`** | 400 | `0` | `reading` / `schematic` 段落與清單（`text-wrap: pretty`，不用 `tabular-nums`） |
| 主要按鈕／表單 | `16 / 24` | 600 / 400 | `0` | `.btn-primary`、`input`（避免 iOS 自動縮放） |
| 介面基準（UI） | `14 / 20` | 400–600 | `0` | 導覽、按鈕、表格、`instrument` 全文、程式碼區塊 |
| 註記／表頭／圖說 | `12 / 16` | 400–500 | `0.01em` | meta、日期、表頭、badge、頁尾 |

> **`tabular-nums` 範圍**：套用在 `instrument` 原型全頁，以及全站所有 `table, time, code, pre, .num, .kpi, .stat`；長文段落保留比例數字（`proportional-nums`），避免中文夾雜年份／數字時顯得鬆散。

---

## 6. 元件與例外邊界清單

| 元件 | 規範作法 | 明確禁止 |
| --- | --- | --- |
| **面板 / 卡片** | `background: var(--surface); border-radius: 16px; padding: 24px;`（手機 `16px`） | 外框線、drop-shadow、單邊色條 |
| **引用（`blockquote`）** | 視為扁平面板：`--surface` 底、`16px` 圓角、`16px 24px` 內距、正體字 | 左側 3–4px 粗邊線、斜體、裝飾大引號 |
| **程式碼（`code` / `pre`）** | 行內 `code`：`--surface-2` 底、`4px` 圓角、`2px 6px` 內距；`pre`：`--surface`（面板內用 `--surface-2`）、`12px` 圓角、`16px` 內距、`14/20`、無框、溢出加 `data-keyboard-scroll` | 引入多色語法高亮主題（破壞單一重點色） |
| **重點標記（`<mark>`）** | `background: var(--accent-soft); color: inherit; border-radius: 4px; padding: 0 4px;` | 高飽和黃色螢光筆（`#ffe27a`） |
| **正文連結 vs 導覽連結** | 正文連結：`color: var(--accent); text-decoration: underline; text-underline-offset: 4px;`；導覽／列表連結：繼承文字色、無底線、hover 變底色 | 未經區分的瀏覽器預設藍／紫連結 |
| **表格** | 橫向細線 `--border`、表頭下／表尾上 `--border-strong`、數字右對齊 `tabular-nums`、超寬表外層原生橫向捲動 | 格線方框（四邊 border）、斑馬條紋 |
| **圖片與 `figure`** | `border-radius: 16px`、無邊框、明確宣告 `width`/`height`（防 CLS）、`loading="lazy"`、圖說 `12/16` `--text-muted` | 1px 實線外框、固定白色底框（深色模式刺眼） |
| **狀態提示條（Callout）** | `color-mix(in srgb, var(--status-*) 12%, var(--surface))` 底 + `12px–16px` 圓角；高優先度警示可加 `inset 0 0 0 1px color-mix(in srgb, var(--status-*) 36%, transparent)` | 單邊粗色條 |
| **圖表與 Tooltip** | 平面呈現、使用 `--cat-1..6`、2px 線鑰圖例；Tooltip 例外允許 `1px solid var(--border-strong)` + `--surface-2` + `12px` 圓角 | 甜甜圈圖、光暈、文字陰影、hover 動畫 |
| **硬體 SVG 圖解** | 放入 `--surface` + `16px` 圓角面板內，可橫向捲動；圖內接線使用 `--wire-*`，LED 頻譜色帶飽和度壓在 `≤ 72%` | 頁面頂部 `body::before` 彩虹裝飾條 |

---

## 7. 動態與無障礙分級

- **必備（全站 6 頁一致）**：
  - `<head>` 同步三態外觀解析腳本（無 FOUC + 舊 `theme` key 自動遷移）
  - `prefers-reduced-motion: reduce` 全域歸零（`transition-duration: 0s !important; animation: none !important;`）
  - `data-input-modality` 鍵盤焦點管理 + skip link + 44px 觸控目標
  - 細指標 hover 隔離 + 按壓 `scale(0.98)`
  - popover（外觀／章節）`dismiss.js` 300ms 離場與 light-dismiss
- **依原型啟用（僅 `instrument` 與有 `<dialog>` 者）**：
  - 原生 `<dialog>` sheet（桌機右側滑入、手機底部升起）、dialog Tab 焦點迴圈（`trapDialogTab`）、`data-keyboard-scroll` 方向鍵捲動。
- **公開站不預設啟用**：
  - `reveal.js` 捲動淡入（長文、逐字稿與搜尋跳轉不應等待淡入；僅允許首頁 `index` 視需求選用，且無 JS 時內容須完整可見）。

---

## 8. 跨專案共用交付架構（Delivery Architecture）

將共用品牌層集中放於 `Jimmy-Prime.github.io/assets/prime/` 作為**單一真相來源（Single Source of Truth）**，不另建 npm 套件或過度工程化：

```text
Jimmy-Prime.github.io/
├── brand/
│   └── DESIGN-GUIDELINES.md      # 本規範文件
├── assets/prime/
│   ├── prime.css                 # Core tokens + base + island + prose + tables + motion
│   ├── prime.js                  # Classic IIFE (defer)：外觀同步 + 焦點模式 + popover 離場
│   ├── fonts/
│   │   ├── geist-latin.woff2     # 18 KB，複製自 dashboard/fonts/
│   │   └── LICENSE.txt
│   ├── favicon.svg               # Night Glass Cat SVG（單一檔案，各頁不再重複 inline）
│   └── apple-touch-icon.png      # 180×180，複製自 dashboard/
├── tools/
│   └── check-brand.py            # 自動化品牌合規檢查器（push 前執行，exit 1 擋違規）
├── index.html                    # ./assets/prime/...
├── multi-agent-architecture/     # ../assets/prime/...
├── huang-senate-hearing/         # ../assets/prime/...（build.py 輸出連結）
├── local-llm/                    # ../assets/prime/...
├── melvor-idle-2/                # ../assets/prime/...（build.mjs 輸出連結；可選 --inline-brand）
└── musevis-wiring/               # ../assets/prime/...
```

**關鍵技術決定**：
1. **相對路徑引用（`./assets/prime/` 與 `../assets/prime/`）**：在 `Jimmy-Prime.github.io` 線上與本機 `file://` 或任意子目錄靜態伺服器都能正常運作（避免根絕對路徑 `/assets/...` 在 `file://` 404）。
2. **`prime.js` 輸出為 Classic IIFE + `defer`**：不使用 `type="module"`，確保本機 `file://` 直接雙擊開啟 HTML 時不被 CORS 阻擋。
3. **建置產物不預設內嵌 `prime.css`**：`huang-senate-hearing/work/build.py` 與 `melvor-idle-2/scripts/build.mjs` 改為連結 `../assets/prime/prime.css?v=YYYYMMDD` 與 `prime.js?v=YYYYMMDD`。日後調整任何品牌 token，改一處立即全站生效、不需重跑 4 條建置管線。（`melvor-idle-2` 可保留選配 `--inline-brand` 旗標供離線分享單檔，預設關閉。）
4. **首屏防閃爍腳本是唯一允許各頁內嵌的共用片段**（約 10 行，放於第一支 `<link rel="stylesheet">` 之前）：

```html
<script>
(function(){var r=document.documentElement,c;try{c=localStorage.getItem('prime-color-scheme');if(!c){var o=localStorage.getItem('theme');if(o==='light'||o==='dark'){c=o;localStorage.setItem('prime-color-scheme',c);localStorage.removeItem('theme');}}}catch(e){}if(c!=='light'&&c!=='dark')c='auto';r.dataset.colorSchemeChoice=c;r.dataset.colorScheme=c!=='auto'?c:matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light';})();
</script>
```

---

## 9. 驗收清單（實作階段與未來新頁面的完成定義）

### 自動化檢查（`tools/check-brand.py`）
- [ ] 每頁宣告 `data-archetype="index|reading|instrument|schematic"`
- [ ] 每頁恰好只有 1 個可見 `<h1>`（修復 `local-llm` 目前 5 個 `<h1>` 的問題）
- [ ] 無 `fonts.googleapis.com`、`fonts.gstatic.com` 及淘汰字族（`Noto Serif`、`Archivo`、`Barlow`、`Songti`）
- [ ] 無 `font-style: italic` 與 `font-weight: 900`
- [ ] 防閃爍 `<script>` 位於第一個 stylesheet 之前；全站統一使用 `prime-color-scheme`
- [ ] 正確引用 `assets/prime/prime.css`、`prime.js`、`favicon.svg`、`apple-touch-icon.png` 與 `geist-latin.woff2` preload
- [ ] 頁面 CSS 不得重定義核心品牌 Token（`--bg`、`--surface*`、`--text*`、`--accent*`、`--border*`）
- [ ] 頁面自訂領域色（hex / hsl）飽和度皆 `< 80%`，對 `--bg` 與 `--surface` 對比符合 `≥ 4.5:1`（圖形 `≥ 3:1`）
- [ ] 無背景 `linear-gradient`（僅允許 Hero `background-clip: text`）
- [ ] 無非浮層 `box-shadow` 與單邊 `border-left` 卡片／引用樣式
- [ ] 每頁 `position: sticky` 頂列最多 1 層；含 `prefers-reduced-motion: reduce` 規則與 skip link
- [ ] 所有 `<img>` 具備 `alt`、`width`/`height`（或 `aspect-ratio`）
- [ ] `assets/prime/prime.css` 的核心色值與 `~/source/dashboard/styles/themes/lightning.css` 100% 同步

### 人工驗收（每種原型至少抽測 1 頁）
- [ ] 淺色／深色／自動三態切換、跨分頁即時同步、重整零閃爍
- [ ] 桌面 `1280px` 與手機 `390px` 雙視口檢視（無橫向爆版、觸控目標 `≥ 44px`）
- [ ] 純鍵盤 `Tab` / `Shift+Tab` / `Escape` 走完導覽、popover 與 dialog（焦點環只在鍵盤時出現）
- [ ] 系統開啟「減少動態」時全站無動畫與轉場
- [ ] 本機 `python3 -m http.server` 與直接 `file://` 開啟檢視皆正常

---

## 10. 建議遷移順序（第二階段參考）

1. **共用品牌層**：建立 `assets/prime/{prime.css,prime.js,fonts/,favicon.svg,apple-touch-icon.png}` + `tools/check-brand.py`
2. **`index.html`**（`index` 原型，建立個人品牌門面）
3. **`multi-agent-architecture/`**（`reading` 原型樣板，補齊圖片尺寸與扁平引用）
4. **`musevis-wiring/`**（`schematic` 原型 + 接線色校準）
5. **`huang-senate-hearing/`**（`reading` dossier 擴充，改 `build.py`、移除襯線與黃螢光筆、整合島內章節）
6. **`local-llm/`**（`instrument` 浮動玻璃島 5 分頁、無邊框卡片與浮動玻璃 sheet、修 5 個 `<h1>`、換標準外觀 popover）
7. **`melvor-idle-2/`**（`instrument` Rail 模式，改 `build.mjs`、移除藍底滿版 hero、統一 pill 與表格）
