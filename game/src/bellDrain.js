// bellDrain: the diver's four tools and what each does to the route. The Tide Bell forces an early
// drain, pearl-lure draws the warden, air pocket lets the diver survive one flooded corridor, and
// current-ride carries the diver across flooded cells one way. Each tool has a tier per depth, a
// count, a cost in seconds and a reach, and each use is spent exactly once.

import { forceDrain, secondsUntilDrain, isFlooded } from './tideCycle.js';

/** The price label for a tool, in the unit it charges: seconds on the clock, or a use of the pocket. */
export function toolPrice(tool) {
  if (tool.cost > 0) return `+${tool.cost}s`;
  return tool.id === 'air' ? '1 use' : '0s';
}

/** The tool belt's four tools: key, id, name and what each does. Counts and costs live in TOOL_TIERS. */
export const TOOL_DEFS = [
  { key: '1', id: 'bell', name: 'Tide Bell', effect: 'force early drain' },
  { key: '2', id: 'lure', name: 'Pearl-Lure', effect: 'draw the warden' },
  { key: '3', id: 'air', name: 'Air Pocket', effect: 'survive one flooded cell' },
  { key: '4', id: 'ride', name: 'Current-Ride', effect: 'cross flooded cells, one way' },
];

/**
 * The three tiers, one per pair of depths: deeper temple, a better belt. Every number is exact and
 * the hotbar reads it live: count is uses per depth, cost is seconds added to the clock, range is
 * how far a current-ride may carry the diver.
 */
export const TOOL_TIERS = [
  {
    bell: { count: 3, cost: 0 },
    lure: { count: 2, cost: 5 },
    air: { count: 2, cost: 0 },
    ride: { count: 1, cost: 8, range: 7 },
  },
  {
    bell: { count: 4, cost: 0 },
    lure: { count: 2, cost: 4 },
    air: { count: 3, cost: 0 },
    ride: { count: 2, cost: 8, range: 9 },
  },
  {
    bell: { count: 5, cost: 0 },
    lure: { count: 3, cost: 3 },
    air: { count: 4, cost: 0 },
    ride: { count: 2, cost: 8, range: 11 },
  },
];

/** Which tier a depth runs: depths 1-2 tier I, 3-4 tier II, 5 tier III. */
export function toolTier(depthIndex) {
  return depthIndex < 2 ? 0 : depthIndex < 4 ? 1 : 2;
}

/**
 * A fresh belt for one depth: every tool at its tier, plus any charm bonus (extra bell or air
 * uses). The price label is computed from the same tier numbers the use charges.
 */
export function createBelt(depthIndex = 0, bonus = {}) {
  const tierIndex = toolTier(depthIndex);
  const tier = TOOL_TIERS[tierIndex];
  const belt = {};
  for (const tool of TOOL_DEFS) {
    const spec = tier[tool.id];
    const entry = { ...tool, ...spec, tier: tierIndex + 1, left: spec.count + (bonus[tool.id] ?? 0) };
    entry.price = toolPrice(entry);
    belt[tool.id] = entry;
  }
  return belt;
}

/**
 * Uses tool `id`. Returns what happened: { used, savedSeconds, message } or { used: false, message }.
 * `context` carries the tide, the diver, the maze and the warden, since each tool touches a different
 * part of the run.
 */
export function useTool(belt, id, context) {
  const tool = belt[id];
  if (!tool || tool.left <= 0) return { used: false, message: `No ${tool ? tool.name : 'such tool'} left` };
  const { tide, diver, maze, warden } = context;

  if (id === 'bell') {
    // Only flooded water costs time: the bell saves the wait for the drain that is already coming.
    const flooding = tide.phase >= tide.floodAt && tide.phase < 0.95;
    const saved = flooding ? secondsUntilDrain(tide) : 0;
    forceDrain(tide);
    tide.drainSaved += saved;
    tool.left--;
    return {
      used: true,
      savedSeconds: saved,
      message: flooding ? `TIDE BELL rung: drain forced, saved ${Math.round(saved)}s` : 'TIDE BELL rung: tide pushed back, next flood delayed',
    };
  }

  if (id === 'lure') {
    if (!warden) return { used: false, message: 'No warden on this depth' };
    warden.lure = { x: diver.x, y: diver.y, turns: 24 };
    tide.timer += tool.cost;
    tool.left--;
    return { used: true, savedSeconds: 0, message: `PEARL-LURE thrown: warden drawn to you, +${tool.cost}s` };
  }

  if (id === 'air') {
    diver.airPocket = true;
    tool.left--;
    return { used: true, savedSeconds: 0, message: 'AIR POCKET: one flooded cell is safe' };
  }

  if (id === 'ride') {
    const target = findRideTarget(maze, diver, (x, y) => isFlooded(tide, x, y), tool.range);
    if (!target) return { used: false, message: 'No flooded current beside you' };
    tide.timer += tool.cost;
    diver.ride = { from: { x: diver.x, y: diver.y }, to: { x: target.x, y: target.y }, dir: target.dir, t: 0 };
    tool.left--;
    return { used: true, savedSeconds: 0, message: `CURRENT-RIDE: carried through the current, +${tool.cost}s` };
  }

  return { used: false, message: 'Nothing happens' };
}

/**
 * The ride's landing: the first dry cell past the flooded run beside the diver, in whichever
 * direction carries the longest current (or the last flooded cell when the run ends at a wall).
 */
function findRideTarget(maze, diver, floodedAt, range = 7) {
  let best = null;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    let x = diver.x + dx;
    let y = diver.y + dy;
    let flooded = 0;
    let last = null;
    let landing = null;
    while (!maze.isWall(x, y) && Math.abs(x - diver.x) + Math.abs(y - diver.y) < range) {
      if (floodedAt(x, y)) {
        flooded++;
        last = { x, y };
      } else {
        if (flooded > 0) landing = { x, y };
        break;
      }
      x += dx;
      y += dy;
    }
    if (flooded > 0 && (!best || flooded > best.flooded)) {
      best = { ...(landing ?? last), flooded, dir: { x: dx, y: dy } };
    }
  }
  return best;
}
