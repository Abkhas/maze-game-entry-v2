// playerDiver: the pearl diver. Moves one cell at a time through open corridors (blocked by walls
// and, unless prepared, by flooded water), leaves a wake trail, faces the way it last went, senses a
// dead end two cells early, and reports a wrong turn when it steps into one.

/** A fresh diver at the maze's entrance: no trail, facing right, nothing prepared. */
export function createDiver(maze) {
  return {
    x: maze.start.x,
    y: maze.start.y,
    facing: { x: 1, y: 0 },
    wake: [],
    airPocket: false,
    ride: null,
    moves: 0,
    wrongTurns: 0,
  };
}

/**
 * Tries to move the diver one cell by (dx, dy). `context` is { maze, tide, isFlooded }.
 * Returns one of:
 *   { kind: 'moved' }            a normal step
 *   { kind: 'wrongTurn' }        a step into a dead end (the caller adds the +10 s)
 *   { kind: 'flooded' }          the corridor is underwater (the caller offers the warning)
 *   { kind: 'blocked' }          a wall
 */
export function moveDiver(diver, dx, dy, context) {
  const { maze, isFlooded } = context;
  const nx = diver.x + dx;
  const ny = diver.y + dy;
  if (maze.isWall(nx, ny)) return { kind: 'blocked' };
  if (isFlooded(nx, ny) && !diver.airPocket) return { kind: 'flooded', x: nx, y: ny };

  // An air pocket is spent only when it lets the diver cross flooded water.
  if (isFlooded(nx, ny) && diver.airPocket) diver.airPocket = false;

  diver.x = nx;
  diver.y = ny;
  diver.facing = { x: dx, y: dy };
  diver.wake.push({ x: nx, y: ny, age: 0 });
  if (diver.wake.length > 10) diver.wake.shift();
  diver.moves++;

  // A wrong turn: the cell is a dead end - never the exit gate itself.
  const atExit = nx === maze.exit.x && ny === maze.exit.y;
  if (!atExit && openExits(maze, nx, ny) <= 1) {
    diver.wrongTurns++;
    return { kind: 'wrongTurn', x: nx, y: ny };
  }
  return { kind: 'moved' };
}

/** How many open neighbours a cell has. */
export function openExits(maze, x, y) {
  let n = 0;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!maze.isWall(x + dx, y + dy)) n++;
  return n;
}

/** Ages the wake trail (it fades one entry at a time). */
export function ageWake(diver, dt) {
  for (const point of diver.wake) point.age += dt;
  diver.wake = diver.wake.filter((p) => p.age < 2.4);
}

/**
 * The dead-end warning, sensed two cells ahead: when the corridor in front of the diver leads only
 * into a dead end, this returns that dead end's cell. Null when the way stays open.
 */
export function deadEndAhead(maze, diver) {
  const fx = diver.facing.x;
  const fy = diver.facing.y;
  let x = diver.x;
  let y = diver.y;
  for (let step = 0; step < 2; step++) {
    const nx = x + fx;
    const ny = y + fy;
    if (maze.isWall(nx, ny)) return null;
    x = nx;
    y = ny;
  }
  return openExits(maze, x, y) <= 1 ? { x, y } : null;
}

/** The diver's distance in steps to the exit, the "EXIT -> n steps" label. */
export function exitSteps(distance) {
  return Number.isFinite(distance) ? distance : 99;
}
