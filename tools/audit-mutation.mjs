// Isolated Targeted Mutation Testing for battleship/engine.js.
// Copies engine.js into a temporary directory, injects 12 targeted P0/P1 mutations,
// and runs the audit + unit tests against each mutant without touching production files.
import { mkdtempSync, readFileSync, writeFileSync, rmSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const projectRoot = join(import.meta.dirname, '..');
const origEngine = readFileSync(join(projectRoot, 'engine.js'), 'utf8');

const MUTATIONS = [
  {
    name: 'M1: Wrong TOTAL_SHIP_CELLS (off-by-one 16 instead of 17)',
    find: 'const TOTAL_SHIP_CELLS = FLEET_SPEC.reduce((acc, s) => acc + s.size, 0); // 17',
    replace: 'const TOTAL_SHIP_CELLS = 16;'
  },
  {
    name: 'M2: Allow ship overlap in validateFleet',
    find: 'if (cellMap.has(k)) {\n          return { valid: false, error: \'overlap\' };\n        }',
    replace: 'if (false) {\n          return { valid: false, error: \'overlap\' };\n        }'
  },
  {
    name: 'M3: Allow out-of-bounds ship in getShipCells',
    find: 'if (!isValidCoord(r, c)) return null;',
    replace: 'if (false) return null;'
  },
  {
    name: 'M4: Allow duplicate shots in resolveShot',
    find: "if (board.shotSet.has(key)) return { valid: false, reason: 'duplicate' };",
    replace: "if (false) return { valid: false, reason: 'duplicate' };"
  },
  {
    name: 'M5: Allow firing after game already over',
    find: "if (board.allSunk) return { valid: false, reason: 'already_over' };",
    replace: "if (false) return { valid: false, reason: 'already_over' };"
  },
  {
    name: 'M6: Off-by-one ship sinking (>= to >)',
    find: 'if (board.shipHits[shipId] >= SHIP_SIZES[shipId]) {',
    replace: 'if (board.shipHits[shipId] > SHIP_SIZES[shipId]) {'
  },
  {
    name: 'M7: Disable SHA-256 commit verification',
    find: 'return computeFleetCommit(roomCode, matchId, role, v.fleet, nonce) === expectedCommit;',
    replace: 'return true;'
  },
  {
    name: 'M8: Drop matchId binding in computeFleetCommit',
    find: '`${String(roomCode || \'\')}|${String(matchId || \'\')}|${String(role || \'\')}|${canonical}|${String(nonce || \'\')}`',
    replace: '`${String(roomCode || \'\')}|fixed|${String(role || \'\')}|${canonical}|${String(nonce || \'\')}`'
  },
  {
    name: 'M9: Drop role binding in computeFleetCommit',
    find: '`${String(roomCode || \'\')}|${String(matchId || \'\')}|${String(role || \'\')}|${canonical}|${String(nonce || \'\')}`',
    replace: '`${String(roomCode || \'\')}|${String(matchId || \'\')}|any|${canonical}|${String(nonce || \'\')}`'
  },
  {
    name: 'M10: Drop roomCode binding in computeFleetCommit',
    find: '`${String(roomCode || \'\')}|${String(matchId || \'\')}|${String(role || \'\')}|${canonical}|${String(nonce || \'\')}`',
    replace: '`0000|${String(matchId || \'\')}|${String(role || \'\')}|${canonical}|${String(nonce || \'\')}`'
  },
  {
    name: 'M11: Skip hit-lie verification in verifyFleetReveal',
    find: 'if (actual.hit !== repHit) {',
    replace: 'if (false) {'
  },
  {
    name: 'M12: Leak unrevealed fleets to spectators while game is in progress',
    find: 'if (isFinished) {\n      snap.revealedHostFleet',
    replace: 'if (true) {\n      snap.revealedHostFleet'
  }
];

const results = [];
let killed = 0;
let survived = 0;
let notApplicable = 0;

for (const m of MUTATIONS) {
  if (!origEngine.includes(m.find)) {
    notApplicable++;
    results.push({ name: m.name, status: 'NOT_FOUND' });
    continue;
  }
  const tmp = mkdtempSync(join(tmpdir(), 'bs-mut-'));
  try {
    cpSync(join(projectRoot, 'engine.js'), join(tmp, 'engine.js'));
    cpSync(join(projectRoot, 'ai.js'), join(tmp, 'ai.js'));
    cpSync(join(projectRoot, 'tools', 'audit-battleship.mjs'), join(tmp, 'tools', 'audit-battleship.mjs'), { recursive: true });
    cpSync(join(projectRoot, 'tests', 'battleship.test.mjs'), join(tmp, 'tests', 'battleship.test.mjs'), { recursive: true });
    writeFileSync(join(tmp, 'engine.js'), origEngine.replace(m.find, m.replace), 'utf8');

    let died = false;
    try {
      execFileSync(process.execPath, ['--test', 'tests/battleship.test.mjs'], { cwd: tmp, stdio: 'pipe', timeout: 15000 });
      execFileSync(process.execPath, ['tools/audit-battleship.mjs'], { cwd: tmp, stdio: 'pipe', timeout: 25000 });
    } catch {
      died = true;
    }
    if (died) {
      killed++;
      results.push({ name: m.name, status: 'KILLED' });
    } else {
      survived++;
      results.push({ name: m.name, status: 'SURVIVED' });
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

console.log(JSON.stringify({ total: MUTATIONS.length, killed, survived, notApplicable, results }, null, 2));
if (survived > 0 || notApplicable > 0) process.exit(1);
