// tideWarden: the rival diver TIDE-WARDEN SABLE, who hunts the same exit. She walks a greedy
// corridor step toward the exit on a fixed stride, her live state and distance to the diver drive the
// right rail, and her recorded depth times - one per depth - are the table the run is measured against.

import { mazeDistance } from './mazeGrid.js';

/** Sable's recorded times per depth (mm:ss), the rival-times table on the rail: one row per depth. */
export const RIVAL_TIMES = [
  { depth: 1, time: '00:52' },
  { depth: 2, time: '01:14' },
  { depth: 3, time: '02:07' },
  { depth: 4, time: '02:44' },
  { depth: 5, time: '03:21' },
];

/** Sable at her start: near the exit, hunting it, with her distance to the diver. */
export function createWarden(maze, depthIndex, extraStep = 0) {
  const start = maze.open.find((c) => c.x > maze.cols / 2 && c.x < maze.cols - 2 && c.y > 1) ?? { x: maze.exit.x - 2, y: maze.exit.y };
  return {
    name: 'SABLE',
    x: start.x,
    y: start.y,
    stride: maze.plan.wardenStride,
    // Seconds between steps: the Coral Charm adds exactly 0.4s, so she is measurably slower.
    stepSeconds: 1.1 + extraStep,
    stepClock: 0,
    state: 'HUNTING',
    lure: null,
    trail: [],
    distance: 0,
  };
}

/**
 * Advances Sable by dt seconds. `context` is { maze, diver, tide }. She steps toward her lure when one
 * is active, else toward the exit; her state word follows the gap to the diver.
 */
export function advanceWarden(warden, dt, context) {
  const { maze, diver } = context;
  warden.stepClock += dt;
  if (warden.stepClock >= warden.stepSeconds) {
    warden.stepClock = 0;
    const goal = warden.lure && warden.lure.turns > 0 ? warden.lure : maze.exit;
    if (warden.lure) warden.lure.turns--;
    if (warden.lure && warden.lure.turns <= 0) warden.lure = null;
    stepToward(warden, maze, goal);
  }
  warden.trail.push({ x: warden.x, y: warden.y });
  if (warden.trail.length > 7) warden.trail.shift();
  warden.distance = Math.abs(warden.x - diver.x) + Math.abs(warden.y - diver.y);
  warden.state = warden.distance <= 3 ? 'CLOSING' : warden.distance <= 7 ? 'STALKING' : 'HUNTING';
}

/** One greedy step: the open neighbour that shortens the path to the goal the most. */
function stepToward(warden, maze, goal) {
  const current = mazeDistance(maze, warden, goal);
  let best = null;
  let bestDist = current;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const x = warden.x + dx;
    const y = warden.y + dy;
    if (maze.isWall(x, y)) continue;
    const d = mazeDistance(maze, { x, y }, goal);
    if (d < bestDist) {
      bestDist = d;
      best = { x, y };
    }
  }
  if (best) {
    warden.x = best.x;
    warden.y = best.y;
  }
}

/** The rail's one-line live state: "TIDE-WARDEN SABLE — CLOSING, 6 steps behind". */
export function wardenLine(warden, diver, maze) {
  const gate = maze ? mazeDistance(maze, warden, maze.exit) : 0;
  const mine = maze ? mazeDistance(maze, diver, maze.exit) : 0;
  const gap = (Number.isFinite(gate) ? gate : 99) - (Number.isFinite(mine) ? mine : 99);
  const word = warden.state === 'CLOSING' ? 'CLOSING' : warden.state === 'STALKING' ? 'STALKING' : 'HUNTING';
  const n = Math.abs(gap);
  const steps = n === 1 ? 'step' : 'steps';
  const where = gap > 0 ? `${n} ${steps} behind` : gap < 0 ? `${n} ${steps} ahead` : 'at your heels';
  return `TIDE-WARDEN SABLE — ${word}, ${where}`;
}

/**
 * The rival-times table rows for the right rail: every depth, Sable's time always, and the
 * diver's own time (`mine`) for a depth this run has already cleared.
 */
export function rivalTable(activeDepth, depthStats = []) {
  return RIVAL_TIMES.map((row) => {
    const cleared = depthStats[row.depth - 1];
    return {
      ...row,
      active: row.depth === activeDepth,
      mine: cleared ? formatClock(cleared.time) : null,
    };
  });
}

function formatClock(total) {
  const m = Math.floor(total / 60);
  const s = Math.floor(total % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** A live event callout when Sable is close: the rail's one-line event. */
export function wardenEvent(warden) {
  if (warden.state === 'CLOSING') return 'TIDE TURNING · WARDEN CLOSING';
  if (warden.state === 'STALKING') return 'TIDE TURNING · WARDEN STALKING';
  return 'TIDE TURNING · WARDEN HUNTING';
}
