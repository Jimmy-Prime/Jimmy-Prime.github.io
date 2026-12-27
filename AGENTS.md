# Jimmy-Prime.github.io

公開靜態網站（GitHub Pages，`main` 分支）。改動任何頁面或共用資產前先讀：

1. [brand/DESIGN-GUIDELINES.md](brand/DESIGN-GUIDELINES.md)（Swiss Technical Dossier v2.2 設計與版面原型）
2. [brand/WRITING-STYLE.md](brand/WRITING-STYLE.md)（技術文章與首頁摘要的寫作風格規範）

## 紅線與開發規則

- **公開 repo 邊界**：絕不寫入本機絕對路徑、私人財務／個人識別資料、憑證或未授權原始檔。
- **相對路徑與離線可用**：全站使用自架字型與相對路徑（`./assets/prime/`、`../assets/prime/`），確保 `https://` 與本機開啟皆正常。
- **首頁檔案夾同步**：增減首頁條目時，須同步核對 `index.html` 的 `.idx-row`、`.idx-leaf` 圖層數、`:has(li:nth-child(N))` 對應、筆數與更新日期；更新共用資產後同步 bump `?v=`。
- **iPad 連續動畫頁點擊防呆**：頁面若有連續 `requestAnimationFrame` DOM 重繪（如互動模擬／儀器頁），須在 `pointerdown`→`pointerup` 期間暫停 DOM 重繪並以 `pointerup`（移動 ≤12px）觸發且抑制重複 `click`，避免 iPad Safari 吃掉按鈕點擊。
- **預覽與清理**：本機預覽請使用獨立 HTTP server（建議固定 `127.0.0.1:8765`，切勿干擾其他本機服務），驗收完成後**務必關閉自開的預覽 server**。
- **對外操作先確認**：`git push` 前一律先徵得確認。

## 驗收流程（發版前必跑）

從網站根目錄執行：

```bash
uv run --no-project tools/check-brand.py
uv run tools/check-usability.py              # 單頁快測可加 --pages <slug>
```

兩項檢查皆須 `0 error`；大改版另目視檢查桌機（`1280×800`）與手機（`390×844`）深淺色畫面。
