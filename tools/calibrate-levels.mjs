// Headless AI Level Stability Calibration for Anti-Cheat Battleship.
// Fixed random seed, paired random legal fleet layouts (order/fleet swapped),
// measuring:
//   1. Solo fleet-sinking efficiency (avg shots, median, P95, stdDev)
//   2. Adjacent head-to-head win rates (L2 vs L1 ... L6 vs L5) + z-score
//   3. Blunder floor (0 illegal/duplicate shots, target-mode follow-up rate)
//   4. Latency (avg ms, P95 ms per shot; target P95 <= 50ms)
//
// Usage: node tools/calibrate-levels.mjs [--games=250] [--seed=20261224] [--json]
import { performance } from 'node:perf_hooks';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const E = require('../engine.js');
const AI = require('../ai.js');

const args = Object.fromEntries(
  process.argv.slice(2)
    .filter(a => a.startsWith('--'))
    .map(a => {
      const [k, v] = a.slice(2).split('=');
      return [k, v === undefined ? true : v];
    })
);

const GAMES = Math.max(200, Number(args.games) || 250);
const SEED = Number(args.seed) || 20261224;
const JSON_OUT = Boolean(args.json);

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function percentile(sortedArr, p) {
  if (sortedArr.length === 0) return 0;
  const idx = Math.min(sortedArr.length - 1, Math.floor((sortedArr.length - 1) * p));
  return sortedArr[idx];
}

function stats(values) {
  const n = values.length;
  const sorted = [...values].sort((a, b) => a - b);
  const sum = values.reduce((a, b) => a + b, 0);
  const avg = sum / n;
  const variance = values.reduce((a, b) => a + (b - avg) ** 2, 0) / n;
  return {
    n,
    avg: +avg.toFixed(2),
    std: +Math.sqrt(variance).toFixed(2),
    min: sorted[0],
    p50: percentile(sorted, 0.50),
    p95: percentile(sorted, 0.95),
    max: sorted[n - 1]
  };
}

const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];

function hasAdjacentUnknownToUnsunkHit(grid) {
  const adjSet = new Set();
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 10; c++) {
      if (grid[r][c] === 1) {
        for (const [dr, dc] of DIRS) {
          const nr = r + dr, nc = c + dc;
          if (nr >= 0 && nr < 10 && nc >= 0 && nc < 10 && grid[nr][nc] === 0) {
            adjSet.add(nr * 10 + nc);
          }
        }
      }
    }
  }
  return adjSet;
}

function playSoloGame(fleet, level, rng) {
  const board = E.createBoard(fleet);
  const seen = new Set();
  const latencies = [];
  let illegal = 0;
  let duplicate = 0;
  let targetOpportunities = 0;
  let targetAdjacentHits = 0;
  let evalMaxMatches = 0;
  let totalShots = 0;

  while (!board.allSunk && totalShots < 100) {
    const remSizes = E.FLEET_SPEC
      .filter(s => !board.sunkIds.includes(s.id))
      .map(s => s.size);

    const stateGrid = AI.buildStateGrid(board.shots);
    const adjSet = hasAdjacentUnknownToUnsunkHit(stateGrid);

    const t0 = performance.now();
    const pick = AI.chooseShot(board.shots, remSizes, level, rng);
    const dt = performance.now() - t0;
    latencies.push(dt);

    if (!pick || !E.isValidCoord(pick.r, pick.c)) {
      illegal++;
      break;
    }
    const key = E.coordKey(pick.r, pick.c);
    if (seen.has(key)) {
      duplicate++;
      break;
    }
    seen.add(key);

    if (adjSet.size > 0) {
      targetOpportunities++;
      if (adjSet.has(pick.r * 10 + pick.c)) {
        targetAdjacentHits++;
      }
    }

    if (level === 6 && totalShots < 15) {
      const ev = AI.evaluateBoard(board.shots, remSizes);
      const chosenScore = ev.prob[pick.r][pick.c];
      if (Math.abs(chosenScore - ev.maxProb) < 1e-9) evalMaxMatches++;
    }

    const res = E.resolveShot(board, pick.r, pick.c);
    if (!res.valid) {
      illegal++;
      break;
    }
    totalShots++;
  }

  return {
    shots: totalShots,
    finished: board.allSunk,
    illegal,
    duplicate,
    targetOpportunities,
    targetAdjacentHits,
    evalChecked: level === 6 ? Math.min(totalShots, 15) : 0,
    evalMaxMatches,
    latencies
  };
}

// Pre-generate paired random legal fleet layouts with fixed seed
const layoutRng = mulberry32(SEED);
const fleetPairs = [];
for (let i = 0; i < GAMES; i++) {
  fleetPairs.push({
    A: E.generateRandomFleet(layoutRng),
    B: E.generateRandomFleet(layoutRng)
  });
}

// 1. Solo Fleet-Sinking Efficiency, Blunder Floor & Latency per level
const levelResults = {};
const soloShotsByLevelA = {};
const soloShotsByLevelB = {};

for (const level of AI.LEVELS) {
  const shotsList = [];
  const allLatencies = [];
  let illegalTotal = 0;
  let duplicateTotal = 0;
  let unfinished = 0;
  let targetOpp = 0;
  let targetAdj = 0;
  let evalChecked = 0;
  let evalMatched = 0;

  soloShotsByLevelA[level] = [];
  soloShotsByLevelB[level] = [];

  for (let i = 0; i < GAMES; i++) {
    const rngA = mulberry32(SEED + level * 100003 + i * 2 + 1);
    const resA = playSoloGame(fleetPairs[i].A, level, rngA);
    soloShotsByLevelA[level].push(resA.shots);
    shotsList.push(resA.shots);
    for (const dt of resA.latencies) allLatencies.push(dt);
    illegalTotal += resA.illegal;
    duplicateTotal += resA.duplicate;
    if (!resA.finished) unfinished++;
    targetOpp += resA.targetOpportunities;
    targetAdj += resA.targetAdjacentHits;
    evalChecked += resA.evalChecked;
    evalMatched += resA.evalMaxMatches;

    const rngB = mulberry32(SEED + level * 100003 + i * 2 + 2);
    const resB = playSoloGame(fleetPairs[i].B, level, rngB);
    soloShotsByLevelB[level].push(resB.shots);
    // Keep solo stats on fleet A+B (2*GAMES layouts) for tighter variance
    shotsList.push(resB.shots);
    for (const dt of resB.latencies) allLatencies.push(dt);
    illegalTotal += resB.illegal;
    duplicateTotal += resB.duplicate;
    if (!resB.finished) unfinished++;
    targetOpp += resB.targetOpportunities;
    targetAdj += resB.targetAdjacentHits;
    evalChecked += resB.evalChecked;
    evalMatched += resB.evalMaxMatches;
  }

  allLatencies.sort((a, b) => a - b);
  const avgMs = allLatencies.reduce((a, b) => a + b, 0) / allLatencies.length;
  const p95Ms = percentile(allLatencies, 0.95);
  const maxMs = allLatencies[allLatencies.length - 1];

  levelResults[level] = {
    level,
    layouts: shotsList.length,
    shots: stats(shotsList),
    illegalShots: illegalTotal,
    duplicateShots: duplicateTotal,
    unfinished,
    targetFollowUpPct: targetOpp > 0 ? +((targetAdj / targetOpp) * 100).toFixed(2) : 100,
    evalAlignmentPct: evalChecked > 0 ? +((evalMatched / evalChecked) * 100).toFixed(2) : null,
    latencyMs: {
      avg: +avgMs.toFixed(4),
      p95: +p95Ms.toFixed(4),
      max: +maxMs.toFixed(4)
    }
  };
}

// 2. Paired Head-to-Head Adjacent Level Matches (order & fleet swapped = 2*GAMES matches per pair)
// In Battleship, shooting at opponent's fleet is independent of opponent's shots on your fleet:
//   - Game 1 (High moves first): High shoots at B, Low shoots at A. High wins iff shotsHigh(B) <= shotsLow(A).
//   - Game 2 (Low moves first, fleets swapped): Low shoots at B, High shoots at A. High wins iff shotsHigh(A) < shotsLow(B).
const h2hResults = [];
for (let idx = 1; idx < AI.LEVELS.length; idx++) {
  const low = AI.LEVELS[idx - 1];
  const high = AI.LEVELS[idx];
  let highWins = 0;
  let lowWins = 0;
  let highFirstWins = 0;
  let highSecondWins = 0;

  for (let i = 0; i < GAMES; i++) {
    // Game 1: High first (at B), Low second (at A)
    if (soloShotsByLevelB[high][i] <= soloShotsByLevelA[low][i]) {
      highWins++;
      highFirstWins++;
    } else {
      lowWins++;
    }
    // Game 2: Low first (at B), High second (at A)
    if (soloShotsByLevelA[high][i] < soloShotsByLevelB[low][i]) {
      highWins++;
      highSecondWins++;
    } else {
      lowWins++;
    }
  }

  const total = highWins + lowWins;
  const winRate = highWins / total;
  // Two-sided z-score against 50% null hypothesis
  const z = (winRate - 0.5) / Math.sqrt(0.25 / total);
  const avgDiff = +(levelResults[low].shots.avg - levelResults[high].shots.avg).toFixed(2);

  h2hResults.push({
    matchup: `L${high} vs L${low}`,
    high,
    low,
    games: total,
    highWins,
    lowWins,
    winRatePct: +(winRate * 100).toFixed(1),
    highFirstWinPct: +((highFirstWins / GAMES) * 100).toFixed(1),
    highSecondWinPct: +((highSecondWins / GAMES) * 100).toFixed(1),
    avgShotsSaved: avgDiff,
    zScore: +z.toFixed(2)
  });
}

// 3. Acceptance checks
const checks = {
  zeroIllegalOrDuplicate: AI.LEVELS.every(l =>
    levelResults[l].illegalShots === 0 &&
    levelResults[l].duplicateShots === 0 &&
    levelResults[l].unfinished === 0
  ),
  monotonicAvgShots: AI.LEVELS.slice(1).every((l, i) =>
    levelResults[l].shots.avg < levelResults[AI.LEVELS[i]].shots.avg
  ),
  adjacentWinRateMin55: h2hResults.every(h => h.winRatePct >= 55.0),
  adjacentStatSignificant: h2hResults.every(h => h.zScore >= 2.0),
  targetFollowUpHighLevels: [3, 4, 5, 6].every(l => levelResults[l].targetFollowUpPct >= 95.0),
  l6EvalAligned: levelResults[6].evalAlignmentPct === 100,
  latencyP95Under50ms: AI.LEVELS.every(l => levelResults[l].latencyMs.p95 <= 50)
};

const allPass = Object.values(checks).every(Boolean);

const report = {
  status: allPass ? 'PASS' : 'NEEDS_TUNING',
  seed: SEED,
  pairedLayouts: GAMES,
  soloLayoutsPerLevel: GAMES * 2,
  h2hGamesPerPair: GAMES * 2,
  levels: levelResults,
  headToHead: h2hResults,
  checks
};

if (JSON_OUT) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log(`\n=== Anti-Cheat Battleship AI Level Calibration (seed=${SEED}, ${GAMES * 2} layouts/level, ${GAMES * 2} paired H2H games) ===\n`);
  console.log('Level | Avg Shots |  Std | P50 | P95 | Illegal | Target Follow-up | Avg ms | P95 ms');
  console.log('------+-----------+------+-----+-----+---------+------------------+--------+-------');
  for (const l of AI.LEVELS) {
    const r = levelResults[l];
    console.log(
      `  L${l}  | ` +
      `${String(r.shots.avg.toFixed(2)).padStart(9)} | ` +
      `${String(r.shots.std.toFixed(1)).padStart(4)} | ` +
      `${String(r.shots.p50).padStart(3)} | ` +
      `${String(r.shots.p95).padStart(3)} | ` +
      `${String(r.illegalShots + r.duplicateShots).padStart(7)} | ` +
      `${String(r.targetFollowUpPct.toFixed(1) + '%').padStart(16)} | ` +
      `${String(r.latencyMs.avg.toFixed(3)).padStart(6)} | ` +
      `${String(r.latencyMs.p95.toFixed(3)).padStart(6)}`
    );
  }

  console.log('\nAdjacent Head-to-Head (Paired Fleets, Order Swapped):');
  console.log('Matchup  | High Win% | (1st / 2nd)     | Shots Saved | z-score | Status');
  console.log('---------+-----------+-----------------+-------------+---------+-------');
  for (const h of h2hResults) {
    const ok = h.winRatePct >= 55 && h.zScore >= 2.0 ? 'OK' : 'WEAK';
    console.log(
      `${h.matchup.padEnd(8)} | ` +
      `${String(h.winRatePct.toFixed(1) + '%').padStart(9)} | ` +
      `${String(h.highFirstWinPct.toFixed(1) + '% / ' + h.highSecondWinPct.toFixed(1) + '%').padStart(15)} | ` +
      `${String((h.avgShotsSaved >= 0 ? '+' : '') + h.avgShotsSaved.toFixed(2)).padStart(11)} | ` +
      `${String(h.zScore.toFixed(2)).padStart(7)} | ${ok}`
    );
  }

  console.log('\nChecks:', checks);
  console.log(`Overall: ${report.status}\n`);
}
