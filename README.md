# Anti-Cheat Battleship (`battleship`)

A calm, mobile-first, zero-dependency **Anti-Cheat Battleship** web app with **SHA-256 Fleet Commit-Reveal**, a **6-level Bayesian Probability-Density AI**, **Local 2P** (with privacy hand-off shield), and **Online P2P + Live Read-Only Spectators** over WebRTC.

## Features

- **Classic 10×10 Fleet**: Carrier (5), Battleship (4), Cruiser (3), Submarine (3), Destroyer (2) — 17 total ship cells.
- **Cryptographic Anti-Cheat (FIPS 180-4 Pure-JS SHA-256)**:
  - Before firing begins, each player commits `SHA-256(roomCode | matchId | role | canonicalFleet | 128-bit nonce)` and sends only the hash.
  - At the end of the match, both sides automatically reveal `{ ships, nonce }`. Each browser independently verifies:
    1. The SHA-256 hash matches the pre-game commitment (proving zero ship-moving).
    2. The fleet placement is 100% legal (all 5 ships, in bounds, zero overlap).
    3. Every single reported shot (`hit` / `miss` / `sunk` / `shipId`) matches the revealed fleet (proving zero lying).
- **6-Level Smart AI & Heatmap Evaluator**:
  - L1 random; L2–L3 Hunt + Target (adjacent / line tracking); L4–L6 Checkerboard parity + exact Bayesian ship-placement probability density.
  - Toggle **Evaluate** in Solo mode to overlay the probability heatmap and top target cells.
- **Undo / Forward & Scrollable Shot Log**:
  - Clean `↶ Undo` / `↷ Forward` (`悔棋` / `前進`) in Solo vs AI (reverts player+AI shot pairs), Local 2P (reverts single shots), and consent-based `req_undo` / `res_undo` in Online P2P with intact post-game SHA-256 audit.
  - Compact scrollable Shot Log (`1. D4 Hit`, `2. E4 Miss`, `3. D5 Sunk Destroyer`) and Share dialog with QR code popup and battle summary copy.
- **Online P2P + QR Code + Read-Only Spectators**:
  - 4-digit room code, instant QR code + `?room=` invite link, up to 8 read-only live spectators.
  - Spectator payloads strictly exclude unrevealed ship coordinates until the match finishes.
- **18 Languages, Offline-First PWA & Portable Single-File HTML**:
  - Full 18-language UI, offline single-file HTML download (`Ctrl+S` / `⌘S`), and version history archive.

## Commands

```powershell
# Build portable offline.html
node .\tools\offline.mjs

# Run verification & unit tests
node --test .\tools\verify.mjs .\tests\battleship.test.mjs

# Run 6-layer audit & mutation testing
node .\tools\audit-battleship.mjs
node .\tools\audit-mutation.mjs

# Local preview (add --lan <ip> for phone testing)
node .\tools\preview.mjs 4173
```

## License

MIT License — © 2026 TaiOne. Embedded QR encoder uses `@paulmillr/qr` (MIT).
