# 專案交接｜battleship（海戰棋）

> 家族共通規則與踩坑請見 [KNOWLEDGE-TWO-PLAYER.md](../../webapp-kit/docs/KNOWLEDGE-TWO-PLAYER.md) 與 [TWO-PLAYER-GAME-SPEC.md](../../webapp-kit/docs/TWO-PLAYER-GAME-SPEC.md)。

## 目前狀態（v001）
- **授權**：MIT（純 JS 貝氏機率密度熱圖引擎，單一輕量版即達最佳資訊理論水準）。
- **正式站**：`https://peterkuo.github.io/battleship/`（Repo：`peterkuo/battleship`）。
- **核心功能**：10×10 經典五艦海戰棋（5/4/3/3/2）、L1–L6 校準 AI（含精確機率熱圖與奇偶校驗搜尋）、防作弊 Commit-Reveal（純 JS FIPS 180-4 SHA-256 + 128-bit Nonce）、點選旋轉／Pointer 拖曳／懸停預覽擺陣、觀戰隱私遮罩、悔棋／前進（含 P2P 雙方同意）、名局與殘局情境（`classics.js`）、獨立分享／QR、單檔離線 `offline.html`。

## 檔案分工
- `engine.js`：10×10 艦隊擺放驗證、開火／擊沉／勝負、`undoShot`/`redoShot`、純 JS SHA-256 Commit-Reveal 驗證、`buildSpectatorSnapshot`。
- `ai.js`：L1–L6 校準 AI（均步 L1=95.5 → L6≈43–45）、貝氏機率熱圖與評估建議。
- `app.js` / `style.css`：無印木質海圖、直接點選／智慧旋轉／Pointer 拖曳＋綠紅懸停預覽、可捲動砲擊紀錄、獨立分享與 QR。
- `classics.js` / `pvp.js` / `qr.js` / `locales.js`：經典戰役與殘局、防作弊 P2P 同步、離線 SVG QR、18 語系。

## 驗證與建置指令
```powershell
node tools/offline.mjs
node --test tools/verify.mjs tests/battleship.test.mjs
node tools/audit-battleship.mjs
node tools/audit-mutation.mjs
node tools/calibrate-levels.mjs
node tools/preview.mjs
```

## 已驗收項目
- `tools/verify.mjs`：16/16 PASS；`tests/battleship.test.mjs`：8/8 PASS。
- 完整 6 層審計見 [AUDIT_REPORT.md](../AUDIT_REPORT.md)：1,000 局參考模型交叉驗證、208 組 FIPS 180-4 SHA-256 比對、104 項防作弊與觀戰隱私攻擊模擬、12/12（100%）定向突變擊殺。
