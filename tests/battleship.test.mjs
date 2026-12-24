import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const E = require('../engine.js');
const AI = require('../ai.js');
const CL = require('../classics.js');

function validSampleFleet() {
  return [
    { id: 'carrier', r: 0, c: 0, dir: 'H' },     // A1-E1 (5)
    { id: 'battleship', r: 2, c: 0, dir: 'H' },  // A3-D3 (4)
    { id: 'cruiser', r: 4, c: 0, dir: 'H' },     // A5-C5 (3)
    { id: 'submarine', r: 6, c: 0, dir: 'H' },   // A7-C7 (3)
    { id: 'destroyer', r: 8, c: 0, dir: 'H' }    // A9-B9 (2)
  ];
}

test('fleet validation enforces 5 ships, bounds, orientation, zero overlap, and 17 cells', () => {
  const fleet = validSampleFleet();
  const ok = E.validateFleet(fleet);
  assert.equal(ok.valid, true);
  assert.equal(ok.cellMap.size, 17);

  // Missing ship
  assert.equal(E.validateFleet(fleet.slice(0, 4)).valid, false);

  // Duplicate ship
  const dup = [...fleet.slice(0, 4), { id: 'carrier', r: 8, c: 0, dir: 'H' }];
  assert.equal(E.validateFleet(dup).valid, false);

  // Out of bounds
  const oob = fleet.map(s => s.id === 'carrier' ? { ...s, c: 6 } : s);
  assert.equal(E.validateFleet(oob).valid, false);

  // Overlap
  const ovl = fleet.map(s => s.id === 'battleship' ? { ...s, r: 0, c: 2 } : s);
  const ovlRes = E.validateFleet(ovl);
  assert.equal(ovlRes.valid, false);
  assert.equal(ovlRes.error, 'overlap');

  // Invalid direction
  const badDir = fleet.map(s => s.id === 'destroyer' ? { ...s, dir: 'D' } : s);
  assert.equal(E.validateFleet(badDir).valid, false);
});

test('random fleet generator always produces valid 17-cell non-overlapping fleets', () => {
  for (let i = 0; i < 100; i++) {
    const fleet = E.generateRandomFleet();
    const v = E.validateFleet(fleet);
    assert.equal(v.valid, true);
    assert.equal(v.cellMap.size, 17);
  }
});

test('shot resolution handles hit, miss, sunk, duplicate rejection, and 17-hit victory', () => {
  const fleet = validSampleFleet();
  const board = E.createBoard(fleet);

  // Miss
  const miss = E.resolveShot(board, 9, 9);
  assert.equal(miss.valid, true);
  assert.equal(miss.hit, false);
  assert.equal(miss.sunk, false);
  assert.equal(miss.shipId, null);

  // Duplicate rejected
  const dup = E.resolveShot(board, 9, 9);
  assert.equal(dup.valid, false);
  assert.equal(dup.reason, 'duplicate');

  // Out of bounds rejected
  assert.equal(E.resolveShot(board, -1, 0).valid, false);
  assert.equal(E.resolveShot(board, 10, 0).valid, false);

  // Sink destroyer (8,0) and (8,1)
  const d1 = E.resolveShot(board, 8, 0);
  assert.equal(d1.hit, true);
  assert.equal(d1.sunk, false);
  assert.equal(d1.shipId, null); // shipId hidden until sunk
  const d2 = E.resolveShot(board, 8, 1);
  assert.equal(d2.hit, true);
  assert.equal(d2.sunk, true);
  assert.equal(d2.shipId, 'destroyer');
  assert.equal(d2.allSunk, false);

  // Sink remaining 15 ship cells
  const remaining = [
    [0,0],[0,1],[0,2],[0,3],[0,4],
    [2,0],[2,1],[2,2],[2,3],
    [4,0],[4,1],[4,2],
    [6,0],[6,1],[6,2]
  ];
  let last = null;
  for (const [r, c] of remaining) last = E.resolveShot(board, r, c);
  assert.equal(last.allSunk, true);
  assert.equal(last.totalHits, 17);
  assert.equal(board.sunkIds.length, 5);

  // Post-game shot rejected
  const after = E.resolveShot(board, 1, 1);
  assert.equal(after.valid, false);
  assert.equal(after.reason, 'already_over');
});

test('SHA-256 Commit-Reveal & full shot-history audit catches moved ships and shot lies', () => {
  const fleet = validSampleFleet();
  const nonce = E.generateNonce();
  const roomCode = '4821';
  const matchId = 'match_test_0001';
  const role = 'guest';
  const commit = E.computeFleetCommit(roomCode, matchId, role, fleet, nonce);

  const board = E.createBoard(fleet);
  const shots = [];
  for (const [r, c] of [[9, 9], [8, 0], [8, 1], [0, 0], [1, 1]]) {
    shots.push(E.resolveShot(board, r, c));
  }

  // Honest reveal passes
  const ok = E.verifyFleetReveal({
    expectedCommit: commit, roomCode, matchId, role, ships: fleet, nonce, reportedShots: shots
  });
  assert.equal(ok.verified, true);
  assert.equal(ok.totalShotsChecked, 5);

  // Moved 1 ship by 1 cell after commit -> CAUGHT
  const movedFleet = fleet.map(s => s.id === 'destroyer' ? { ...s, c: 1 } : s);
  const caughtMove = E.verifyFleetReveal({
    expectedCommit: commit, roomCode, matchId, role, ships: movedFleet, nonce, reportedShots: shots
  });
  assert.equal(caughtMove.verified, false);
  assert.equal(caughtMove.reason, 'commit_mismatch');

  // Lying about 1 hit as miss while keeping same fleet -> CAUGHT
  const liedShots = shots.map((sh, idx) => idx === 3 ? { ...sh, hit: false } : sh);
  const caughtLie = E.verifyFleetReveal({
    expectedCommit: commit, roomCode, matchId, role, ships: fleet, nonce, reportedShots: liedShots
  });
  assert.equal(caughtLie.verified, false);
  assert.equal(caughtLie.reason, 'shot_lie');
  assert.equal(caughtLie.coord, 'A1');

  // Replaying commit under different matchId / role / roomCode -> CAUGHT
  assert.equal(E.verifyFleetCommit(commit, roomCode, 'other_match', role, fleet, nonce), false);
  assert.equal(E.verifyFleetCommit(commit, roomCode, matchId, 'host', fleet, nonce), false);
  assert.equal(E.verifyFleetCommit(commit, '9999', matchId, role, fleet, nonce), false);
});

test('AI levels 1-6 always pick legal unshot cells and never shoot the same cell twice', () => {
  for (const level of AI.LEVELS) {
    const fleet = validSampleFleet();
    const board = E.createBoard(fleet);
    const seen = new Set();
    let turns = 0;
    while (!board.allSunk && turns < 100) {
      const remSizes = E.FLEET_SPEC.filter(s => !board.sunkIds.includes(s.id)).map(s => s.size);
      const pick = AI.chooseShot(board.shots, remSizes, level);
      assert.ok(pick && E.isValidCoord(pick.r, pick.c), `L${level} invalid pick`);
      const k = E.coordKey(pick.r, pick.c);
      assert.equal(seen.has(k), false, `L${level} duplicate shot at ${k}`);
      seen.add(k);
      const res = E.resolveShot(board, pick.r, pick.c);
      assert.equal(res.valid, true);
      turns++;
    }
    assert.equal(board.allSunk, true, `L${level} failed to finish within 100 shots`);
  }

  // Evaluate helper returns valid top targets
  const ev = AI.evaluateBoard([], [5, 4, 3, 3, 2]);
  assert.ok(ev.maxProb > 0);
  assert.equal(ev.topTargets.length, 5);
});

test('spectator snapshot strictly excludes unrevealed ships while playing and reveals after finish', () => {
  const hostFleet = validSampleFleet();
  const guestFleet = E.generateRandomFleet();
  const liveSnap = E.buildSpectatorSnapshot({
    roomCode: '1234',
    matchId: 'm1',
    phase: 'battle',
    turn: 'host',
    status: 'playing',
    hostCommit: 'a'.repeat(64),
    guestCommit: 'b'.repeat(64),
    hostShots: [{ r: 0, c: 0, hit: true, sunk: false, shipId: 'carrier', sunkShip: hostFleet[0] }],
    guestShots: [],
    revealedHostFleet: hostFleet,
    revealedGuestFleet: guestFleet
  });
  assert.equal('revealedHostFleet' in liveSnap, false);
  assert.equal('revealedGuestFleet' in liveSnap, false);
  assert.equal(liveSnap.hostShots[0].shipId, null);
  assert.equal(liveSnap.hostShots[0].sunkShip, null);

  const doneSnap = E.buildSpectatorSnapshot({
    roomCode: '1234',
    matchId: 'm1',
    phase: 'finished',
    turn: 'host',
    status: 'finished',
    winner: 'host',
    revealedHostFleet: hostFleet,
    revealedGuestFleet: guestFleet
  });
  assert.equal(doneSnap.revealedHostFleet.length, 5);
  assert.equal(doneSnap.revealedGuestFleet.length, 5);
});

test('undoShot and redoShot maintain exact state symmetry across miss, hit, sunk, and victory', () => {
  const fleet = validSampleFleet();
  const board = E.createBoard(fleet);

  // Empty undo/redo rejected
  assert.equal(E.undoShot(board).valid, false);
  assert.equal(E.redoShot(board).valid, false);

  // Fire miss + sink destroyer (8,0), (8,1)
  E.resolveShot(board, 9, 9);
  E.resolveShot(board, 8, 0);
  const sunkRes = E.resolveShot(board, 8, 1);
  assert.equal(sunkRes.sunk, true);
  assert.deepEqual(board.sunkIds, ['destroyer']);
  assert.equal(board.hits, 2);

  // Undo sinking shot
  const u1 = E.undoShot(board);
  assert.equal(u1.valid, true);
  assert.equal(board.hits, 1);
  assert.equal(board.shipHits.destroyer, 1);
  assert.deepEqual(board.sunkIds, []);
  assert.equal(board.shotSet.has('8,1'), false);

  // Redo sinking shot restores exact state
  const r1 = E.redoShot(board);
  assert.equal(r1.valid, true);
  assert.equal(r1.sunk, true);
  assert.equal(r1.shipId, 'destroyer');
  assert.deepEqual(board.sunkIds, ['destroyer']);
  assert.equal(board.hits, 2);

  // Sink all remaining 15 cells to win, then undo winning shot and redo it
  const remaining = [
    [0,0],[0,1],[0,2],[0,3],[0,4],
    [2,0],[2,1],[2,2],[2,3],
    [4,0],[4,1],[4,2],
    [6,0],[6,1],[6,2]
  ];
  for (const [r, c] of remaining) E.resolveShot(board, r, c);
  assert.equal(board.allSunk, true);
  assert.equal(board.hits, 17);

  const uWin = E.undoShot(board);
  assert.equal(uWin.valid, true);
  assert.equal(board.allSunk, false);
  assert.equal(board.hits, 16);
  assert.equal(board.sunkIds.length, 4);

  const rWin = E.redoShot(board);
  assert.equal(rWin.valid, true);
  assert.equal(rWin.allSunk, true);
  assert.equal(board.allSunk, true);
  assert.equal(board.hits, 17);

  // Branching after undo clears redoStack
  E.undoShot(board);
  assert.equal(board.redoStack.length, 1);
  const alt = E.resolveShot(board, 1, 1);
  assert.equal(alt.valid, true);
  assert.equal(board.redoStack.length, 0);
  assert.equal(E.redoShot(board).valid, false);
});

test('post-undo SHA-256 reveal audit verifies active shot history accurately', () => {
  const fleet = validSampleFleet();
  const nonce = E.generateNonce();
  const roomCode = '5192';
  const matchId = 'match_undo_audit';
  const role = 'guest';
  const commit = E.computeFleetCommit(roomCode, matchId, role, fleet, nonce);

  const board = E.createBoard(fleet);
  E.resolveShot(board, 9, 9);
  E.resolveShot(board, 8, 0);
  E.resolveShot(board, 8, 1); // sunk destroyer
  // Undo two shots, then shoot elsewhere and re-sink destroyer
  assert.equal(E.undoShot(board).valid, true);
  assert.equal(E.undoShot(board).valid, true);
  E.resolveShot(board, 5, 5);
  E.resolveShot(board, 8, 1);
  E.resolveShot(board, 8, 0); // sunk destroyer in reverse order

  const audit = E.verifyFleetReveal({
    expectedCommit: commit,
    roomCode,
    matchId,
    role,
    ships: fleet,
    nonce,
    reportedShots: board.shots
  });
  assert.equal(audit.verified, true);
  assert.equal(audit.totalShotsChecked, 4);
  assert.equal(audit.totalHits, 2);
});

test('classics.js contains 12 curated puzzles (4 per category) with valid fleets, shots, and optimal bestShots', () => {
  assert.equal(CL.CATEGORIES.length, 3);
  assert.equal(CL.PUZZLES.length, 12);
  const counts = { target: 0, parity: 0, endgame: 0 };
  const seenIds = new Set();

  for (const p of CL.PUZZLES) {
    assert.ok(p.id && !seenIds.has(p.id), `duplicate or missing id: ${p.id}`);
    seenIds.add(p.id);
    assert.ok(Object.hasOwn(counts, p.category), `invalid category: ${p.category}`);
    counts[p.category]++;
    assert.ok(p.title?.en && p.title?.['zh-TW'], `missing title for ${p.id}`);
    assert.ok(p.desc?.en && p.desc?.['zh-TW'], `missing desc for ${p.id}`);

    const vf = E.validateFleet(p.ships);
    assert.equal(vf.valid, true, `${p.id} invalid fleet: ${vf.error}`);

    const board = E.createBoard(p.ships);
    for (const [r, c] of p.shots) {
      const res = E.resolveShot(board, r, c);
      assert.equal(res.valid, true, `${p.id} invalid shot (${r},${c}): ${res.reason}`);
    }
    assert.equal(board.allSunk, false, `${p.id} must not start already finished`);

    assert.ok(Array.isArray(p.bestShots) && p.bestShots.length > 0, `${p.id} missing bestShots`);
    const remSizes = E.FLEET_SPEC.filter(s => !board.sunkIds.includes(s.id)).map(s => s.size);
    const ev = AI.evaluateBoard(board.shots, remSizes);
    for (const [br, bc] of p.bestShots) {
      assert.equal(E.isValidCoord(br, bc), true, `${p.id} bestShot out of bounds`);
      assert.equal(board.shotSet.has(E.coordKey(br, bc)), false, `${p.id} bestShot already shot`);
      assert.ok(Math.abs(ev.prob[br][bc] - ev.maxProb) < 1e-6, `${p.id} bestShot (${br},${bc}) is not maxProb`);
    }
  }
  assert.deepEqual(counts, { target: 4, parity: 4, endgame: 4 });
});

test('puzzle URL codec and paste-import round-trip compact codes, URLs, and JSON cleanly', () => {
  const fleet = validSampleFleet();
  const shots = [{ r: 9, c: 9 }, { r: 8, c: 0 }, { r: 0, c: 4 }];
  const code = E.encodePuzzle(fleet, shots);
  assert.match(code, /^BS1-[0-9HV]{15}-[0-9]{6}$/);

  // Compact code round-trip
  const d1 = E.decodePuzzle(code);
  assert.equal(d1.valid, true);
  assert.equal(E.canonicalFleetString(d1.ships), E.canonicalFleetString(fleet));
  assert.deepEqual(d1.shots, shots);

  // Full ?puzzle=... URL round-trip
  const url = `https://example.org/battleship/?lang=zh-TW&puzzle=${code}`;
  const d2 = E.decodePuzzle(url);
  assert.equal(d2.valid, true);
  assert.equal(E.canonicalFleetString(d2.ships), E.canonicalFleetString(fleet));
  assert.deepEqual(d2.shots, shots);

  // JSON paste-import round-trip
  const jsonText = JSON.stringify({ ships: fleet, shots: [[9, 9], [8, 0], [0, 4]] });
  const d3 = E.decodePuzzle(jsonText);
  assert.equal(d3.valid, true);
  assert.equal(E.canonicalFleetString(d3.ships), E.canonicalFleetString(fleet));
  assert.deepEqual(d3.shots, shots);

  // Invalid inputs rejected cleanly
  assert.equal(E.decodePuzzle('').valid, false);
  assert.equal(E.decodePuzzle('not-a-valid-code').valid, false);
  assert.equal(E.decodePuzzle('BS1-00H00H40H60H80H').valid, false); // overlapping ships
  assert.equal(E.decodePuzzle('{"ships":[]}').valid, false);
});

test('2P assistMode permissions and anti-cheat zero hidden-ship leakage invariant', () => {
  // Solo & study always allowed; setup never allowed
  assert.equal(E.canUseAssist('solo', 'off', 'p1', null), true);
  assert.equal(E.canUseAssist('study', 'off', 'p1', null), true);
  assert.equal(E.canUseAssist('setup', 'both', 'p1', null), false);

  // Local 2P
  assert.equal(E.canUseAssist('local', 'off', 'p1', null), false);
  assert.equal(E.canUseAssist('local', 'both', 'p1', null), true);
  assert.equal(E.canUseAssist('local', 'both', 'p2', null), true);
  assert.equal(E.canUseAssist('local', 'p1', 'p1', null), true);
  assert.equal(E.canUseAssist('local', 'p1', 'p2', null), false);
  assert.equal(E.canUseAssist('local', 'p2', 'p1', null), false);
  assert.equal(E.canUseAssist('local', 'p2', 'p2', null), true);

  // Online P2P (host = p1, guest = p2, spectator = always false)
  assert.equal(E.canUseAssist('online', 'off', 'host', 'host'), false);
  assert.equal(E.canUseAssist('online', 'both', 'host', 'host'), true);
  assert.equal(E.canUseAssist('online', 'both', 'host', 'guest'), true);
  assert.equal(E.canUseAssist('online', 'both', 'host', 'spectator'), false);
  assert.equal(E.canUseAssist('online', 'p1', 'guest', 'host'), true);
  assert.equal(E.canUseAssist('online', 'p1', 'guest', 'guest'), false);
  assert.equal(E.canUseAssist('online', 'p2', 'host', 'guest'), true);
  assert.equal(E.canUseAssist('online', 'p2', 'host', 'host'), false);

  // CRITICAL Anti-Cheat Invariant:
  // Two distinct hidden enemy fleets that produce identical public shot outcomes
  // MUST produce bit-for-bit identical Bayesian assist heatmaps (zero hidden-ship leakage).
  const fleetA = validSampleFleet();
  const fleetB = [
    { id: 'carrier', r: 0, c: 0, dir: 'H' },     // A1-E1 (same hit at A1)
    { id: 'battleship', r: 1, c: 6, dir: 'V' },  // moved elsewhere
    { id: 'cruiser', r: 5, c: 6, dir: 'V' },     // moved elsewhere
    { id: 'submarine', r: 8, c: 5, dir: 'H' },   // moved elsewhere
    { id: 'destroyer', r: 8, c: 0, dir: 'H' }    // A9-B9 (same sunk destroyer)
  ];
  const boardA = E.createBoard(fleetA);
  const boardB = E.createBoard(fleetB);
  const probeCoords = [[9, 9], [8, 0], [8, 1], [0, 0]];
  const pubShotsA = probeCoords.map(([r, c]) => E.resolveShot(boardA, r, c));
  const pubShotsB = probeCoords.map(([r, c]) => E.resolveShot(boardB, r, c));

  const remA = E.FLEET_SPEC.filter(s => !pubShotsA.some(sh => sh.sunk && sh.shipId === s.id)).map(s => s.size);
  const remB = E.FLEET_SPEC.filter(s => !pubShotsB.some(sh => sh.sunk && sh.shipId === s.id)).map(s => s.size);
  const evA = AI.evaluateBoard(pubShotsA, remA);
  const evB = AI.evaluateBoard(pubShotsB, remB);

  assert.equal(evA.maxProb, evB.maxProb);
  assert.deepEqual(evA.topTargets, evB.topTargets);
  for (let r = 0; r < 10; r++) {
    assert.deepEqual(Array.from(evA.prob[r]), Array.from(evB.prob[r]));
  }
});
