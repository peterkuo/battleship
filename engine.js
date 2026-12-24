'use strict';

// Pure Battleship engine + FIPS 180-4 SHA-256 Fleet Commit-Reveal & Full Shot Audit.
// Works identically in browsers (including non-HTTPS LAN / file://) and Node.js.
const BattleshipEngine = (() => {
  const GRID_SIZE = 10;
  const COL_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'];
  const FLEET_SPEC = [
    { id: 'carrier', size: 5 },
    { id: 'battleship', size: 4 },
    { id: 'cruiser', size: 3 },
    { id: 'submarine', size: 3 },
    { id: 'destroyer', size: 2 }
  ];
  const SHIP_SIZES = Object.fromEntries(FLEET_SPEC.map(s => [s.id, s.size]));
  const TOTAL_SHIP_CELLS = FLEET_SPEC.reduce((acc, s) => acc + s.size, 0); // 17

  // Compact pure-JS SHA-256 (FIPS 180-4) so Commit-Reveal works on http:// LAN and file:// too.
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ]);

  function utf8Bytes(str) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(str);
    const out = [];
    for (let i = 0; i < str.length; i++) {
      let c = str.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      else if (c >= 0xd800 && c <= 0xdbff && i + 1 < str.length) {
        const c2 = str.charCodeAt(++i);
        const cp = 0x10000 + ((c - 0xd800) << 10) + (c2 - 0xdc00);
        out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
      } else out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
    }
    return new Uint8Array(out);
  }

  function sha256Hex(message) {
    const bytes = utf8Bytes(String(message));
    const bitLen = bytes.length * 8;
    const totalLen = ((bytes.length + 9 + 63) & ~63);
    const buf = new Uint8Array(totalLen);
    buf.set(bytes);
    buf[bytes.length] = 0x80;
    const view = new DataView(buf.buffer);
    view.setUint32(totalLen - 8, Math.floor(bitLen / 0x100000000), false);
    view.setUint32(totalLen - 4, bitLen >>> 0, false);

    let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
    let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
    const w = new Uint32Array(64);

    for (let off = 0; off < totalLen; off += 64) {
      for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4, false);
      for (let i = 16; i < 64; i++) {
        const s0 = ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^ ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^ (w[i - 15] >>> 3);
        const s1 = ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^ ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }
      let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
      for (let i = 0; i < 64; i++) {
        const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
        const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0;
        d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
      h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
    }
    return [h0, h1, h2, h3, h4, h5, h6, h7].map(x => x.toString(16).padStart(8, '0')).join('');
  }

  function randomBytes(len) {
    const out = new Uint8Array(len);
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      crypto.getRandomValues(out);
    } else {
      for (let i = 0; i < len; i++) out[i] = Math.floor(Math.random() * 256);
    }
    return out;
  }

  function generateNonce() {
    return Array.from(randomBytes(16), b => b.toString(16).padStart(2, '0')).join('');
  }

  function generateMatchId() {
    return generateNonce().slice(0, 16);
  }

  function isValidCoord(r, c) {
    return Number.isInteger(r) && Number.isInteger(c) && r >= 0 && r < GRID_SIZE && c >= 0 && c < GRID_SIZE;
  }

  function coordKey(r, c) {
    return `${r},${c}`;
  }

  function formatCoord(r, c) {
    if (!isValidCoord(r, c)) return '?';
    return `${COL_LABELS[c]}${r + 1}`;
  }

  function parseCoord(str) {
    const m = /^([A-Ja-j])(10|[1-9])$/.exec(String(str || '').trim());
    if (!m) return null;
    return { r: Number(m[2]) - 1, c: COL_LABELS.indexOf(m[1].toUpperCase()) };
  }

  function getShipCells(ship) {
    if (!ship || typeof ship !== 'object') return null;
    const size = SHIP_SIZES[ship.id];
    if (!size) return null;
    if (ship.dir !== 'H' && ship.dir !== 'V') return null;
    if (!Number.isInteger(ship.r) || !Number.isInteger(ship.c)) return null;
    const cells = [];
    for (let i = 0; i < size; i++) {
      const r = ship.dir === 'V' ? ship.r + i : ship.r;
      const c = ship.dir === 'H' ? ship.c + i : ship.c;
      if (!isValidCoord(r, c)) return null;
      cells.push({ r, c });
    }
    return cells;
  }

  function canPlaceShip(placedShips, candidateShip) {
    const cells = getShipCells(candidateShip);
    if (!cells) return false;
    const occupied = new Set();
    for (const s of (placedShips || [])) {
      if (s.id === candidateShip.id) continue;
      const sc = getShipCells(s);
      if (!sc) continue;
      for (const p of sc) occupied.add(coordKey(p.r, p.c));
    }
    for (const p of cells) {
      if (occupied.has(coordKey(p.r, p.c))) return false;
    }
    return true;
  }

  function validateFleet(ships) {
    if (!Array.isArray(ships) || ships.length !== FLEET_SPEC.length) {
      return { valid: false, error: 'fleet_count' };
    }
    const seenIds = new Set();
    const cellMap = new Map();
    const normalized = [];

    for (const ship of ships) {
      if (!ship || typeof ship !== 'object' || !SHIP_SIZES[ship.id]) {
        return { valid: false, error: 'unknown_ship' };
      }
      if (seenIds.has(ship.id)) {
        return { valid: false, error: 'duplicate_ship' };
      }
      seenIds.add(ship.id);
      const cells = getShipCells(ship);
      if (!cells) {
        return { valid: false, error: 'out_of_bounds' };
      }
      for (const p of cells) {
        const k = coordKey(p.r, p.c);
        if (cellMap.has(k)) {
          return { valid: false, error: 'overlap' };
        }
        cellMap.set(k, ship.id);
      }
      normalized.push({
        id: ship.id,
        size: SHIP_SIZES[ship.id],
        r: ship.r,
        c: ship.c,
        dir: ship.dir
      });
    }

    if (seenIds.size !== FLEET_SPEC.length || cellMap.size !== TOTAL_SHIP_CELLS) {
      return { valid: false, error: 'incomplete_fleet' };
    }

    normalized.sort((a, b) =>
      FLEET_SPEC.findIndex(s => s.id === a.id) - FLEET_SPEC.findIndex(s => s.id === b.id)
    );

    return { valid: true, error: null, cellMap, fleet: normalized };
  }

  function canonicalFleetString(ships) {
    const v = validateFleet(ships);
    if (!v.valid) throw new Error('Invalid fleet: ' + v.error);
    return v.fleet.map(s => `${s.id}:${s.r},${s.c},${s.dir}`).join(';');
  }

  function generateRandomFleet(rng) {
    const rand = typeof rng === 'function' ? rng : () => {
      const b = randomBytes(4);
      const u = ((b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3]) >>> 0;
      return u / 0x100000000;
    };
    for (let attempt = 0; attempt < 200; attempt++) {
      const placed = [];
      let ok = true;
      for (const spec of FLEET_SPEC) {
        const candidates = [];
        for (const dir of ['H', 'V']) {
          const maxR = dir === 'V' ? GRID_SIZE - spec.size : GRID_SIZE - 1;
          const maxC = dir === 'H' ? GRID_SIZE - spec.size : GRID_SIZE - 1;
          for (let r = 0; r <= maxR; r++) {
            for (let c = 0; c <= maxC; c++) {
              const cand = { id: spec.id, r, c, dir };
              if (canPlaceShip(placed, cand)) candidates.push(cand);
            }
          }
        }
        if (candidates.length === 0) { ok = false; break; }
        const pick = candidates[Math.floor(rand() * candidates.length) % candidates.length];
        placed.push({ id: pick.id, size: spec.size, r: pick.r, c: pick.c, dir: pick.dir });
      }
      if (ok && validateFleet(placed).valid) return placed;
    }
    throw new Error('Failed to generate valid fleet');
  }

  function computeFleetCommit(roomCode, matchId, role, ships, nonce) {
    const canonical = canonicalFleetString(ships);
    return sha256Hex(`${String(roomCode || '')}|${String(matchId || '')}|${String(role || '')}|${canonical}|${String(nonce || '')}`);
  }

  function verifyFleetCommit(expectedCommit, roomCode, matchId, role, ships, nonce) {
    if (typeof expectedCommit !== 'string' || !/^[0-9a-f]{64}$/.test(expectedCommit)) return false;
    if (typeof nonce !== 'string' || nonce.length < 16 || nonce.length > 128) return false;
    const v = validateFleet(ships);
    if (!v.valid) return false;
    return computeFleetCommit(roomCode, matchId, role, v.fleet, nonce) === expectedCommit;
  }

  function createBoard(ships) {
    const v = validateFleet(ships);
    if (!v.valid) throw new Error('Invalid fleet: ' + v.error);
    const shipHits = {};
    for (const s of v.fleet) shipHits[s.id] = 0;
    return {
      ships: v.fleet.map(s => ({ ...s })),
      cellMap: v.cellMap,
      shipHits,
      shots: [],
      redoStack: [],
      shotSet: new Set(),
      hits: 0,
      sunkIds: [],
      allSunk: false
    };
  }

  function resolveShot(board, r, c, keepRedo) {
    if (!board || !board.cellMap) return { valid: false, reason: 'invalid_board' };
    if (board.allSunk) return { valid: false, reason: 'already_over' };
    if (!isValidCoord(r, c)) return { valid: false, reason: 'out_of_bounds' };
    const key = coordKey(r, c);
    if (board.shotSet.has(key)) return { valid: false, reason: 'duplicate' };

    if (!keepRedo && Array.isArray(board.redoStack)) board.redoStack.length = 0;

    board.shotSet.add(key);
    const shipId = board.cellMap.get(key) || null;
    const hit = shipId !== null;
    let sunk = false;
    let sunkShip = null;

    if (hit) {
      board.hits++;
      board.shipHits[shipId]++;
      if (board.shipHits[shipId] >= SHIP_SIZES[shipId]) {
        sunk = true;
        board.sunkIds.push(shipId);
        const found = board.ships.find(s => s.id === shipId);
        sunkShip = found ? { ...found } : null;
      }
      if (board.hits >= TOTAL_SHIP_CELLS) {
        board.allSunk = true;
      }
    }

    const record = {
      r,
      c,
      hit,
      sunk,
      shipId: sunk ? shipId : null,
      sunkShip: sunk ? sunkShip : null
    };
    board.shots.push(record);

    return {
      valid: true,
      r,
      c,
      hit,
      sunk,
      shipId: sunk ? shipId : null,
      sunkShip: sunk ? sunkShip : null,
      allSunk: board.allSunk,
      totalHits: board.hits
    };
  }

  function undoShot(board) {
    if (!board || !board.cellMap || !Array.isArray(board.shots)) {
      return { valid: false, reason: 'invalid_board' };
    }
    if (board.shots.length === 0) {
      return { valid: false, reason: 'no_shots' };
    }
    const last = board.shots.pop();
    const key = coordKey(last.r, last.c);
    board.shotSet.delete(key);

    if (last.hit) {
      const shipId = board.cellMap.get(key);
      board.hits = Math.max(0, board.hits - 1);
      if (shipId && board.shipHits[shipId] > 0) {
        board.shipHits[shipId]--;
      }
      if (last.sunk && shipId) {
        const idx = board.sunkIds.lastIndexOf(shipId);
        if (idx !== -1) board.sunkIds.splice(idx, 1);
      }
      board.allSunk = board.hits >= TOTAL_SHIP_CELLS;
    }

    if (!Array.isArray(board.redoStack)) board.redoStack = [];
    board.redoStack.push({ r: last.r, c: last.c });

    return {
      valid: true,
      undone: last,
      allSunk: board.allSunk,
      totalHits: board.hits
    };
  }

  function redoShot(board) {
    if (!board || !board.cellMap) {
      return { valid: false, reason: 'invalid_board' };
    }
    if (!Array.isArray(board.redoStack) || board.redoStack.length === 0) {
      return { valid: false, reason: 'no_redo' };
    }
    const next = board.redoStack.pop();
    return resolveShot(board, next.r, next.c, true);
  }

  // Full end-of-game cryptographic & shot-history audit.
  // Verifies:
  // 1) Fleet is legally valid (all 5 ships, in bounds, zero overlap, 17 cells)
  // 2) SHA-256 commitment matches pre-game hash (proves zero ship-moving)
  // 3) Every single shot result reported during the game matches the revealed fleet (proves zero lying)
  function verifyFleetReveal({ expectedCommit, roomCode, matchId, role, ships, nonce, reportedShots }) {
    const v = validateFleet(ships);
    if (!v.valid) {
      return { verified: false, reason: 'invalid_fleet', error: v.error };
    }
    if (!verifyFleetCommit(expectedCommit, roomCode, matchId, role, v.fleet, nonce)) {
      return { verified: false, reason: 'commit_mismatch' };
    }
    const shots = Array.isArray(reportedShots) ? reportedShots : [];
    const replayBoard = createBoard(v.fleet);

    for (let i = 0; i < shots.length; i++) {
      const rep = shots[i];
      if (!rep || !isValidCoord(rep.r, rep.c)) {
        return { verified: false, reason: 'invalid_shot', shotIndex: i };
      }
      const actual = resolveShot(replayBoard, rep.r, rep.c);
      if (!actual.valid) {
        return { verified: false, reason: 'shot_replay_error', shotIndex: i, error: actual.reason };
      }
      const repHit = Boolean(rep.hit);
      const repSunk = Boolean(rep.sunk);
      const repShipId = rep.shipId || null;
      if (actual.hit !== repHit) {
        return {
          verified: false,
          reason: 'shot_lie',
          shotIndex: i,
          coord: formatCoord(rep.r, rep.c),
          field: 'hit',
          reported: repHit,
          actual: actual.hit
        };
      }
      if (actual.sunk !== repSunk) {
        return {
          verified: false,
          reason: 'shot_lie',
          shotIndex: i,
          coord: formatCoord(rep.r, rep.c),
          field: 'sunk',
          reported: repSunk,
          actual: actual.sunk
        };
      }
      if (actual.sunk && repShipId !== actual.shipId) {
        return {
          verified: false,
          reason: 'shot_lie',
          shotIndex: i,
          coord: formatCoord(rep.r, rep.c),
          field: 'shipId',
          reported: repShipId,
          actual: actual.shipId
        };
      }
    }

    return {
      verified: true,
      reason: 'ok',
      commitPrefix: expectedCommit.slice(0, 12),
      totalShotsChecked: shots.length,
      totalHits: replayBoard.hits,
      allSunk: replayBoard.allSunk
    };
  }

  // Strictly sanitized snapshot for read-only spectators.
  // NEVER includes unrevealed ship coordinates or nonces while game is in progress!
  function buildSpectatorSnapshot(state) {
    const s = state || {};
    const isFinished = s.status === 'finished';
    const sanitizeShot = sh => ({
      r: sh.r,
      c: sh.c,
      hit: Boolean(sh.hit),
      sunk: Boolean(sh.sunk),
      shipId: sh.sunk ? (sh.shipId || null) : null,
      sunkShip: sh.sunk && sh.sunkShip ? {
        id: sh.sunkShip.id,
        size: SHIP_SIZES[sh.sunkShip.id],
        r: sh.sunkShip.r,
        c: sh.sunkShip.c,
        dir: sh.sunkShip.dir
      } : null
    });

    const snap = {
      type: 'spectator_sync',
      roomCode: String(s.roomCode || ''),
      matchId: String(s.matchId || ''),
      phase: String(s.phase || 'placement'),
      turn: s.turn === 'guest' ? 'guest' : 'host',
      status: isFinished ? 'finished' : 'playing',
      winner: isFinished ? (s.winner || null) : null,
      finishReason: isFinished ? (s.finishReason || null) : null,
      hostReady: Boolean(s.hostReady),
      guestReady: Boolean(s.guestReady),
      hostCommit: typeof s.hostCommit === 'string' ? s.hostCommit.slice(0, 12) : '',
      guestCommit: typeof s.guestCommit === 'string' ? s.guestCommit.slice(0, 12) : '',
      // Shots fired AT guest (by host) and shots fired AT host (by guest)
      hostShots: Array.isArray(s.hostShots) ? s.hostShots.map(sanitizeShot) : [],
      guestShots: Array.isArray(s.guestShots) ? s.guestShots.map(sanitizeShot) : [],
      hostHits: Number(s.hostHits) || 0,
      guestHits: Number(s.guestHits) || 0,
      spectatorCount: Number(s.spectatorCount) || 0
    };

    if (isFinished) {
      snap.revealedHostFleet = Array.isArray(s.revealedHostFleet)
        ? s.revealedHostFleet.map(sh => ({ id: sh.id, size: SHIP_SIZES[sh.id], r: sh.r, c: sh.c, dir: sh.dir }))
        : null;
      snap.revealedGuestFleet = Array.isArray(s.revealedGuestFleet)
        ? s.revealedGuestFleet.map(sh => ({ id: sh.id, size: SHIP_SIZES[sh.id], r: sh.r, c: sh.c, dir: sh.dir }))
        : null;
      snap.auditHost = s.auditHost ? { verified: Boolean(s.auditHost.verified), reason: s.auditHost.reason } : null;
      snap.auditGuest = s.auditGuest ? { verified: Boolean(s.auditGuest.verified), reason: s.auditGuest.reason } : null;
    }

    return snap;
  }

  // Permission helper for 2P Computer Assist (Local 2P & Online P2P).
  // Strictly controls who may view the public-information Bayesian heatmap.
  function canUseAssist(mode, assistMode, turn, p2pRole) {
    if (mode === 'solo' || mode === 'study') return true;
    if (mode === 'setup') return false;
    if (mode === 'local') {
      if (assistMode === 'both') return true;
      if (assistMode === 'p1') return turn === 'p1';
      if (assistMode === 'p2') return turn === 'p2';
      return false;
    }
    if (mode === 'online') {
      if (p2pRole === 'spectator') return false;
      if (assistMode === 'both') return true;
      if (assistMode === 'p1') return p2pRole === 'host';
      if (assistMode === 'p2') return p2pRole === 'guest';
      return false;
    }
    return false;
  }

  // Compact URL-safe puzzle & battle-record codec:
  // Format: BS1-<15-char ships>[-<2n-char shots>]
  // Ships are ordered by FLEET_SPEC, each as <r><c><H|V>.
  function encodePuzzle(ships, shots) {
    const v = validateFleet(ships);
    if (!v.valid) throw new Error('Invalid fleet: ' + v.error);
    const shipPart = v.fleet.map(s => `${s.r}${s.c}${s.dir}`).join('');
    const seen = new Set();
    const shotPairs = [];
    for (const sh of (shots || [])) {
      const r = Array.isArray(sh) ? sh[0] : sh?.r;
      const c = Array.isArray(sh) ? sh[1] : sh?.c;
      if (!isValidCoord(r, c)) continue;
      const k = coordKey(r, c);
      if (seen.has(k)) continue;
      seen.add(k);
      shotPairs.push(`${r}${c}`);
    }
    return shotPairs.length > 0 ? `BS1-${shipPart}-${shotPairs.join('')}` : `BS1-${shipPart}`;
  }

  function decodePuzzle(raw) {
    if (typeof raw !== 'string') return { valid: false, error: 'empty' };
    let text = raw.trim();
    if (!text) return { valid: false, error: 'empty' };

    // Extract ?puzzle=... from full URL or query string if pasted
    const urlMatch = /[?&]puzzle=([A-Za-z0-9_-]+)/.exec(text);
    if (urlMatch) {
      text = decodeURIComponent(urlMatch[1]);
    } else if (/^BS1-/i.test(text)) {
      text = text.split(/\s+/)[0];
    } else {
      const embedded = /\b(BS1-[0-9HV]{15}(?:-[0-9]+)?)\b/i.exec(text);
      if (embedded) text = embedded[1];
    }

    // Try compact BS1 format
    const m = /^BS1-([0-9][0-9][HV]){5}(?:-([0-9]*))?$/i.exec(text);
    if (m) {
      const upper = text.toUpperCase();
      const parts = upper.split('-');
      const shipStr = parts[1];
      const shotStr = parts[2] || '';
      if (shotStr.length % 2 !== 0) return { valid: false, error: 'bad_shots' };
      const ships = [];
      for (let i = 0; i < FLEET_SPEC.length; i++) {
        const chunk = shipStr.slice(i * 3, i * 3 + 3);
        ships.push({
          id: FLEET_SPEC[i].id,
          size: FLEET_SPEC[i].size,
          r: Number(chunk[0]),
          c: Number(chunk[1]),
          dir: chunk[2]
        });
      }
      const v = validateFleet(ships);
      if (!v.valid) return { valid: false, error: v.error };
      const shots = [];
      const seen = new Set();
      for (let i = 0; i < shotStr.length; i += 2) {
        const r = Number(shotStr[i]);
        const c = Number(shotStr[i + 1]);
        if (!isValidCoord(r, c)) return { valid: false, error: 'bad_shot_coord' };
        const k = coordKey(r, c);
        if (!seen.has(k)) {
          seen.add(k);
          shots.push({ r, c });
        }
      }
      return { valid: true, ships: v.fleet, shots };
    }

    // Try JSON format { ships: [...], shots?: [...] }
    if (text.startsWith('{')) {
      try {
        const obj = JSON.parse(text);
        if (!obj || !Array.isArray(obj.ships)) return { valid: false, error: 'bad_json' };
        const v = validateFleet(obj.ships);
        if (!v.valid) return { valid: false, error: v.error };
        const shots = [];
        const seen = new Set();
        for (const sh of (Array.isArray(obj.shots) ? obj.shots : [])) {
          const r = Array.isArray(sh) ? sh[0] : sh?.r;
          const c = Array.isArray(sh) ? sh[1] : sh?.c;
          if (!isValidCoord(r, c)) return { valid: false, error: 'bad_shot_coord' };
          const k = coordKey(r, c);
          if (!seen.has(k)) {
            seen.add(k);
            shots.push({ r, c });
          }
        }
        return { valid: true, ships: v.fleet, shots };
      } catch {
        return { valid: false, error: 'bad_json' };
      }
    }

    return { valid: false, error: 'unsupported_format' };
  }

  return {
    GRID_SIZE,
    COL_LABELS,
    FLEET_SPEC,
    SHIP_SIZES,
    TOTAL_SHIP_CELLS,
    sha256Hex,
    generateNonce,
    generateMatchId,
    isValidCoord,
    coordKey,
    formatCoord,
    parseCoord,
    getShipCells,
    canPlaceShip,
    validateFleet,
    canonicalFleetString,
    generateRandomFleet,
    computeFleetCommit,
    verifyFleetCommit,
    createBoard,
    resolveShot,
    undoShot,
    redoShot,
    verifyFleetReveal,
    buildSpectatorSnapshot,
    canUseAssist,
    encodePuzzle,
    decodePuzzle
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = BattleshipEngine;
}
