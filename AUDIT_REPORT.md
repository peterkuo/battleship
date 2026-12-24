# Anti-Cheat Battleship (`battleship`) — 品質審計與驗收報告

- **審計日期**：2026-12-24
- **隨機種子**：`20261224`
- **發布建議**：**GO**（全套 PWA／離線封裝／18 語系驗證、單元測試、Undo/Forward 對稱性與悔棋後 SHA-256 揭露稽核、6 層獨立參照模型與對抗性安全審計、12/12 定向突變測試全數通過）

## 1. 實際執行測試統計

| 測試類型 | 測試檔案 | 實際執行數量 | 通過 / 失敗 / 跳過 |
|---|---|---|---|
| PWA / 18 語系 / 離線封裝 / 歸檔 | `tools/verify.mjs` | 16 測試 | 16 / 0 / 0 |
| 核心單元、Undo/Forward 對稱與悔棋後 SHA-256 稽核測試 | `tests/battleship.test.mjs` | 8 測試 | 8 / 0 / 0 |
| 獨立 Reference Model 交叉驗證＋Property-Based Invariants | `tools/audit-battleship.mjs` | 1,000 場完整隨機對局（95,234 發砲擊交叉核對、17,000 次命中、零重複／零越界／精準 17 格完局） | PASS |
| FIPS 180-4 SHA-256 比對＋Nonce 熵檢驗 | `tools/audit-battleship.mjs` | 208 組向量（對照 Node `crypto`）＋ 500 組 128-bit 唯一隨機 Nonce | PASS |
| 對抗性防作弊與觀戰隱私安全套件 | `tools/audit-battleship.mjs` | 104 項（50 場承諾後移船 1 格全數攔截、50 場同艦隊謊報命中全數攔截、3 項跨 `matchId`/`role`/`roomCode` 重放攔截、1 項觀戰封包零洩漏驗證） | PASS |
| 6 級 AI 完整對局基準 | `tools/audit-battleship.mjs` | 150 場完整對局（6 級 × 25 場，零重複砲擊；平均完局步數：L1 = 95.5、L2 = 64.8、L3 = 56.1、L4 = 45.5、L5 = 43.1、L6 = 45.3） | PASS |
| 定向 Mutation Testing（隔離環境） | `tools/audit-mutation.mjs` | 12 個 P0/P1 突變體（M1～M12） | **12 / 12 KILLED (100%)** |

## 2. 介面規範對齊與升級重點（`TWO-PLAYER-GAME-SPEC.md`）

- **統一象棋／TaiOne 視覺殼層**：暖米白底色（`#f4f1e8`）、深墨字（`#2c2a26`）、深松綠主色（`#38574a`）；頂部控制列整合標題、模式識別徽章（`單人對電腦`／`同機雙人`／`連線雙人`／`觀戰中`）、AI 難度、19 項語言選單（自動偵測 + 18 語系）、彎箭頭分享按鈕（`#quickShareBtn`）與 `?` 說明。
- **Undo / Forward（`↶ 悔棋 │ ↷ 前進`）**：
  - `engine.js` 新增 `undoShot()`／`redoShot()`，完整還原格線、命中數、沉船與終局狀態。
  - 單人模式一次退回「玩家＋AI」一對砲擊（或玩家剛致勝的最後一擊）；同機雙人退回最後一發；線上 P2P 採雙方同意制（`req_undo` / `res_undo`），同意後雙方同步退回，終局 `verifyFleetReveal` 精準稽核最終有效砲擊紀錄。
  - 繁中固定為「悔棋 / 前進」、簡中固定為「悔棋 / 前进」。
- **可捲動砲擊紀錄（`#shotLog`）與獨立分享視窗（`#shareDialog`＋`#qrDialog`＋`#appToast`）**：
  - 支援複製網址、複製戰況摘要、QR Code 彈窗（`QrEncode` SVG），線上對戰自動提供房間／觀戰連結與房間 QR；所有複製與悔棋回饋使用 Top-layer `popover="manual"` 就近 Toast（`#appToast`）。
  - `[↺ 新一局]` 與 `[☰ 模式]` 分開獨立。

## 3. 純前端 P2P 防作弊邊界說明

- **密碼學保證**：開火前以純 JS FIPS 180-4 `SHA-256(roomCode | matchId | role | canonicalFleet | 128-bit nonce)` 封存艦隊；終局自動揭露 `{ ships, nonce }` 後由瀏覽器本機驗證零移船、艦隊合法性、且每一發歷史砲擊（`hit`/`miss`/`sunk`/`shipId`）皆未謊報。
- **觀戰隱私保護**：`buildSpectatorSnapshot` 在 `status !== 'finished'` 期間嚴格排除所有未揭露艦隊座標、Nonce 及未擊沉艦艇之 `shipId`，僅於終局後才揭露完整艦隊與驗證結果。
- **純前端無第三方裁判之已知限制**：若惡意對手在即將落敗時刻意斷線拒不傳送終局 `reveal`，瀏覽器端會維持「等待對手揭露」狀態而不會誤判為驗證通過。

## 4. 一鍵重跑全部測試指令

```powershell
Set-Location -LiteralPath 'C:\projects\webApp\battleship'
node .\tools\offline.mjs; node --test .\tools\verify.mjs .\tests\battleship.test.mjs; node .\tools\audit-battleship.mjs; node .\tools\audit-mutation.mjs
```
