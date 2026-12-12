// drownedMap: the fog-of-war map that fills as the diver explores. Explored cells read as bright
// sand, unexplored cells as dark deep water, and the MAPPED % it reports is exactly the share of
// open cells the diver has seen (the HUD's number and the finish screen's both come from here).

/** A fresh map for one depth: every cell unseen, the diver's start already explored. */
export function createMap(maze) {
  const map = {
    seen: new Uint8Array(maze.cols * maze.rows),
    cols: maze.cols,
    rows: maze.rows,
    explored: 0,
    openTotal: maze.open.length,
    radius: 2,
  };
  revealAround(map, maze, maze.start.x, maze.start.y);
  return map;
}

/** Marks the cells within the diver's lantern radius as explored; returns how many were new. */
export function revealAround(map, maze, x, y) {
  let added = 0;
  for (let dy = -map.radius; dy <= map.radius; dy++) {
    for (let dx = -map.radius; dx <= map.radius; dx++) {
      if (Math.abs(dx) + Math.abs(dy) > map.radius + 1) continue;
      const cx = x + dx;
      const cy = y + dy;
      if (cx < 0 || cy < 0 || cx >= maze.cols || cy >= maze.rows) continue;
      if (maze.isWall(cx, cy)) continue;
      const id = cy * maze.cols + cx;
      if (!map.seen[id]) {
        map.seen[id] = 1;
        added++;
      }
    }
  }
  map.explored += added;
  return added;
}

/** Whether the map shows a cell. */
export function isSeen(map, x, y) {
  if (x < 0 || y < 0 || x >= map.cols || y >= map.rows) return false;
  return map.seen[y * map.cols + x] === 1;
}

/** The share of open cells explored, 0..1 (the HUD's MAPPED %). */
export function mappedShare(map) {
  return map.openTotal === 0 ? 0 : map.explored / map.openTotal;
}

/** The frontier: seen open cells that touch an unseen open cell (drawn as a dashed edge). */
export function frontierCells(map, maze) {
  const cells = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (maze.isWall(x, y) || !isSeen(map, x, y)) continue;
      let edge = false;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < maze.cols && ny < maze.rows && !maze.isWall(nx, ny) && !isSeen(map, nx, ny)) edge = true;
      }
      if (edge) cells.push({ x, y });
    }
  }
  return cells;
}
