# 專案交接｜battleship（海戰棋）

> 家族共通規則與踩坑請見 [KNOWLEDGE-TWO-PLAYER.md](../../webapp-kit/docs/KNOWLEDGE-TWO-PLAYER.md) 與 [TWO-PLAYER-GAME-SPEC.md](../../webapp-kit/docs/TWO-PLAYER-GAME-SPEC.md)。

## 目前狀態（v004）
- **授權**：MIT（純 JS 貝氏機率密度熱圖引擎，單一輕量版即達最佳資訊理論水準）。
- **正式站**：`https://peterkuo.github.io/battleship/`（Repo：`peterkuo/battleship`）。
- **v004 Wave 2 棋類 `v2`＋`R163` 適用範圍對齊（2026-12-27）**：
  - 依 `TWO-PLAYER-GAME-SPEC.md` 隱藏資訊／純機率豁免：不硬塞 `#evalBar` 細長勝率條、賽後 3 大失誤覆盤與棋子拖曳上偏（既有拖曳擺艦與貝氏熱圖評估保留）。
  - 全清 `stability-lint` 4 項 warn 與 `stability-smoke` 2 項 fail：`#language` 收進 `#helpDialog` 偏好設定區、`<dialog id="helpDialog">` 移至首個 `<dialog>`（R111/R168）、補上 `<footer>` `#otherApps` 精確回主頁連結（R110，並於 `tools/verify.mjs` 放行該唯一白名單）、`t(key)` 改安全 fallback（R095）；手機 `< 760px` 單行頂列（`≤ 52px`）＋收斂重複 `.panel-head`，將狀態列→`#placeBoard` 間距自 `79px` 降至 `≤ 24px`。
  - 新增 `R163` 護眼背景與功能區同步配色（6 組預設色票＋自訂 `<input type="color">`、深色模式棋盤微降亮度 `0.93`），持久化於 `bs_prefs`（`schemaVersion: 1`），18 語系全齊。
- **v003 評審團 Top 3 修繕摘要（2026-12-26，依 `docs/REVIEW.md`）**：
  - **防誤觸保護（R099）**：戰鬥階段點擊 `#newGameBtn`（新一局）與 `#forfeitBtn`（認輸）改為 3 秒內兩段確認（亮起警告樣式並切換 `confirmNewGame` / `confirmForfeit` 18 語系提示，開火／切模式／終局自動取消）；擺陣操作列 `.place-actions` 將危險鍵 `#clearBtn` 改為低調幽靈鍵並移至最左側，與右側主 CTA `#lockBtn` 拉開視覺距離。
  - **首屏 1 秒可用與降噪**：單人開局與 `resetSolo()` 預設預擺一組隨機合法艦隊（`E.generateRandomFleet()`），進站即可拖曳微調或一鍵點「鎖定艦隊」開戰；`#commitBadge` 改為僅在 `online` 連線對戰顯示（單人／同機／練習隱藏 8 碼雜湊徽章，終局仍完整顯示密碼學驗證結果）；頂列 `.version-line` 補回純文字 `by TaiOne`。
  - **手機戰鬥單手熱區重排（R100）**：於 `< 760px` 新增 `#mobileBoardTabs`（`Enemy Radar` ⇄ `Your Fleet` 44px+ 頁籤與剩餘艦數徽章），預設單盤呈現敵方雷達於拇指操作區、不需上下捲動，且在 AI／對手命中我方時於我方艦隊頁籤給予紅光脈衝提示（尊重 `prefers-reduced-motion`）；桌機維持雙盤並排。
  - **結算分享增強**：`#resultShareBtn` 分享文案附帶命中／總砲數統計 `(hits/shots)`；同步補齊 18 語系 `confirmNewGame` 與 `confirmForfeit`，並重建 `offline.html`。
  - **驗證結果**：`node --test tools/verify.mjs tests/battleship.test.mjs` **27/27 PASS**、`stability-lint battleship` **0 error / 0 warn**、`stability-smoke battleship` **5/5 gates PASS**。
- **R2 規範升級摘要（v002，2026-12-25，對齊 `webapp-kit` `d6540e5`）**：
  - 四層 `docs/KNOWLEDGE.md`（保留既有三項專案憲法與關鍵決策，補齊技術真相與踩坑）。
  - 防禦性前端：偏好設定改版為 `bs_prefs`（`schemaVersion: 1`、全 `try/catch`、損毀 JSON 降級＋相容遷移舊鍵），加入全域 `window.onerror` / `unhandledrejection` 逃生橫幅（重設設定／重新載入／關閉）。
  - 系列一致與 UI 打磨：補齊 `--surface`、`--radius: 12px`、`--tap-min: 44px` 與 `@media (prefers-reduced-motion: reduce)`；修正 WCAG AA 對比度（`--soft: #595348`、`eval-hint: #92400e`）；主要互動與頂列／關閉鈕升至 ≥ 44×44px；補齊 Open Graph（`og:type`、`og:title`、`og:description`）；支援 `?` 開說明與 `Esc` 關閉錯誤橫幅／彈窗；細部卡片陰影、Hover 與結果卡勝負框線打磨；Toast 柔順淡入淡出（1.8s 不擠動版面）。
  - **R053 分享配置（`main`）**：保留頂列 `#quickShareBtn` 分享視窗（QR＋房號＋棋譜摘要），新增 `#shareNativeBtn` 與結算卡 `#resultShareBtn`（優先呼叫 `navigator.share`，不支援降級複製乾淨正式網址，`file://` 回退官方網址防洩本機路徑）。
  - **18 語系補齊**：新增 `shareDevice`、`errorRecoveryMsg`、`errorResetBtn`、`errorReloadBtn` 四鍵完整 18 語系翻譯。
  - **CI 與歷史封存**：新增 `.github/workflows/verify.yml` 與 `tools/smoke.mjs`（`tools/preview.mjs` 匯出 `isAllowedPreviewFile`），並封存 `v001` 至 `history/v001.html`。
- **公開清單同步**：本輪未修改 `webApps` 公開清單，待協調者統一批次同步至 `v002`。

## 檔案分工
- `engine.js`：10×10 艦隊擺放驗證、開火／擊沉／勝負、`undoShot`/`redoShot`、純 JS SHA-256 Commit-Reveal 驗證、`buildSpectatorSnapshot`。
- `ai.js`：L1–L6 校準 AI（均步 L1=95.5 → L6≈43–45）、貝氏機率熱圖與評估建議。
- `app.js` / `style.css`：無印木質海圖、直接點選／智慧旋轉／Pointer 拖曳＋綠紅懸停預覽、可捲動砲擊紀錄、獨立分享與 QR、版本化偏好與錯誤復原橫幅。
- `classics.js` / `pvp.js` / `qr.js` / `locales.js`：經典戰役與殘局、防作弊 P2P 同步、離線 SVG QR、18 語系。
- `.github/workflows/verify.yml` / `tools/smoke.mjs`：CI 靜態／單元／無頭瀏覽器與 Pages 煙霧檢查。

## 驗證與建置指令
```powershell
node tools/prepare-preview.mjs
node tools/history.mjs <prev-commit-sha>
node --test tools/verify.mjs tests/battleship.test.mjs
node tools/audit-battleship.mjs
node tools/audit-mutation.mjs
node tools/calibrate-levels.mjs
node tools/preview.mjs
```

## 已驗收項目（v002）
- 靜態、離線、封存與單元測試：`node --test tools/verify.mjs tests/battleship.test.mjs` → **27/27 PASS**（含 18 語系完整性、單檔 `offline.html` 同步與 MIT 授權、`history/v001.html` 封存隔離與 CSP 檢查）。
- JS 語法檢查：`node --check app.js locales.js tools/preview.mjs tools/smoke.mjs` → PASS。
- 無頭瀏覽器煙霧測試（Chrome CDP，測完已刪除暫存腳本）：
  - 桌面 `1280×800` 與手機 `390×844`：0 `console.error` / 0 `pageerror` / 0 失敗請求、0px 水平溢位、版號 `v002`、OG meta 齊備、主按鍵與頂列觸控區 ≥ `44×44px`。
  - 核心互動與微互動：隨機擺陣 → 鎖定艦隊 → 開火與 AI 回擊 → 評估熱圖 → 悔棋／前進 → 投降結算卡（`is-lose`）→ R053 `resultShareBtn`（`navigator.share` 乾淨網址＋降級複製＋1.8s 零擠動 Toast）→ 獨立分享彈窗與 QR `<svg>` 渲染 → `?` 開說明 → `history/index.json` 讀出 `v001`。
  - 防禦性前端：`bs_prefs`（`schemaVersion: 1`）跨重整還原、損毀 JSON 自動降級至舊鍵不白屏、全域 `unhandledrejection` 逃生橫幅顯示與 `Esc` 關閉。
  - 離線單檔 `file:///.../offline.html`：`v002`、0 溢位、0 錯誤、分享網址自動回退 `https://peterkuo.github.io/battleship/`（不洩漏本機路徑）。
- WCAG AA 對比度驗算：`--soft: #595348` 配 `--btn: #e7e2d5` 為 `5.89:1`、`.eval-hint` `#92400e` 配 `#fef3c7` 為 `6.37:1`，全數 ≥ `4.5:1`。
- 前版核心邏輯（`engine.js`、`ai.js`、`classics.js`、`pvp.js` 本輪未改動）6 層審計見 [AUDIT_REPORT.md](../AUDIT_REPORT.md)。

## 已知限制與下一步
- 實機 iPhone Safari / Android Chrome 主畫面獨立安裝模式與實體觸控手勢待真人抽測。
- 待協調者統一將 `webApps` 公開清單同步至 `v002`。

## 2026-12-29 · wave1 BATTLESHIP-P1-001

同機雙人悔棋及前進先遮蔽並清空艦隊圖，再由對方同意或拒絕。雙方決定後須確認交接才顯示該玩家艦隊。保留原單人與連線流程。 Chrome 桌機及手機尺寸離線檔、專案測試 16 項通過，靜態檢查無新增錯誤或警告。v005 僅本機預覽，未提交、未發布。

## T5 靜態回測 · v005

已處理 css-top-gap-double-safe-area、moreapps-id-nonstandard。Chrome 網頁與離線版、專案測試 16 項及 strict 通過。沿用本機候選，未提交、未發布。
