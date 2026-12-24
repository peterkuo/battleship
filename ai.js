'use strict';

// Smart Hunt/Target + Bayesian Probability-Density AI for Battleship (Levels 1-6).
// Guaranteed never to fire at the same cell twice.
const BattleshipAI = (() => {
  const GRID = 10;
  const COLS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'];
  const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];

  // Build 10x10 state grid from shot history:
  // 0 = unknown, -1 = miss, 1 = unsunk hit, 2 = sunk ship cell
  function buildStateGrid(shots) {
    const grid = Array.from({ length: GRID }, () => new Int8Array(GRID));
    const sunkCells = new Set();
    for (const sh of (shots || [])) {
      if (sh.sunk && sh.sunkShip) {
        const len = sh.sunkShip.size || 0;
        for (let i = 0; i < len; i++) {
          const r = sh.sunkShip.dir === 'V' ? sh.sunkShip.r + i : sh.sunkShip.r;
          const c = sh.sunkShip.dir === 'H' ? sh.sunkShip.c + i : sh.sunkShip.c;
          if (r >= 0 && r < GRID && c >= 0 && c < GRID) sunkCells.add(r * GRID + c);
        }
      }
    }
    for (const sh of (shots || [])) {
      if (sh.r < 0 || sh.r >= GRID || sh.c < 0 || sh.c >= GRID) continue;
      if (!sh.hit) {
        grid[sh.r][sh.c] = -1;
      } else if (sunkCells.has(sh.r * GRID + sh.c)) {
        grid[sh.r][sh.c] = 2;
      } else {
        grid[sh.r][sh.c] = 1;
      }
    }
    return grid;
  }

  function getUnknownCells(grid) {
    const out = [];
    for (let r = 0; r < GRID; r++) {
      for (let c = 0; c < GRID; c++) {
        if (grid[r][c] === 0) out.push({ r, c });
      }
    }
    return out;
  }

  function getUnsunkHits(grid) {
    const out = [];
    for (let r = 0; r < GRID; r++) {
      for (let c = 0; c < GRID; c++) {
        if (grid[r][c] === 1) out.push({ r, c });
      }
    }
    return out;
  }

  // Computes exact valid ship-placement probability density across 10x10.
  function computeProbabilityMap(shots, remainingShipSizes, useParityBonus = false) {
    const grid = buildStateGrid(shots);
    const unsunkHits = getUnsunkHits(grid);
    const sizes = (Array.isArray(remainingShipSizes) && remainingShipSizes.length > 0)
      ? remainingShipSizes
      : [5, 4, 3, 3, 2];
    const minSize = Math.min(...sizes);
    const prob = Array.from({ length: GRID }, () => new Float64Array(GRID));

    const inTargetMode = unsunkHits.length > 0;

    for (const len of sizes) {
      if (len < 1 || len > GRID) continue;
      // Horizontal placements
      for (let r = 0; r < GRID; r++) {
        for (let c = 0; c <= GRID - len; c++) {
          let blocked = false;
          let hitOverlap = 0;
          for (let k = 0; k < len; k++) {
            const v = grid[r][c + k];
            if (v === -1 || v === 2) { blocked = true; break; }
            if (v === 1) hitOverlap++;
          }
          if (blocked) continue;
          if (inTargetMode && hitOverlap === 0) continue;
          const weight = inTargetMode
            ? (hitOverlap >= 2 ? 1 + 60 * hitOverlap * hitOverlap : 1 + 15 * hitOverlap)
            : 1;
          for (let k = 0; k < len; k++) {
            if (grid[r][c + k] === 0) prob[r][c + k] += weight;
          }
        }
      }
      // Vertical placements
      for (let r = 0; r <= GRID - len; r++) {
        for (let c = 0; c < GRID; c++) {
          let blocked = false;
          let hitOverlap = 0;
          for (let k = 0; k < len; k++) {
            const v = grid[r + k][c];
            if (v === -1 || v === 2) { blocked = true; break; }
            if (v === 1) hitOverlap++;
          }
          if (blocked) continue;
          if (inTargetMode && hitOverlap === 0) continue;
          const weight = inTargetMode
            ? (hitOverlap >= 2 ? 1 + 60 * hitOverlap * hitOverlap : 1 + 15 * hitOverlap)
            : 1;
          for (let k = 0; k < len; k++) {
            if (grid[r + k][c] === 0) prob[r + k][c] += weight;
          }
        }
      }
    }

    // Fallback if target-mode hits had no valid placement (e.g., missing sunkShip metadata)
    let maxProb = 0;
    for (let r = 0; r < GRID; r++) {
      for (let c = 0; c < GRID; c++) {
        if (prob[r][c] > maxProb) maxProb = prob[r][c];
      }
    }
    if (maxProb === 0) {
      // Fall back to adjacent unknown cells of unsunk hits, or all unknown cells
      for (const h of unsunkHits) {
        for (const [dr, dc] of DIRS) {
          const nr = h.r + dr, nc = h.c + dc;
          if (nr >= 0 && nr < GRID && nc >= 0 && nc < GRID && grid[nr][nc] === 0) {
            prob[nr][nc] += 10;
          }
        }
      }
      for (let r = 0; r < GRID; r++) {
        for (let c = 0; c < GRID; c++) {
          if (grid[r][c] === 0 && prob[r][c] === 0) prob[r][c] = 1;
          if (prob[r][c] > maxProb) maxProb = prob[r][c];
        }
      }
    }

    // Checkerboard parity boost in Hunt mode when min remaining ship >= 2
    if (useParityBonus && !inTargetMode && minSize >= 2) {
      maxProb = 0;
      for (let r = 0; r < GRID; r++) {
        for (let c = 0; c < GRID; c++) {
          if (grid[r][c] === 0 && (r + c) % 2 === 0) {
            prob[r][c] *= 1.35;
          }
          if (prob[r][c] > maxProb) maxProb = prob[r][c];
        }
      }
    }

    return { prob, maxProb, grid, inTargetMode };
  }

  function pickRandom(arr, rng) {
    return arr[Math.floor(rng() * arr.length) % arr.length];
  }

  function chooseShot(shots, remainingShipSizes, level = 4, rng = Math.random) {
    const rand = typeof rng === 'function' ? rng : Math.random;
    const lvl = Math.max(1, Math.min(6, Math.floor(Number(level) || 4)));
    const grid = buildStateGrid(shots);
    const unknown = getUnknownCells(grid);
    if (unknown.length === 0) return null;

    const unsunkHits = getUnsunkHits(grid);

    // Helper: orthogonal unknown neighbors of unsunk hits
    function getAdjacentTargets() {
      const adj = [];
      const seen = new Set();
      for (const h of unsunkHits) {
        for (const [dr, dc] of DIRS) {
          const nr = h.r + dr, nc = h.c + dc;
          if (nr >= 0 && nr < GRID && nc >= 0 && nc < GRID && grid[nr][nc] === 0) {
            const k = nr * GRID + nc;
            if (!seen.has(k)) { seen.add(k); adj.push({ r: nr, c: nc }); }
          }
        }
      }
      return adj;
    }

    // Helper: line-extending unknown neighbors of aligned unsunk hits
    function getLineTargets() {
      const lineTargets = [];
      const seenLine = new Set();
      for (const h of unsunkHits) {
        const horizHit = (h.c > 0 && grid[h.r][h.c - 1] === 1) || (h.c < GRID - 1 && grid[h.r][h.c + 1] === 1);
        const vertHit = (h.r > 0 && grid[h.r - 1][h.c] === 1) || (h.r < GRID - 1 && grid[h.r + 1][h.c] === 1);
        if (horizHit) {
          for (const dc of [-1, 1]) {
            const nc = h.c + dc;
            if (nc >= 0 && nc < GRID && grid[h.r][nc] === 0 && !seenLine.has(h.r * GRID + nc)) {
              seenLine.add(h.r * GRID + nc);
              lineTargets.push({ r: h.r, c: nc });
            }
          }
        }
        if (vertHit) {
          for (const dr of [-1, 1]) {
            const nr = h.r + dr;
            if (nr >= 0 && nr < GRID && grid[nr][h.c] === 0 && !seenLine.has(nr * GRID + h.c)) {
              seenLine.add(nr * GRID + h.c);
              lineTargets.push({ r: nr, c: h.c });
            }
          }
        }
      }
      return lineTargets;
    }

    // Level 1: Novice — Random Hunt + occasional (14%) orthogonal follow-up
    if (lvl === 1) {
      if (unsunkHits.length > 0 && rand() < 0.14) {
        const adj = getAdjacentTargets();
        if (adj.length > 0) return pickRandom(adj, rand);
      }
      return pickRandom(unknown, rand);
    }

    // Level 2: Casual — Random Hunt + partial (32%) orthogonal follow-up
    if (lvl === 2) {
      if (unsunkHits.length > 0 && rand() < 0.32) {
        const adj = getAdjacentTargets();
        if (adj.length > 0) return pickRandom(adj, rand);
      }
      return pickRandom(unknown, rand);
    }

    // Level 3: Club — Random Hunt + 100% Orthogonal Target follow-up
    if (lvl === 3) {
      if (unsunkHits.length > 0) {
        const adj = getAdjacentTargets();
        if (adj.length > 0) return pickRandom(adj, rand);
      }
      return pickRandom(unknown, rand);
    }

    // Level 4: Tactical — Partial (72%) Checkerboard Parity Hunt + 100% Line-Tracking Target
    if (lvl === 4) {
      if (unsunkHits.length > 0) {
        const lineTargets = getLineTargets();
        if (lineTargets.length > 0) return pickRandom(lineTargets, rand);
        const adj = getAdjacentTargets();
        if (adj.length > 0) return pickRandom(adj, rand);
      }
      if (rand() < 0.72) {
        const parityCells = unknown.filter(p => (p.r + p.c) % 2 === 0);
        if (parityCells.length > 0) return pickRandom(parityCells, rand);
      }
      return pickRandom(unknown, rand);
    }

    // Levels 5-6: Bayesian Ship-Placement Probability Density
    const useParity = lvl >= 6;
    const { prob, inTargetMode } = computeProbabilityMap(shots, remainingShipSizes, useParity);

    // Collect candidates ranked by probability
    const ranked = unknown.map(p => ({ r: p.r, c: p.c, score: prob[p.r][p.c] }));
    ranked.sort((a, b) => b.score - a.score);

    if (lvl === 5) {
      // L5: Bayesian Target (strict max) + No-parity Bayesian Hunt (top 42% unknown cells)
      if (!inTargetMode) {
        const topN = Math.max(1, Math.ceil(ranked.length * 0.42));
        const chosen = pickRandom(ranked.slice(0, topN), rand);
        return { r: chosen.r, c: chosen.c };
      }
      const bestScore = ranked[0].score;
      const tied = ranked.filter(x => Math.abs(x.score - bestScore) < 1e-9);
      const chosen = pickRandom(tied, rand);
      return { r: chosen.r, c: chosen.c };
    }

    // L6: Strict maximum Bayesian probability + checkerboard parity (100% aligned with evaluateBoard)
    const bestScore = ranked[0].score;
    const tied = ranked.filter(x => Math.abs(x.score - bestScore) < 1e-9);
    const chosen = pickRandom(tied, rand);
    return { r: chosen.r, c: chosen.c };
  }

  function evaluateBoard(shots, remainingShipSizes) {
    const { prob, maxProb, grid, inTargetMode } = computeProbabilityMap(shots, remainingShipSizes, true);
    let totalWeight = 0;
    const cells = [];
    for (let r = 0; r < GRID; r++) {
      for (let c = 0; c < GRID; c++) {
        if (grid[r][c] === 0 && prob[r][c] > 0) {
          totalWeight += prob[r][c];
          cells.push({ r, c, coord: `${COLS[c]}${r + 1}`, score: prob[r][c] });
        }
      }
    }
    cells.sort((a, b) => b.score - a.score);
    const topTargets = cells.slice(0, 5).map(item => ({
      ...item,
      norm: maxProb > 0 ? item.score / maxProb : 0,
      pct: totalWeight > 0 ? Math.round((item.score / totalWeight) * 100) : 0
    }));
    return { prob, maxProb, inTargetMode, topTargets };
  }

  return {
    LEVELS: [1, 2, 3, 4, 5, 6],
    buildStateGrid,
    computeProbabilityMap,
    chooseShot,
    evaluateBoard
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = BattleshipAI;
}
