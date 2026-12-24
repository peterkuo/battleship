# 專案知識庫｜battleship（海戰棋）

> 最後更新：2026-12-24
> 跨棋種共通憲法、UI/RWD、L1–L6 校準 SOP 與共用踩坑已集中於 [KNOWLEDGE-TWO-PLAYER.md](../../webapp-kit/docs/KNOWLEDGE-TWO-PLAYER.md)，本檔僅保留 **battleship 專案獨有** 決策與坑點。

## ⚠️ 待裁決衝突／待確認是否過時

（目前無）

## 🏛️ 第一層：專案憲法原則（不可動底線）

1. **純前端防作弊 Commit-Reveal（零伺服器）**：線上 P2P 開戰前雙方必須以純 JS FIPS 180-4 `SHA-256(roomCode | matchId | role | canonicalFleet | 128-bit nonce)` 封存艦隊；終局強制揭露 `{ ships, nonce }` 並逐發覆核所有 `hit`/`miss`/`sunk`/`shipId` 歷史，不允許偽造或跨局重放。
2. **觀戰隱私零洩漏**：`buildSpectatorSnapshot` 於 `status !== 'finished'` 期間嚴禁包含任何未揭露艦隊座標、Nonce 或未擊沉格之 `shipId`，僅終局後釋出完整艦隊與驗證結果。
3. **直覺擺陣三合一操作**：擺陣與擺殘局階段必須同時支援「直接點選船艦（再點原地智慧旋轉）」、「Pointer 拖曳（記住抓點偏移＋`touch-action: none`）」與「滑鼠懸停綠／紅預覽」。

## ⭐ 第二層：核心重點與現行決策

- **AI 機率引擎與階梯**：標準 10×10 五艦（5/4/3/3/2，總計 17 格），L1–L6 透過貝氏合法擺放熱圖與奇偶校驗逐步拉開強度（均步 L1 ≈ 95.5 → L6 ≈ 43–45），單一 MIT 版即達資訊理論近似最佳解。
- **P2P 斷線揭露限制（已知設計）**：無第三方公證伺服器下，若惡意對手於落敗前直接斷線不送 `reveal`，前端維持「等待對手公開驗證」狀態，絕不誤判為驗證通過。
- **悔棋與 P2P 覆核**：單人退回一對砲擊、線上 P2P 須 `req_undo`/`res_undo` 雙方同意，終局 `verifyFleetReveal` 僅覆核最終有效砲擊紀錄。

## 📥 第三層：近期討論收件區（待壓縮）

（目前清空）
