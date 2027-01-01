# 爭議事件檔案查核筆記

[事件頁](index.html) 內的 `EVENTS` 和 `ALL_SOURCES` 是發佈資料。每次補查先按年份和議題找缺口，再看原始紀錄。單看公司間的件數差距，分不出事件多寡、資料公開程度或查找範圍的差異。

## 從紀錄找漏項

在網站根目錄執行。前兩行只讀本機檔案。帶 `--*-history` 的指令才會讀公開事故頁，工具不會寫入清單。OpenAI 和 Google 的頁面由瀏覽器載入，需要 Playwright 和 Chromium 或 Chrome。

```sh
uv run --no-project tools/check-dossier.py
uv run --no-project tools/check-dossier.py --domain nytimes.com
uv run --no-project tools/check-dossier.py --claude-history 2023 2024 2025 2026 --match 'refund|charg|usage|quality|privacy|delet|unauthorized|missing|damaged'
uv run --no-project --with playwright tools/check-dossier.py --openai-history 2021 2022 2023 2024 2025 2026 --match 'billing|overcharg|refund|delet|history|usage limit|memory|incorrect|sandbox|batch'
uv run --no-project --with playwright tools/check-dossier.py --gemini-history 2024 2025 2026 --match 'billing|charge|refund|cache|history|lost|batch|NotebookLM'
```

- 先看各年度收錄量、單一網址事件和網域分布。`--domain` 可改成 `anthropic.com` 或其他網域，只計事件卡直接連到的網址，包含網頁存檔內的原網址。報導轉述其他媒體而未附該媒體連結時，須另外追溯。
- 省略 `--match` 可以看所選年度尚未直接引用的事故網址。AI Studio 沒有獨立網址，工具保留各日標題供人工比對。關鍵字會比對各頁能取得的標題及更新摘要，沒有涵蓋完整事故時間軸。
- 同一事件可能有多個網址。未引用的網址也可能只是同案更新、例行維護或短暫延遲。遇到跨月或跨年通報，連相鄰月份一起看。直接檢查各篇報導是否轉述同一份材料。記下首次影響日期、結案日、方案和受影響的元件。

| 查什麼 | 起點 | 怎麼複查 |
| --- | --- | --- |
| 用量、隱私、品質與服務事故 | [Claude Status 歷史](https://status.claude.com/history)、[Claude Code issues](https://github.com/anthropics/claude-code/issues)、[事故資料庫](https://incidentdatabase.ai/) | 核對版本、實際症狀、時間、修正或補償。重大資料風險、計費錯誤及可界定時段或影響的品質問題優先。短暫 5xx、維護和純延遲通常略過。回報額度算錯時，另查帳單有沒有扣款。 |
| 法院與監管 | [SEC 申報](https://www.sec.gov/edgar/browse/?CIK=2130357)、[CourtListener](https://www.courtlistener.com/)、[FTC](https://www.ftc.gov/)、[英國 CMA](https://www.gov.uk/cma-cases) | 從法律程序和財報附註找案名、管轄地與案號。回查當地起訴狀、裁定、修正或上訴。分開寫原告主張、公司抗辯與法院決定。 |
| 模型與產品安全 | [政策與風險報告](https://www.anthropic.com/responsible-scaling-policy)、[GitHub Advisory Database](https://github.com/advisories)、[METR](https://metr.org/) | 找系統卡、論文附錄、套件公告和修補版本。寫明測試環境與分母，區別模型、應用程式、開源工具和線上服務。 |
| 訂閱與政策改動 | [公司公告](https://www.anthropic.com/news)、[隱私中心](https://privacy.claude.com/)、[網頁存檔](https://web.archive.org/) | 比對改版前後文字、生效日期、適用方案、例外與使用者回報。把公告後的修正也記進同一張卡。 |

若要測試媒體是否漏報，先用上述管道固定事件樣本。再對每家媒體使用同一查詢時窗、別名與事件關鍵字，分別記錄能否找到報導、標題與內文有沒有說明影響、公司回應及後續更正。搜尋找不到、付費牆擋住和內文未提是三種不同結果。跨公司比較也要對齊時段、來源和收錄條件。

以 O18 示範。清單裡的[路透社報導](https://www.investing.com/news/stock-market-news/openais-internal-ai-details-stolen-in-2023-breach-nyt-reports-3508551)和 [VISO Trust 文章](https://visotrust.com/resources/openais-2023-data-breach-incident-goes-unreported/)都把員工論壇遭入侵的消息追溯到《紐約時報》。只篩 `nytimes.com` 會漏掉 O18。兩個網址在這件事上只提供一份採訪，沒有第二份獨立查證。查其他媒體也沿用同一套標準。

### 下次交給 agent 的查核指令

> 補查〔公司〕在〔起訖日期〕的〔議題〕。先按月翻查上表適用的原始紀錄，讀到結案更新或最新裁定，再用產品別名、案號、版本號和當事人姓名查其他來源。回報各來源實際涵蓋的日期、讀不到的頁面與仍待查的月份。
>
> 將候選逐筆對照既有事件。每筆列出日期、事件編號或案號、原文連結、可確認的影響、反證或後續修正，並標出新增、併入舊案、排除或待查的理由。多篇報導若都轉述同一份材料，算同一份證據。

例如 [2026 年 12 月 27 日的事故](https://status.claude.com/incidents/vvbkfxvwkx5m) 標題只提到工作階段無回應，結案更新才說雲端檔案可能遺失或損壞。A98 記下公司警告的時段，檔案損失數量仍未知。

## 收錄與驗收

1. 以案號、事故 ID、受影響元件與日期比對舊卡。同一訴訟後續裁定或同次修補的相關漏洞合併記錄。獨立案件、不同版本的另一次事故可另列。新增編號接在該公司最大編號之後，保留 `MERGED_CODES` 的舊編號。按事件或首次公開時間排序，只有月份就保留月份。
2. 每張卡留下可回查的網址、來源標題與足以定位的章節或日期。找反證、修正和當事人回應。只有當事人回報時只記其經歷，不推估受影響比例。無法追溯的轉述先擱置。
3. 更新兩個內嵌陣列、頁首、公司及證據篩選、`data-src-scope`、來源摘要與[首頁](../index.html)。檢查連結、手機版和合併編號。離線檢查能攔下計數或來源對應錯誤，內容仍須人工判讀。

```sh
uv run --no-project tools/check-dossier.py
uv run --no-project tools/check-brand.py
uv run tools/check-usability.py
```

## 2027-01-01 複查 Anthropic 與 PR #3

[PR #3](https://github.com/Jimmy-Prime/Jimmy-Prime.github.io/pull/3) 的 [候選資料](https://github.com/Jimmy-Prime/Jimmy-Prime.github.io/blob/5f7b642e32ac9940821c9b41a8fdd0060d704e81/ai-lab-controversies/anthropic-2023-2025-backfill.json) 共 35 筆。33 筆修訂後獨立收錄，2 筆補進舊卡。原編號可用搜尋列與 `#event-A…` 連結查找。

[匯入腳本](https://github.com/Jimmy-Prime/Jimmy-Prime.github.io/blob/5f7b642e32ac9940821c9b41a8fdd0060d704e81/tools/apply-anthropic-backfill.py#L160-L164) 只比對 `data-scope`，頁面使用 `data-src-scope`。在原始版本試跑，來源總數與 Anthropic 的按鈕仍顯示 393 和 121，實際為 481 和 209，首頁總更新日也沒變。候選檔有 13 筆 2024 年事件，加上原有 1 筆，試跑結果為 14 筆。這次將核對後的內容直接整理進頁面，沒有沿用匯入腳本。

| 候選 | 複查結果 |
| --- | --- |
| A35、A36、A47、A62 | [OR-Bench 表 7](https://arxiv.org/pdf/2405.20947#page=20) 的 Claude 2.1 整體值為 52.9%。停權、回覆變短與長對話提醒的影響只記可追溯的回報。 |
| A38、A40 | Linux Mint 的停站另列。舊爬蟲名稱與封鎖規則併入 A03，保留網站管理者說法和 Anthropic 回應。 |
| A39、A41、A42、A46、A49 | 區分信託條文、遊說要求與最後決定。兩案 CMA 結案理由不同，FTC 產業調查未判定違法。 |
| A43、A68、A69 | [SaferAI 降評](https://www.safer-ai.org/research/anthropics-responsible-scaling-policy-update-makes-a-step-backwards) 發生在 2024 年。另查 2026 年的政策改版及研究員辭職信。 |
| A45、A52、A58 | 分開記錄部署合作、政府專用模型和採購協議。2 億美元為協議上限。 |
| A37、A44、A48、A50、A51、A63、A66 | 區別公司測試與第三方實驗。模擬情境、已授予的權限及可能的影響寫入卡片。 |
| A53、A59、A60 | 核對當事人聲明、適用方案與例外。Windsurf、訂戶上限及 OpenAI 的 API 存取為三件事。 |
| A54、A67 | Bartz 的合理使用裁定與和解併入 A09。Concord II 案號不同，另列 A67。求償估計、證據保存和判賠分開記錄。 |
| A55、A56、A57、A61、A65 | 依受影響元件分組。保留開源專案的維護或移交狀態，Claude Code 漏洞另列。 |
| A64 | 分開標示公司對間諜活動自動化程度的估算與外部研究者的質疑。 |

額外查得 29 起。A70–A87、A89–A99 涵蓋事故頁、SEC 申報列出的加拿大案件、外部研究與產品回報。A88 從 A33 拆出，[METR](https://metr.org/blog/2026-12-22-anthropic-control-assessment/) 的 861 筆模擬紀錄中，2% 被送交人工檢視。四州訴訟仍在 A33。合計 Anthropic 從 34 張增到 97 張，這一輪先保留 OpenAI 55 起、Gemini 47 起，兩家後續補查見下節。

複查當天，2023–2026 年 [Claude Status](https://status.claude.com/history) 有 962 個不同事故編號。這次直接引用其中 15 個，部分合併在同一張卡。這個數字只表示引用情況，無法用來估計未收錄的爭議件數。

上方範例的關鍵字另找出 15 個未引用網址。初篩後暫不另列。以 [2026 年 1 月的帳務延遲](https://status.claude.com/incidents/29wh90pcv3r1) 和 [2 月的用量報表中斷](https://status.claude.com/incidents/9s03yn69ky6m) 為例，前者延後更新餘額與支出上限的執行，後者在修復後已能顯示歷史資料。兩份通報都不足以證明有多扣款或用量被永久抹除。

## 2027-01-01 補查 OpenAI 和 Gemini

這輪從 199 起、561 個網址整理到 303 起、807 個網址。原事件編號和引用網址全部保留。原本只當同業對照的 [OpenAI 準備度框架](https://openai.com/index/updating-our-preparedness-framework/) 現在由 O83 直接引用，因此純背景資料從 12 筆調整為 11 筆。

| 公司 | 補查前 | 新增 | 修訂舊卡 | 補查後 |
| --- | ---: | ---: | ---: | ---: |
| OpenAI | 55 | 63 | 37 | 118 |
| Anthropic | 97 | 0 | 0 | 97 |
| Gemini | 47 | 41 | 8 | 88 |

新增 104 張中有 56 張記錄已確認的行為或結果，19 張來自報導或研究，18 張涉及訴訟或調查，8 張記錄裁判或結案，3 張仍有爭議。已確認的行為包含公司在訓練或評測時觀察到的行為。讀者可從卡片確認模型有沒有完成動作，以及是否影響外部系統。

### 從哪些紀錄補查

- O56–O67、O96 從事故頁找出帳務、額度、記憶與輸出品質問題。O05 的 2023 年個資事件已在原清單，補上事故頁、韓國對逾期通報的處分和義大利裁罰撤銷結果。
- O68–O95 包含監管文件、產品異動、研究與具名回報。O97–O101 包含州政府訴訟和圖像偏差案例。O102–O113 逐份讀 [OpenAI 公開的模型行為紀錄](https://openai.com/safety-alignment/misalignment-reports/)，區分評測中的嘗試、實際完成的動作與外部受影響的系統。O114–O115 補早期 GPT-3 和 ChatGPT 記錄。
- G48–G52、G62、G78、G84 來自 Google 狀態頁。其他卡片涵蓋開發者通報、員工與工會聲明、出版商申訴、司法與監管文件。G86 從[日本新聞協會日文聲明](https://www.pressnet.or.jp/statement/copyright/260420_16248.html)回查[日本公平交易委員會說明](https://www.jftc.go.jp/houdou/teirei/2026/260708.html)和 [Google 現行控制選項](https://developers.google.com/search/docs/fundamentals/gen-ai-controls?hl=en)。
- G61、G88、O55 等跨公司研究各收一張，內文保留其他受測公司的結果。用公司篩選只看得到該公司的主卡。要找同一研究提到的其他模型，先取消公司篩選再搜模型名稱。

### 複查時改了哪些判斷

| 事件 | 如何處理 |
| --- | --- |
| O28、O55、G85 | 保留題組、樣本和比較條件。[METR 的 o3 實測](https://metr.org/blog/2025-06-05-recent-reward-hacking/) 分成 39／128 與 8／1,087 兩組。Pew 的點擊率按造訪計，Google 的流量說法看全年同期總量。 |
| O32、O34、O46、O51、G39、G47 | 分享對話要另選允許索引。區分公司已說明的模型切換、舊端點改向，以及使用者只看得到的回覆、音訊與帳戶差異。 |
| O40、O42–O44、O54 | 成人模式查到延期。DSEwiki 和 Hugging Face 有公司確認，[RubyGems 的調查](https://blog.rubygems.org/2026/09/11/update-may-spam-publishing-campaign.html)無法歸因。EIM-1 依 [12 月 23 日更新](https://openai.com/safety-alignment/misalignment-reports/unexpected-goal-drift-during-use-of-an-internal-model-outside-its-approved-safety-case/)區分員工操作和模型行為。 |
| O48、O97–O99、O101 | Raine 家屬案獨立保留。八州同日各自在州法院提告，這波行動合列 O101。其他時間另行提告的三州各列一張。佛州案依[聯邦法院裁定第 20 頁](https://assets.alm.com/86/5f/a912cb6545de8f1fbfb337a8618a/cannon-remands-florida-v-openai.pdf#page=20)及[州法院移轉審理地點的報導](https://wflanews.iheart.com/featured/florida-news/content/2026-12-16-florida-lawsuit-against-openai-transferred-to-hillsborough-county/)更新。 |
| O80 | 對照參與者 [PR Puppets 的公開信](https://huggingface.co/spaces/PR-Puppets/PR-Puppet-Sora/blob/main/app.py)與 [OpenAI 回覆 Ars Technica 的聲明](https://arstechnica.com/ai/2024/11/openai-is-at-war-with-its-own-sora-video-testers-following-brief-public-leak/)。保留藝術家對無償勞動的指控和公司對自願參與的說明。 |
| O49、O116–O118 | O49 保留 Ziff Davis 等出版商的主張。印度 ANI 的暫時禁制令聲請、加拿大出版商管轄權上訴和美國地方新聞出版商的新案各列一張。 |
| G07、G23、G33、G38、G69、G73、G77、G79 | 分開記錄法院暫停審理、上訴、聲請駁回、待核准和解、主管機關調查、正式要求及業界申訴。 |

### 能查到的範圍

| 官方紀錄 | 本次可見的日期與數量 | 限制 |
| --- | --- | --- |
| [OpenAI Status](https://status.openai.com/history) | 2021-02-09 至 2026-12-31，24 個分頁、1,103 個不同事故網址，其中 14 個已引用 | 分頁按 UTC 顯示日期。事件跨日、跨年或隔天結案時，須回讀個別頁面的時間軸。 |
| [Google AI Studio](https://aistudio.google.com/status) | 2024-12-30 至 2026-10-30，共 85 個日期、101 則按日列出的標題及更新 | 同一網址和同一事件可橫跨多天。G48 的 8 月 24 日錯誤計費和 9 月 4 日退款只算一案。 |
| [Google Workspace](https://www.google.com/appsstatus/dashboard/incidents.json) | 這次回傳 29 筆，起始日介於 2026-01-08 與 2026-12-04，提到 Gemini 或 NotebookLM 的有 5 筆 | 只涵蓋當次清單，沒有完整回溯至 Bard 上線。 |
| [Google Cloud](https://status.cloud.google.com/incidents.json) | 這次回傳 8 筆，起始日介於 2026-02-27 與 2026-10-20，提到 Gemini 的有 1 筆 | 舊案須另查原始公告。G62 的 [2025 年 Cloud 事故](https://status.cloud.google.com/incidents/ow5i3PPK96RduMcb1SsW)仍有獨立頁面。 |

[Codex 額度意外重設](https://status.openai.com/incidents/01M23KG62KKK448RN434CQ64Z8)只交代部分使用者可能遇到重設，未說明額度變多或變少。[訂閱取消異常](https://status.openai.com/incidents/01KVZRA3Z551H993JHJ9P2TW9E)也缺少原因和實際影響，兩筆先保留為線索。Antigravity 開發工具及 Vertex AI 自訂訓練容器的兩筆候選，現有材料未充分連結到 Gemini，暫不列入。

### 網址複查

新增的 246 個網址中，一般 HTTP 請求有 135 筆回傳 200、97 筆回傳 403、1 筆回傳 429，另有 13 筆連線逾時或憑證驗證失敗。改用網頁工具和瀏覽器後，原先讀不到的 111 筆中有 106 筆能載入。頁面能載入仍須檢查內文和文件版本。

以下 5 個網址在這次測試只能從搜尋索引核對到段落。各卡保留原網址，下表另列可以開啟的資料。

| 事件 | 無法直接讀取的來源 | 另可查閱 |
| --- | --- | --- |
| O80 | Artnet 報導 | 藝術家公開信與 Ars Technica 訪問 |
| O85 | 美國國防部 6 月 16 日合約公告 | [OpenAI 公告](https://openai.com/global-affairs/introducing-openai-for-government/)。若要核對作戰用途和首批撥款，可用協議編號 [HQ0883-25-9-0012 查原公告轉錄](https://www.highergov.com/contract/HQ08832590012/)。 |
| O99 | 佛州檢察長起訴狀與提告公告 | [起訴狀副本](https://assets.alm.com/43/eb/d88026e84569b062aed7b24d98ad/openai-filed-stamped-complaint.pdf)、聯邦法院裁定和當地媒體報導 |
| G69 | 歐盟執委會 IP/25/2964 公告 | [路透社追蹤調查進度](https://www.investing.com/news/stock-market-news/eu-antitrust-regulators-quiz-publishers-on-googles-ai-search-optout-4884470) |

下次優先補 2023–2024 年 Google 舊事故頁、各國監管案後續決定，以及只有單一當事人說法的卡片。
