// pearlLedger: every pearl's place, which ones the diver holds, and the run's tally. Pearls are the
// run's counter: they sit on open cells away from the start, and the ledger keeps held + spent = found
// checkable at any time (the HUD reads its numbers from here).

import { seededRandom } from './mazeGrid.js';

/** Places one depth's pearls on open cells, spread out, never on the start, exit or chamber names. */
export function placePearls(maze, depthIndex, seedBase) {
  const count = maze.plan.pearls;
  const rand = seededRandom(seedBase + depthIndex * 104729 + 17);
  const pearls = [];
  const taken = new Set([`${maze.start.x},${maze.start.y}`, `${maze.exit.x},${maze.exit.y}`]);
  for (const chamber of maze.chambers) taken.add(`${chamber.x},${chamber.y}`);
  const candidates = maze.open.filter((c) => c.x > 1 && c.x < maze.cols - 2);
  let guard = 0;
  while (pearls.length < count && guard++ < 500) {
    const c = candidates[Math.floor(rand() * candidates.length)];
    const key = `${c.x},${c.y}`;
    if (taken.has(key)) continue;
    taken.add(key);
    pearls.push({ id: pearls.length, x: c.x, y: c.y, held: false, spent: false });
  }
  return pearls;
}

/** A fresh ledger for a run: pearls found, held and spent, per depth. */
export function createLedger() {
  return { found: 0, held: 0, spent: 0, perDepth: [] };
}

/** Adds one depth's pearls to the run ledger. */
export function beginDepth(ledger, pearls) {
  ledger.perDepth.push({ pearls, found: 0, held: 0, spent: 0 });
}

/** The diver steps on a cell: collects a pearl there, if any. Returns the pearl or null. */
export function collectPearlAt(ledger, x, y) {
  const depth = ledger.perDepth[ledger.perDepth.length - 1];
  if (!depth) return null;
  for (const pearl of depth.pearls) {
    if (!pearl.held && !pearl.spent && pearl.x === x && pearl.y === y) {
      pearl.held = true;
      depth.found++;
      depth.held++;
      ledger.found++;
      ledger.held++;
      return pearl;
    }
  }
  return null;
}

/** Spends one held pearl (the bell's toll, or a rank bonus). Returns whether one was spent. */
export function spendPearl(ledger) {
  if (ledger.held <= 0) return false;
  const depth = ledger.perDepth[ledger.perDepth.length - 1];
  const pearl = depth.pearls.find((p) => p.held);
  if (!pearl) return false;
  pearl.held = false;
  pearl.spent = true;
  depth.held--;
  depth.spent++;
  ledger.held--;
  ledger.spent++;
  return true;
}

/** Rank by held pearls against the total, and by time against par: S, A, B, C, D or E. */
export function rankOf(heldPearls, pearlsTotal, timeSeconds, parSeconds) {
  const share = pearlsTotal > 0 ? heldPearls / pearlsTotal : 0;
  if (share >= 0.85 && timeSeconds <= parSeconds) return 'S';
  if (share >= 0.7 && timeSeconds <= parSeconds * 1.2) return 'A';
  if (share >= 0.5) return 'B';
  if (share >= 0.3) return 'C';
  if (share > 0) return 'D';
  return 'E';
}

/** The invariant the HUD and the finish screen show: held + spent = found. */
export function ledgerBalanced(ledger) {
  return ledger.held + ledger.spent === ledger.found;
}
