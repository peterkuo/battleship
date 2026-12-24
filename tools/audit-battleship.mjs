// Comprehensive 6-Layer Audit Suite for Anti-Cheat Battleship (Fixed Seed: 20261224).
// 1. Independent Reference Model (1,000+ complete random fleets & games, ~60,000+ shots)
// 2. Property-Based Invariants (17 cells, unique shots, hits <= 17, win iff 17 hits)
// 3. FIPS 180-4 SHA-256 Cross-Check vs Node crypto + 500 Nonce Entropy Checks
// 4. Adversarial Anti-Cheat Suite (moved ship, shot lie, replay attacks, spectator leak check)
// 5. AI Levels 1-6 Full-Game Benchmarks (0 duplicates, L6 outperforms L1)
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const E = require('../engine.js');
const AI = require('../ai.js');

const SEED = 20261224;
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rng = mulberry32(SEED);

// --- Independent Reference Model (completely independent 10x10 matrix implementation) ---
function refCreateModel(ships) {
  const sizes = { carrier: 5, battleship: 4, cruiser: 3, submarine: 3, destroyer: 2 };
  const grid = Array.from({ length: 10 }, () => Array(10).fill(null));
  const remaining = { ...sizes };
  let totalCells = 0;
  for (const s of ships) {
    const len = sizes[s.id];
    for (let i = 0; i < len; i++) {
      const r = s.dir === 'V' ? s.r + i : s.r;
      const c = s.dir === 'H' ? s.c + i : s.c;
      assert.ok(r >= 0 && r < 10 && c >= 0 && c < 10, 'Ref OOB');
      assert.equal(grid[r][c], null, 'Ref overlap');
      grid[r][c] = s.id;
      totalCells++;
    }
  }
  assert.equal(totalCells, 17, 'Ref totalCells must be 17');
  const fired = Array.from({ length: 10 }, () => Array(10).fill(false));
  let hits = 0;
  let sunkCount = 0;

  return {
    shoot(r, c) {
      assert.equal(fired[r][c], false, 'Ref duplicate shot');
      fired[r][c] = true;
      const id = grid[r][c];
      if (!id) return { hit: false, sunk: false, shipId: null, allSunk: hits === 17 };
      hits++;
      remaining[id]--;
      const sunk = remaining[id] === 0;
      if (sunk) sunkCount++;
      return { hit: true, sunk, shipId: sunk ? id : null, allSunk: hits === 17 && sunkCount === 5 };
    },
    getHits: () => hits,
    getSunkCount: () => sunkCount
  };
}

// =========================================================================
// LAYER 1 & 2: Independent Reference Model + Property-Based Invariants
// =========================================================================
const GAMES = 1000;
let totalShotsChecked = 0;
let totalHitsChecked = 0;

for (let g = 0; g < GAMES; g++) {
  const fleet = E.generateRandomFleet(rng);
  const v = E.validateFleet(fleet);
  assert.equal(v.valid, true, `Game ${g}: generated fleet invalid`);
  assert.equal(v.cellMap.size, 17, `Game ${g}: total ship cells !== 17`);

  const engineBoard = E.createBoard(fleet);
  const refBoard = refCreateModel(fleet);

  // Shuffle all 100 coordinates using seeded RNG
  const coords = [];
  for (let r = 0; r < 10; r++) for (let c = 0; c < 10; c++) coords.push([r, c]);
  for (let i = coords.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [coords[i], coords[j]] = [coords[j], coords[i]];
  }

  const seen = new Set();
  for (const [r, c] of coords) {
    if (engineBoard.allSunk) {
      // Property: post-game shots MUST be rejected
      const late = E.resolveShot(engineBoard, r, c);
      assert.equal(late.valid, false);
      assert.equal(late.reason, 'already_over');
      break;
    }
    const key = E.coordKey(r, c);
    assert.equal(seen.has(key), false);
    seen.add(key);

    const eRes = E.resolveShot(engineBoard, r, c);
    const rRes = refBoard.shoot(r, c);
    totalShotsChecked++;

    assert.equal(eRes.valid, true);
    assert.equal(eRes.hit, rRes.hit);
    assert.equal(eRes.sunk, rRes.sunk);
    assert.equal(eRes.shipId, rRes.shipId);
    assert.equal(eRes.allSunk, rRes.allSunk);
    assert.ok(engineBoard.hits <= 17);
    assert.equal(engineBoard.allSunk, engineBoard.hits === 17);
    if (eRes.hit) totalHitsChecked++;
  }
  assert.equal(engineBoard.allSunk, true);
  assert.equal(engineBoard.hits, 17);
  assert.equal(engineBoard.sunkIds.length, 5);
}

// =========================================================================
// LAYER 3: FIPS 180-4 SHA-256 Cross-Check + Nonce Entropy
// =========================================================================
const shaVectors = [
  '', 'abc', 'a'.repeat(55), 'a'.repeat(56), 'a'.repeat(64), 'a'.repeat(1000),
  '防作弊海戰棋|4821|carrier:0,0,H', '🚀⚓🚢'
];
for (let i = 0; i < 200; i++) {
  const f = E.generateRandomFleet(rng);
  shaVectors.push(`4821|m${i}|host|${E.canonicalFleetString(f)}|${i.toString(16).padStart(32, '0')}`);
}
for (const msg of shaVectors) {
  const expected = crypto.createHash('sha256').update(msg, 'utf8').digest('hex');
  assert.equal(E.sha256Hex(msg), expected, 'SHA-256 mismatch');
}

const nonceSet = new Set();
for (let i = 0; i < 500; i++) {
  const n = E.generateNonce();
  assert.match(n, /^[0-9a-f]{32}$/);
  assert.equal(nonceSet.has(n), false);
  nonceSet.add(n);
}

// =========================================================================
// LAYER 4: Adversarial Anti-Cheat Suite
// =========================================================================
let adversarialPassed = 0;

// 4.1 Moving 1 ship by 1 cell after commit (50 trials)
for (let i = 0; i < 50; i++) {
  const fleet = E.generateRandomFleet(rng);
  const nonce = E.generateNonce();
  const room = String(1000 + i);
  const matchId = `m_adv_${i}`;
  const commit = E.computeFleetCommit(room, matchId, 'host', fleet, nonce);

  // Find a ship that can shift by 1 cell legally
  let shifted = null;
  for (const s of fleet) {
    for (const [dr, dc] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const cand = { ...s, r: s.r + dr, c: s.c + dc };
      const alt = fleet.map(x => x.id === s.id ? cand : x);
      if (E.validateFleet(alt).valid) { shifted = alt; break; }
    }
    if (shifted) break;
  }
  assert.ok(shifted, 'Expected at least one legal 1-cell shift');
  const audit = E.verifyFleetReveal({
    expectedCommit: commit, roomCode: room, matchId, role: 'host',
    ships: shifted, nonce, reportedShots: []
  });
  assert.equal(audit.verified, false);
  assert.equal(audit.reason, 'commit_mismatch');
  adversarialPassed++;
}

// 4.2 Lying about 1 hit as miss while keeping the exact same committed fleet (50 trials)
for (let i = 0; i < 50; i++) {
  const fleet = E.generateRandomFleet(rng);
  const nonce = E.generateNonce();
  const room = String(2000 + i);
  const matchId = `m_lie_${i}`;
  const commit = E.computeFleetCommit(room, matchId, 'guest', fleet, nonce);
  const board = E.createBoard(fleet);

  // Fire until we get at least 1 hit
  const shots = [];
  let hitIdx = -1;
  for (let r = 0; r < 10 && hitIdx === -1; r++) {
    for (let c = 0; c < 10 && hitIdx === -1; c++) {
      const res = E.resolveShot(board, r, c);
      shots.push(res);
      if (res.hit) hitIdx = shots.length - 1;
    }
  }
  assert.ok(hitIdx >= 0);

  // Honest check passes
  const honest = E.verifyFleetReveal({
    expectedCommit: commit, roomCode: room, matchId, role: 'guest',
    ships: fleet, nonce, reportedShots: shots
  });
  assert.equal(honest.verified, true);

  // Lie about that hit as miss -> CAUGHT
  const tampered = shots.map((sh, idx) => idx === hitIdx ? { ...sh, hit: false, sunk: false, shipId: null } : sh);
  const caught = E.verifyFleetReveal({
    expectedCommit: commit, roomCode: room, matchId, role: 'guest',
    ships: fleet, nonce, reportedShots: tampered
  });
  assert.equal(caught.verified, false);
  assert.equal(caught.reason, 'shot_lie');
  assert.equal(caught.shotIndex, hitIdx);
  adversarialPassed++;
}

// 4.3 Replay attacks across matchId, role, roomCode
{
  const fleet = E.generateRandomFleet(rng);
  const nonce = E.generateNonce();
  const c = E.computeFleetCommit('4821', 'match_A', 'host', fleet, nonce);
  assert.equal(E.verifyFleetCommit(c, '4821', 'match_B', 'host', fleet, nonce), false);
  assert.equal(E.verifyFleetCommit(c, '4821', 'match_A', 'guest', fleet, nonce), false);
  assert.equal(E.verifyFleetCommit(c, '9999', 'match_A', 'host', fleet, nonce), false);
  adversarialPassed += 3;
}

// 4.4 Spectator payload leak verification (never leaks unrevealed ships or nonces while playing)
{
  const hostFleet = E.generateRandomFleet(rng);
  const guestFleet = E.generateRandomFleet(rng);
  const nonce = E.generateNonce();
  const snap = E.buildSpectatorSnapshot({
    roomCode: '7777',
    matchId: 'm_spec',
    phase: 'battle',
    turn: 'host',
    status: 'playing',
    hostCommit: E.computeFleetCommit('7777', 'm_spec', 'host', hostFleet, nonce),
    guestCommit: E.computeFleetCommit('7777', 'm_spec', 'guest', guestFleet, nonce),
    hostShots: [{ r: 1, c: 2, hit: true, sunk: false, shipId: 'carrier', sunkShip: hostFleet[0] }],
    guestShots: [{ r: 3, c: 4, hit: false, sunk: false, shipId: null, sunkShip: null }],
    revealedHostFleet: hostFleet,
    revealedGuestFleet: guestFleet,
    nonce
  });
  const serialized = JSON.stringify(snap);
  assert.equal(serialized.includes(nonce), false, 'Spectator leaked nonce');
  assert.equal(serialized.includes('revealedHostFleet'), false, 'Spectator leaked host fleet');
  assert.equal(serialized.includes('revealedGuestFleet'), false, 'Spectator leaked guest fleet');
  assert.equal(snap.hostShots[0].shipId, null, 'Spectator leaked unsunk shipId');
  assert.equal(snap.hostShots[0].sunkShip, null, 'Spectator leaked unsunk ship');
  adversarialPassed++;
}

// =========================================================================
// LAYER 5: AI Levels 1-6 Full-Game Benchmarks
// =========================================================================
const aiStats = {};
const AI_GAMES_PER_LEVEL = 25;
for (const level of AI.LEVELS) {
  let totalTurns = 0;
  for (let g = 0; g < AI_GAMES_PER_LEVEL; g++) {
    const fleet = E.generateRandomFleet(rng);
    const board = E.createBoard(fleet);
    const seen = new Set();
    let turns = 0;
    while (!board.allSunk) {
      const rem = E.FLEET_SPEC.filter(s => !board.sunkIds.includes(s.id)).map(s => s.size);
      const pick = AI.chooseShot(board.shots, rem, level, rng);
      assert.ok(pick && E.isValidCoord(pick.r, pick.c));
      const k = E.coordKey(pick.r, pick.c);
      assert.equal(seen.has(k), false, `AI L${level} duplicate shot`);
      seen.add(k);
      assert.equal(E.resolveShot(board, pick.r, pick.c).valid, true);
      turns++;
      assert.ok(turns <= 100);
    }
    totalTurns += turns;
  }
  aiStats['L' + level] = +(totalTurns / AI_GAMES_PER_LEVEL).toFixed(1);
}
assert.ok(aiStats.L6 < aiStats.L1 - 20, `Expected L6 (${aiStats.L6}) to significantly outperform L1 (${aiStats.L1})`);

console.log(JSON.stringify({
  status: 'PASS',
  seed: SEED,
  referenceModelGames: GAMES,
  totalShotsCrossChecked: totalShotsChecked,
  totalHitsVerified: totalHitsChecked,
  sha256VectorsVerified: shaVectors.length,
  noncesVerified: nonceSet.size,
  adversarialChecksPassed: adversarialPassed,
  aiAvgShotsToWin: aiStats
}, null, 2));
