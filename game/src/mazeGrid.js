// mazeGrid: builds one depth's labyrinth as a cell grid (odd widths/heights), carves perfect
// corridors with an iterative depth-first walk, and records named chambers, dead ends and the
// exit cell. Pure data: no drawing, no timing. Seeded so each depth is the same maze each run.

/** Small deterministic PRNG (mulberry32): one seed in, the same maze out. */
export function seededRandom(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A depth's shape: bigger grids and more chambers as the diver goes deeper. */
export const DEPTH_PLANS = [
  { name: 'The Tide Gate', cols: 15, rows: 11, pearls: 4, chambers: 3, wardenStride: 9 },
  { name: 'The Drowned Cloister', cols: 17, rows: 13, pearls: 5, chambers: 4, wardenStride: 8 },
  { name: 'The Coral Vault', cols: 19, rows: 15, pearls: 6, chambers: 5, wardenStride: 7 },
  { name: 'The Bell Sanctum', cols: 21, rows: 17, pearls: 7, chambers: 6, wardenStride: 6 },
  { name: 'The Pearl Throne', cols: 23, rows: 19, pearls: 8, chambers: 7, wardenStride: 5 },
];

const CHAMBER_NAMES = [
  'Pale Steps', 'Coral Vault', 'Pearl Cell', 'Salt Chapel', 'Sunken Nave',
  'Amber Door', 'Kelp Gallery', 'Echo Well', 'Tide Locks', 'Drowned Altar',
  'Shell Walk', 'Lantern Hollow',
];

/**
 * One depth's maze: a grid of cells, 0 open and 1 wall, with the entrance at the left edge and
 * the coral exit gate at the right edge.
 */
export function buildMaze(depthIndex, seedBase) {
  const plan = DEPTH_PLANS[depthIndex];
  const rand = seededRandom(seedBase + depthIndex * 7919);
  const cols = plan.cols;
  const rows = plan.rows;
  const grid = new Uint8Array(cols * rows).fill(1);
  const at = (x, y) => y * cols + x;

  // Carve a perfect maze on odd cells with an iterative depth-first walk.
  const stack = [[1, 1]];
  grid[at(1, 1)] = 0;
  while (stack.length > 0) {
    const [x, y] = stack[stack.length - 1];
    const options = [];
    for (const [dx, dy] of [[0, -2], [2, 0], [0, 2], [-2, 0]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx > 0 && ny > 0 && nx < cols - 1 && ny < rows - 1 && grid[at(nx, ny)] === 1) options.push([nx, ny, dx, dy]);
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const [nx, ny, dx, dy] = options[Math.floor(rand() * options.length)];
    grid[at(x + dx / 2, y + dy / 2)] = 0;
    grid[at(nx, ny)] = 0;
    stack.push([nx, ny]);
  }

  // Entrance on the left edge, exit gate on the right edge, both on open cells.
  const entryY = 1;
  const exitY = rows - 2;
  grid[at(0, entryY)] = 0;
  grid[at(cols - 1, exitY)] = 0;
  // Make sure those edge cells connect inward.
  grid[at(1, entryY)] = 0;
  grid[at(cols - 2, exitY)] = 0;

  // A few loops: knock out inner walls so routes can branch (flooded shortcuts matter).
  const loops = 2 + depthIndex;
  for (let i = 0; i < loops; i++) {
    const x = 1 + 2 * Math.floor(rand() * ((cols - 3) / 2));
    const y = 1 + 2 * Math.floor(rand() * ((rows - 3) / 2));
    const dir = rand() < 0.5 ? [1, 0] : [0, 1];
    const wx = x + dir[0];
    const wy = y + dir[1];
    if (wx > 0 && wy > 0 && wx < cols - 1 && wy < rows - 1) grid[at(wx, wy)] = 0;
  }

  const open = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (grid[at(x, y)] === 0) open.push({ x, y });

  // Named chambers: pick distinct open cells spread over the maze and give each a name.
  const chambers = [];
  const used = new Set();
  for (let i = 0; i < plan.chambers && i < CHAMBER_NAMES.length; i++) {
    let cell = null;
    for (let tries = 0; tries < 40 && !cell; tries++) {
      const c = open[Math.floor(rand() * open.length)];
      const key = `${c.x},${c.y}`;
      if (!used.has(key) && c.x > 2 && c.x < cols - 3) {
        used.add(key);
        cell = { x: c.x, y: c.y };
      }
    }
    if (cell) chambers.push({ ...cell, name: CHAMBER_NAMES[(depthIndex * 3 + i) % CHAMBER_NAMES.length] });
  }

  // Dead ends: open cells with exactly one open neighbour (the maze's wrong turns).
  const deadEnds = [];
  for (const c of open) {
    let n = 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = c.x + dx;
      const y = c.y + dy;
      if (x >= 0 && y >= 0 && x < cols && y < rows && grid[at(x, y)] === 0) n++;
    }
    if (n === 1) deadEnds.push({ x: c.x, y: c.y });
  }

  return {
    depthIndex,
    plan,
    cols,
    rows,
    grid,
    isWall: (x, y) => x < 0 || y < 0 || x >= cols || y >= rows || grid[at(x, y)] === 1,
    start: { x: 0, y: entryY },
    exit: { x: cols - 1, y: exitY },
    chambers,
    deadEnds,
    open,
  };
}

/**
 * The shortest open-corridor path from one cell to another, as a list of { x, y } cells starting at
 * `from`: what a staged scene walks so its frame is a real run, not a painted one. Empty when cut off.
 */
export function mazePath(maze, from, to) {
  const { cols, rows } = maze;
  const prev = new Int32Array(cols * rows).fill(-2);
  const start = from.y * cols + from.x;
  const goal = to.y * cols + to.x;
  prev[start] = -1;
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const id = queue[head];
    if (id === goal) break;
    const x = id % cols;
    const y = (id - x) / cols;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const nid = ny * cols + nx;
      if (prev[nid] !== -2 || maze.isWall(nx, ny)) continue;
      prev[nid] = id;
      queue.push(nid);
    }
  }
  if (prev[goal] === -2) return [];
  const path = [];
  for (let id = goal; id !== -1; id = prev[id]) path.push({ x: id % cols, y: Math.floor(id / cols) });
  return path.reverse();
}

/** Breadth-first steps between two cells through open corridors (Infinity when cut off). */
export function mazeDistance(maze, from, to) {
  const { cols, rows } = maze;
  const dist = new Int32Array(cols * rows).fill(-1);
  const queue = [from.y * cols + from.x];
  dist[from.y * cols + from.x] = 0;
  for (let head = 0; head < queue.length; head++) {
    const id = queue[head];
    const x = id % cols;
    const y = (id - x) / cols;
    if (x === to.x && y === to.y) return dist[id];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const nid = ny * cols + nx;
      if (dist[nid] !== -1 || maze.isWall(nx, ny)) continue;
      dist[nid] = dist[id] + 1;
      queue.push(nid);
    }
  }
  return Infinity;
}
