// shots: the five staged scenes behind ?shot=cover|escalation|proof|clear|finish&seed=4. Each scene drives
// the game's own handlers - the same move, tool and frame update the player's input uses - on the
// seeded mazes, so a frame is what a real run of that seed looks like at that moment: same maze,
// same fog, same clock, same counters. Nothing is painted on: every number comes from the run.

import { mazePath, mazeDistance } from './mazeGrid.js';
import { deadEndAhead } from './playerDiver.js';
import { mappedShare, isSeen } from './drownedMap.js';
import { secondsUntilDrain } from './tideCycle.js';

const STEP = 0.1; // one frame of reading time
const MOVE_TICK = 0.05; // the time one move takes, so the tide and Sable advance with the diver
const GUARD = 4000;

function dirOf(from, to) {
  if (to.x > from.x) return [1, 0];
  if (to.x < from.x) return [-1, 0];
  if (to.y > from.y) return [0, 1];
  return [0, -1];
}

function flooding(game) {
  return game.tide.phase >= game.tide.floodAt && game.tide.phase < 0.95;
}

function tickUntil(h, predicate, limit = 600) {
  let waited = 0;
  while (!predicate() && waited < limit) {
    h.tick(STEP);
    waited += STEP;
  }
  return waited;
}

/** Wait for the tide to turn over: every corridor open, the flood a half-cycle away. */
function settleDry(h) {
  tickUntil(h, () => h.game.tide.phase < 0.1, 60);
}

/** Let the last warning expire, so the frame shows the scene and not a stale flash. */
function clearWarn(h) {
  let guard = 0;
  while (h.game.warn && guard++ < 100) h.tick(STEP);
}

/** One cell, on foot: move, and when the water is in the way wait for the drain and try again. */
function stepTo(h, cell) {
  const { game } = h;
  for (let guard = 0; guard < GUARD; guard++) {
    if (game.diver.x === cell.x && game.diver.y === cell.y) return true;
    if (Math.abs(cell.x - game.diver.x) + Math.abs(cell.y - game.diver.y) !== 1) return walkTo(h, cell);
    const before = { x: game.diver.x, y: game.diver.y };
    h.move(dirOf(before, cell));
    if (game.diver.x !== before.x || game.diver.y !== before.y) {
      h.tick(MOVE_TICK);
      continue;
    }
    h.tick(STEP);
  }
  return false;
}

/** The shortest open path to a cell, walked cell by cell. Stops when a step reaches the exit. */
function walkTo(h, cell) {
  const path = mazePath(h.game.maze, h.game.diver, cell);
  for (let i = 1; i < path.length; i++) {
    if (!stepTo(h, path[i])) return false;
    if (h.game.mode !== 'play') return true;
  }
  return true;
}

/** Explore toward the nearest unseen cell until the map shows `share` of the open cells. */
function survey(h, share) {
  const { game } = h;
  for (let guard = 0; guard < 200 && mappedShare(game.map) < share && game.mode === 'play'; guard++) {
    let target = null;
    let best = Infinity;
    for (const cell of game.maze.open) {
      if (isSeen(game.map, cell.x, cell.y)) continue;
      if (cell.x === game.maze.exit.x && cell.y === game.maze.exit.y) continue;
      const dist = Math.abs(cell.x - game.diver.x) + Math.abs(cell.y - game.diver.y);
      if (dist < best) {
        best = dist;
        target = cell;
      }
    }
    if (!target) break;
    walkTo(h, target);
  }
}

/** The nearest dead end: walking into it is a real wrong turn, charged +10 s. */
function takeWrongTurn(h) {
  const { game } = h;
  let best = null;
  for (const cell of game.maze.deadEnds) {
    const dist = mazeDistance(game.maze, game.diver, cell);
    if (!best || dist < best.dist) best = { cell, dist };
  }
  if (!best) return false;
  walkTo(h, best.cell);
  return true;
}

/**
 * Stand two cells from a dead end facing it, so the dead-end warning is the real one: approach a
 * cell `c`, step into it along `f`, and `c + f`, `c + 2f` are open with `c + 2f` a dead end.
 */
function stageDeadEndFacing(h) {
  const { game } = h;
  const maze = game.maze;
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  let best = null;
  for (const dead of maze.deadEnds) {
    for (const [fx, fy] of dirs) {
      const mouth = { x: dead.x - fx, y: dead.y - fy };
      const stand = { x: dead.x - 2 * fx, y: dead.y - 2 * fy };
      const approach = { x: stand.x - fx, y: stand.y - fy };
      if (maze.isWall(mouth.x, mouth.y) || maze.isWall(stand.x, stand.y) || maze.isWall(approach.x, approach.y)) continue;
      const dist = mazeDistance(maze, game.diver, approach);
      if (!Number.isFinite(dist)) continue;
      if (!best || dist < best.dist) best = { dead, f: { x: fx, y: fy }, stand, approach, dist };
    }
  }
  if (!best) return false;
  walkTo(h, best.approach);
  stepTo(h, best.stand);
  return deadEndAhead(maze, game.diver) !== null;
}

/** The cover: depth 3, half the map charted, a charm won, the tide coming in and the bell priced. */
function coverScene(h) {
  h.enterDepth(2);
  settleDry(h);
  survey(h, 0.55);
  const charm = h.game.charmPickup;
  if (charm && !charm.taken) walkTo(h, charm);
  tickUntil(h, () => flooding(h.game) && secondsUntilDrain(h.game.tide) > 5, 80);
  clearWarn(h);
}

/**
 * The boss: depth 5, one seal paid at the gate, the Sovereign's banner live with the dread on. Every
 * step is the real run: the seal costs the same two pearls the player pays, the push-back is the gate's.
 */
function bossScene(h) {
  h.enterDepth(4);
  settleDry(h);
  survey(h, 0.5);
  paySeal(h);
  h.tick(STEP);
  clearWarn(h);
}

/** Pays exactly one seal: gather a pearl when short, then take the single step onto the gate. */
function paySeal(h) {
  const { game } = h;
  if (!game.sovereign || game.sovereign.seals <= 0) return false;
  if (game.ledger.held < game.sovereign.toll) {
    const pearl = game.pearls.find((p) => !p.held && !p.spent);
    if (!pearl) return false;
    walkTo(h, pearl);
  }
  if (game.ledger.held < game.sovereign.toll) return false;
  const path = mazePath(game.maze, game.diver, game.maze.exit);
  if (path.length < 2) return false;
  walkTo(h, path[path.length - 2]);
  const before = { x: game.diver.x, y: game.diver.y };
  if (Math.abs(before.x - game.maze.exit.x) + Math.abs(before.y - game.maze.exit.y) !== 1) return false;
  h.move(dirOf(before, game.maze.exit));
  h.tick(MOVE_TICK);
  return true;
}

/** Escalation: depth 5, the map two thirds inked, a dead end ahead, the tide flooding. */
function escalationScene(h) {
  h.enterDepth(4);
  settleDry(h);
  survey(h, 0.7);
  stageDeadEndFacing(h);
  tickUntil(h, () => flooding(h.game) && secondsUntilDrain(h.game.tide) > 5, 80);
  clearWarn(h);
}

/** The proof: a wrong turn charged ten, two bells forcing real drains, the net live. */
function proofScene(h) {
  h.enterDepth(2);
  settleDry(h);
  survey(h, 0.35);
  takeWrongTurn(h);
  clearWarn(h);
  tickUntil(h, () => flooding(h.game), 80);
  h.tool('1');
  tickUntil(h, () => flooding(h.game), 200);
  h.tool('1');
  h.tick(STEP); // one frame: the overlay's net reads the saved drains minus the penalty
}

/** The depth-clear screen: depth 1 walked to the exit, the stats and the Sable comparison stamped. */
function clearScene(h) {
  h.enterDepth(0);
  settleDry(h);
  h.tick(14);
  survey(h, 0.5);
  if (h.game.mode === 'play') walkTo(h, h.game.maze.exit);
}

/** The finish: five depths mapped and walked, the Sovereign paid, the recap written, the rank stamped. */
function finishScene(h) {
  h.enterDepth(0);
  for (let depth = 0; depth < 5; depth++) {
    settleDry(h);
    h.tick(2 + depth * 3); // reading time at the entrance
    survey(h, depth === 4 ? 0.9 : 0.75);
    // Walk to the depth's charm when one is still out there, so the finish sheet shows all three.
    if (h.game.charmPickup && !h.game.charmPickup.taken && h.game.mode === 'play') walkTo(h, h.game.charmPickup);
    if (depth === 4) {
      // The last gate takes three seals: each one is the real toll step, then walk back in.
      for (let seal = 0; seal < 4 && h.game.mode === 'play'; seal++) {
        if (!paySeal(h)) break;
      }
      if (h.game.mode === 'play') walkTo(h, h.game.maze.exit);
    } else if (h.game.mode === 'play') {
      walkTo(h, h.game.maze.exit);
    }
    if (h.game.mode === 'clear') h.advance();
  }
}

const SCENES = {
  cover: coverScene,
  escalation: escalationScene,
  proof: proofScene,
  clear: clearScene,
  boss: bossScene,
  finish: finishScene,
};

/** Stage the scene a shot name describes; unknown names show the cover. */
export function stageShot(name, h) {
  const scene = SCENES[name] ?? coverScene;
  scene(h);
}
