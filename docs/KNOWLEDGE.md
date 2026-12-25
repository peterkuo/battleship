# battleship 專案知識庫

> 最後壓縮日期：2026-12-25
> 本檔為 `battleship` 專案專屬知識（純標準 Markdown、隨專案 Git 保存，換任何 AI 皆可無痛接手；壓縮後建議 ≤ 150 行）。跨棋種共通規則請見 [KNOWLEDGE-TWO-PLAYER.md](../../webapp-kit/docs/KNOWLEDGE-TWO-PLAYER.md)。

## ⚠️ 待裁決衝突／待確認是否過時

（目前無）

## 🎯 第一層：願景、憲法與真人原話（神聖不可動區）

> 僅在使用者明確拍板後才可增修或廢止；壓縮時不得自動刪除或改寫。任何 AI 接手前必先完整閱讀此區。

### 專案願景與「為什麼要做」
- 提供零伺服器、可驗證公平（SHA-256 Commit-Reveal）、秒開離線且具資訊理論級貝氏 AI 的經典 10×10 海戰棋。

### 🏛️ 不可動憲法原則
1. **純前端防作弊 Commit-Reveal（零伺服器）**：線上 P2P 開戰前雙方必須以純 JS FIPS 180-4 `SHA-256(roomCode | matchId | role | canonicalFleet | 128-bit nonce)` 封存艦隊；終局強制揭露 `{ ships, nonce }` 並逐發覆核所有 `hit`/`miss`/`sunk`/`shipId` 歷史，不允許偽造或跨局重放。
2. **觀戰隱私零洩漏**：`buildSpectatorSnapshot` 於 `status !== 'finished'` 期間嚴禁包含任何未揭露艦隊座標、Nonce 或未擊沉格之 `shipId`，僅終局後釋出完整艦隊與驗證結果。
3. **直覺擺陣三合一操作**：擺陣與擺殘局階段必須同時支援「直接點選船艦（再點原地智慧旋轉）」、「Pointer 拖曳（記住抓點偏移＋`touch-action: none`）」與「滑鼠懸停綠／紅預覽」。

### 🗣️ 真人關鍵原話摘錄（原汁原味保留，公開專案不含個資）
- （本專案目前無額外獨立原話紀錄；跨棋種憲法原話見 `../../webapp-kit/docs/TWO-PLAYER-GAME-SPEC.md`。）

## 💡 第二層：給人看的技術真相與決策依據（消滅 AI 黑盒）

- `2026-12-24`｜P2P 斷線揭露限制｜零公證伺服器下，若落敗方直接斷線拒送 `reveal`，前端只能停留於「等待對手公開驗證」，絕不能誤判通過｜若未來有高競技需求才考慮第三方中繼見證。
- `2026-12-25`｜`history.mjs` 儲存隔離正則限制｜封存腳本以正則直接改寫 `localStorage.getItem/setItem/removeItem(`，檔案中不可出現別名、註解提到該識別字或 `localStorage.clear()`，否則封存會失敗｜未來修改偏好儲存時維持字面呼叫並以 `schemaVersion` 遷移。
- `2026-12-25`｜離線單檔禁用 `location.reload`｜`verify.mjs` 禁止 `offline.html` 內含 `location.reload` 與 `fetch(`，因此全域錯誤復原按鈕改用 `location.replace(location.href.split('#')[0])` 兼顧自救與離線規範。
- `2026-12-25`｜線上信令與零 CDN｜WebRTC P2P 連線僅於使用者開啟線上對戰時連接 PeerJS Cloud 信令（`wss://0.peerjs.com`），核心遊戲、AI、SVG QR 與 `offline.html` 皆為零外部 CDN。

## ⭐ 第三層：核心決策與踩坑解法（按重要度排序）

### 關鍵決策（為何這樣做）
- `2026-12-24`｜單一 MIT 貝氏引擎｜標準 10×10 五艦（5/4/3/3/2，共 17 格），L1–L6 以貝氏合法擺放熱圖與奇偶校驗拉開階梯（均步 L1 ≈ 95.5 → L6 ≈ 43–45），單一輕量版即達近似最優解，不需另拆 `*-master`。
- `2026-12-24`｜悔棋與終局覆核｜單人退回一對砲擊、線上 P2P 須 `req_undo`/`res_undo` 雙方同意，終局 `verifyFleetReveal` 僅覆核最終有效砲擊紀錄。
- `2026-12-25`｜R053 分享歸類（`main`）｜屬成果／互動／帶參數型，右上角 `#quickShareBtn` 保留象棋母版分享視窗（QR＋房號＋棋譜摘要）並新增 `navigator.share` 優先鍵 `#shareNativeBtn`；結算卡 `#resultShareBtn` 提供高動機一鍵分享，降級複製乾淨正式網址（`file://` 改用官方網址防洩本機路徑）並顯示 1.8s 不擠動版面 Toast。
- `2026-12-25`｜偏好設定版本化｜改以 `bs_prefs`（`schemaVersion: 1`）統一保存語言與 AI 等級，讀寫全包 `try/catch`，損毀 JSON 自動降級並相容遷移舊鍵 `bs_lang`、`bs_ai_level`。

### 踩坑與解法（防重踩）
- `2026-12-25`｜WCAG AA 對比度缺口｜原 `--soft: #6c655a` 配按鈕底色 `#e7e2d5` 僅 `4.45:1`（未達 4.5），已加深至 `#595348`（`5.89:1`）；`.eval-hint` 加深至 `#92400e`（`6.37:1`）。
- `2026-12-25`｜觸控高度與測試執行目錄｜頂列與關閉鈕原 `36px` 已升至 `--tap-min: 44px`；執行 `tools/verify.mjs` 須在 `battleship` 專案根目錄執行（內部採相對路徑）。
- `2026-12-25`｜避免誤觸 `webApps` 公開清單｜`tools/publish.mjs` 會呼叫 `public-directory.mjs` 同步清單，批次獨立升級時改手動 `prepare-preview` → `history` → `verify` → `commit` → `push`，交由協調者統一同步清單。

## 📥 第四層：近期討論收件區（待壓縮）

（目前清空）
