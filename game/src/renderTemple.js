// renderTemple: draws the sunken temple itself on the canvas: teal stone walls, pale sand corridors,
// flooded cells as a hard-edged hatched pattern (never a wash), the coral exit gate with its outline
// and step label, pearls, the diver with wake and facing, the warden with her trail, the dead-end
// warning, and the fog-of-war minimap. It reads the live game state and the layout, and writes nothing
// back to the game.

import { PALETTE, FONT } from './templePalette.js';
import { LAYOUT } from './hudLayout.js';
import { isSeen, frontierCells, mappedShare } from './drownedMap.js';
import { tideHeight } from './tideCycle.js';

/** One depth's pixel geometry: the cell size that fits the maze area with its walls. */
export function mazeMetrics(maze) {
  const area = LAYOUT.maze;
  const cell = Math.floor(Math.min((area.w - 16) / maze.cols, (area.h - 62) / maze.rows));
  const w = cell * maze.cols;
  const h = cell * maze.rows;
  return {
    cell,
    x: area.x + Math.floor((area.w - w) / 2),
    y: area.y + 34 + Math.floor((area.h - 62 - h) / 2),
    w,
    h,
  };
}

export function cellCenter(metrics, x, y) {
  return { cx: metrics.x + x * metrics.cell + metrics.cell / 2, cy: metrics.y + y * metrics.cell + metrics.cell / 2 };
}

/** The full play frame: the maze panel and everything inside it. */
export function drawTemple(ctx, state) {
  const { maze, metrics } = state;
  const area = LAYOUT.maze;

  // Panel behind the maze.
  ctx.fillStyle = 'rgba(6, 30, 34, 0.92)';
  ctx.fillRect(area.x, area.y, area.w, area.h);
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.strokeRect(area.x, area.y, area.w, area.h);
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.amber;
  ctx.font = `700 12px ${FONT.ui}`;
  ctx.fillText(`${state.planName.toUpperCase()} · DEPTH ${state.depthIndex + 1}`, area.x + 8, area.y + 15);

  // Corridors first: pale sand floor, alternate tint for a woven look.
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (maze.isWall(x, y)) continue;
      const px = metrics.x + x * metrics.cell;
      const py = metrics.y + y * metrics.cell;
      ctx.fillStyle = (x + y) % 2 === 0 ? PALETTE.floor : PALETTE.floorAlt;
      ctx.fillRect(px, py, metrics.cell, metrics.cell);
      ctx.fillStyle = PALETTE.floorEdge;
      ctx.fillRect(px, py + metrics.cell - 1, metrics.cell, 1);
    }
  }

  // Flooded cells: a hard-edged hatched pattern, distinct from the dry floor.
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (maze.isWall(x, y) || !state.isFlooded(x, y)) continue;
      const px = metrics.x + x * metrics.cell;
      const py = metrics.y + y * metrics.cell;
      ctx.fillStyle = PALETTE.water;
      ctx.fillRect(px, py, metrics.cell, metrics.cell);
      // Diagonal hatch: the water's pattern, drawn inside the cell only.
      ctx.save();
      ctx.beginPath();
      ctx.rect(px, py, metrics.cell, metrics.cell);
      ctx.clip();
      ctx.strokeStyle = PALETTE.waterHatch;
      ctx.lineWidth = 2;
      for (let i = -metrics.cell; i < metrics.cell * 2; i += 7) {
        ctx.beginPath();
        ctx.moveTo(px + i, py);
        ctx.lineTo(px + i - metrics.cell, py + metrics.cell);
        ctx.stroke();
      }
      ctx.restore();
      // Hard edge: a bright rim, not a translucent wash.
      ctx.strokeStyle = PALETTE.waterEdge;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(px + 1, py + 1, metrics.cell - 2, metrics.cell - 2);
    }
  }

  // Walls: teal stone blocks with a bevel top and a dark edge.
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (!maze.isWall(x, y)) continue;
      const px = metrics.x + x * metrics.cell;
      const py = metrics.y + y * metrics.cell;
      ctx.fillStyle = PALETTE.wall;
      ctx.fillRect(px, py, metrics.cell, metrics.cell);
      ctx.fillStyle = PALETTE.wallTop;
      ctx.fillRect(px + 1, py + 1, metrics.cell - 2, 3);
      ctx.fillStyle = PALETTE.wallEdge;
      ctx.fillRect(px, py + metrics.cell - 2, metrics.cell, 2);
    }
  }

  // Named chambers: a small amber label on the chamber cell.
  ctx.font = `700 9px ${FONT.ui}`;
  for (const chamber of maze.chambers) {
    if (!isSeen(state.map, chamber.x, chamber.y)) continue;
    const { cx, cy } = cellCenter(metrics, chamber.x, chamber.y);
    ctx.fillStyle = 'rgba(255, 200, 97, 0.85)';
    ctx.textAlign = 'center';
    ctx.fillText(chamber.name.toUpperCase(), cx, cy - metrics.cell * 0.4);
  }

  // Charms: an amulet on its chamber cell, drawn only once the chamber is explored.
  const charm = state.charmPickup;
  if (charm && !charm.taken && isSeen(state.map, charm.x, charm.y)) {
    const { cx, cy } = cellCenter(metrics, charm.x, charm.y);
    const r = Math.max(3, metrics.cell * 0.2);
    const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, r * 2.6);
    glow.addColorStop(0, 'rgba(150, 255, 180, 0.8)');
    glow.addColorStop(1, 'rgba(150, 255, 180, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.green;
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r * 0.8, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r * 0.8, cy);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = PALETTE.pearl;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // Pearls: glowing dots, only on explored cells.
  for (const pearl of state.pearls) {
    if (pearl.held || pearl.spent) continue;
    if (!isSeen(state.map, pearl.x, pearl.y)) continue;
    const { cx, cy } = cellCenter(metrics, pearl.x, pearl.y);
    const r = Math.max(2.5, metrics.cell * 0.16);
    const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, r * 3);
    glow.addColorStop(0, 'rgba(188, 217, 255, 0.8)');
    glow.addColorStop(1, 'rgba(188, 217, 255, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.pearl;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // The warden: amber figure with her fading trail.
  if (state.warden) {
    for (let i = 0; i < state.warden.trail.length; i++) {
      const point = state.warden.trail[i];
      const { cx, cy } = cellCenter(metrics, point.x, point.y);
      ctx.fillStyle = `rgba(224, 118, 58, ${0.08 + i * 0.03})`;
      ctx.beginPath();
      ctx.arc(cx, cy, metrics.cell * 0.16, 0, Math.PI * 2);
      ctx.fill();
    }
    const { cx, cy } = cellCenter(metrics, state.warden.x, state.warden.y);
    ctx.fillStyle = PALETTE.warden;
    ctx.beginPath();
    ctx.moveTo(cx, cy - metrics.cell * 0.3);
    ctx.lineTo(cx + metrics.cell * 0.26, cy + metrics.cell * 0.22);
    ctx.lineTo(cx - metrics.cell * 0.26, cy + metrics.cell * 0.22);
    ctx.closePath();
    ctx.fill();
  }

  // The diver: pearl-white body, wake trail behind, a facing indicator ahead.
  const diver = state.diver;
  for (const point of diver.wake) {
    const { cx, cy } = cellCenter(metrics, point.x, point.y);
    const alpha = Math.max(0, 0.45 * (1 - point.age / 2.4));
    ctx.fillStyle = `rgba(244, 236, 216, ${alpha})`;
    ctx.beginPath();
    ctx.arc(cx, cy, metrics.cell * 0.14, 0, Math.PI * 2);
    ctx.fill();
  }
  const { cx, cy } = cellCenter(metrics, diver.x, diver.y);
  ctx.fillStyle = PALETTE.text;
  ctx.beginPath();
  ctx.arc(cx, cy, metrics.cell * 0.28, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.deep;
  ctx.beginPath();
  ctx.arc(cx, cy, metrics.cell * 0.14, 0, Math.PI * 2);
  ctx.fill();
  // Facing indicator: a short bright line out of the diver.
  ctx.strokeStyle = PALETTE.pearlGlow;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx + diver.facing.x * metrics.cell * 0.3, cy + diver.facing.y * metrics.cell * 0.3);
  ctx.lineTo(cx + diver.facing.x * metrics.cell * 0.62, cy + diver.facing.y * metrics.cell * 0.62);
  ctx.stroke();
  // A current-ride in progress: the streak from the diver to the landing cell.
  if (diver.ride) {
    const to = cellCenter(metrics, diver.ride.to.x, diver.ride.to.y);
    ctx.strokeStyle = PALETTE.waterEdge;
    ctx.lineWidth = 3;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(to.cx, to.cy);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // The exit gate: coral door, strong outline, glow, arrow label and live step count.
  const gate = cellCenter(metrics, maze.exit.x, maze.exit.y);
  const pulse = 0.6 + 0.4 * Math.sin(state.elapsed * 3);
  const gateGlow = ctx.createRadialGradient(gate.cx, gate.cy, 2, gate.cx, gate.cy, metrics.cell * 1.9);
  gateGlow.addColorStop(0, `rgba(255, 176, 138, ${0.55 * pulse})`);
  gateGlow.addColorStop(1, 'rgba(255, 176, 138, 0)');
  ctx.fillStyle = gateGlow;
  ctx.beginPath();
  ctx.arc(gate.cx, gate.cy, metrics.cell * 1.9, 0, Math.PI * 2);
  ctx.fill();
  const gw = metrics.cell * 0.72;
  ctx.fillStyle = PALETTE.exit;
  ctx.fillRect(gate.cx - gw / 2, gate.cy - gw / 2, gw, gw);
  ctx.strokeStyle = PALETTE.exitCore;
  ctx.lineWidth = 3;
  ctx.strokeRect(gate.cx - gw / 2, gate.cy - gw / 2, gw, gw);
  ctx.fillStyle = PALETTE.exitCore;
  ctx.fillRect(gate.cx - gw / 6, gate.cy - gw / 6, gw / 3, gw / 3);

  // The Drowned Sovereign: a chained figure over the last gate. Each holding seal is an amber chain
  // to the gate; a broken one hangs dark and short. The gate itself is barred while any seal holds.
  if (state.sovereign) {
    const sov = state.sovereign;
    const sealed = sov.seals > 0;
    const bx = gate.cx;
    const by = gate.cy - metrics.cell * 0.95;
    const body = metrics.cell * 0.85;
    if (sealed) {
      // A dark aura around the gate: the size of the body, not a wash over the whole page.
      const aura = ctx.createRadialGradient(gate.cx, gate.cy, 2, gate.cx, gate.cy, metrics.cell * 2.2);
      aura.addColorStop(0, 'rgba(90, 10, 20, 0.45)');
      aura.addColorStop(1, 'rgba(90, 10, 20, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(gate.cx, gate.cy, metrics.cell * 2.2, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < sov.max; i++) {
        const holds = i < sov.seals;
        const tx = gate.cx + (i - 1) * gw * 0.55;
        const ty = gate.cy + gw * 0.4;
        ctx.strokeStyle = holds ? PALETTE.amber : 'rgba(120, 40, 30, 0.8)';
        ctx.lineWidth = holds ? 3 : 4;
        ctx.setLineDash(holds ? [] : [3, 4]);
        ctx.beginPath();
        ctx.moveTo(bx, by + body * 0.5);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      // Hooded body and a three-point crown.
      ctx.fillStyle = 'rgba(18, 6, 4, 0.95)';
      ctx.beginPath();
      ctx.moveTo(bx, by - body);
      ctx.lineTo(bx + body * 0.75, by + body * 0.55);
      ctx.lineTo(bx - body * 0.75, by + body * 0.55);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = PALETTE.red;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = PALETTE.amber;
      for (const dx of [-0.45, 0, 0.45]) {
        ctx.beginPath();
        ctx.moveTo(bx + dx * body, by - body * 0.75);
        ctx.lineTo(bx + dx * body - body * 0.16, by - body * 1.15);
        ctx.lineTo(bx + dx * body + body * 0.16, by - body * 1.15);
        ctx.closePath();
        ctx.fill();
      }
      // Two eyes, so the threat reads as a body, not a shape.
      ctx.fillStyle = PALETTE.red;
      ctx.beginPath();
      ctx.arc(bx - body * 0.2, by - body * 0.1, 1.7, 0, Math.PI * 2);
      ctx.arc(bx + body * 0.2, by - body * 0.1, 1.7, 0, Math.PI * 2);
      ctx.fill();
      // Barred gate: the seal is why the exit does not take you yet.
      ctx.strokeStyle = 'rgba(255, 77, 77, 0.9)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(gate.cx - gw / 2, gate.cy - gw / 2);
      ctx.lineTo(gate.cx + gw / 2, gate.cy + gw / 2);
      ctx.moveTo(gate.cx + gw / 2, gate.cy - gw / 2);
      ctx.lineTo(gate.cx - gw / 2, gate.cy + gw / 2);
      ctx.stroke();
    }
  }

  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.exitGlow;
  ctx.font = `700 14px ${FONT.ui}`;
  ctx.fillText(`EXIT -> ${state.exitSteps} steps`, area.x + area.w - 8, area.y + 15);

  // Dead-end warning: a staged amber banner over the maze's lower edge.
  if (state.deadEnd) {
    const banner = { x: area.x + 26, y: area.y + area.h - 46, w: area.w - 52, h: 30 };
    ctx.fillStyle = 'rgba(60, 22, 10, 0.94)';
    ctx.fillRect(banner.x, banner.y, banner.w, banner.h);
    ctx.strokeStyle = PALETTE.amber;
    ctx.lineWidth = 2;
    ctx.strokeRect(banner.x, banner.y, banner.w, banner.h);
    ctx.fillStyle = PALETTE.amber;
    ctx.font = `700 14px ${FONT.ui}`;
    ctx.textAlign = 'center';
    ctx.fillText('DEAD END AHEAD — turn back, save 10s', banner.x + banner.w / 2, banner.y + 20);
  }

  // The Sovereign's banner: the live seals, their price and the dread, whenever she is near.
  if (state.bossNear && state.sovereign) {
    const banner = { x: area.x + 26, y: area.y + area.h - 46, w: area.w - 52, h: 30 };
    ctx.fillStyle = 'rgba(46, 6, 10, 0.96)';
    ctx.fillRect(banner.x, banner.y, banner.w, banner.h);
    ctx.strokeStyle = PALETTE.red;
    ctx.lineWidth = 2;
    ctx.strokeRect(banner.x, banner.y, banner.w, banner.h);
    ctx.fillStyle = PALETTE.red;
    ctx.font = `700 13px ${FONT.ui}`;
    ctx.textAlign = 'center';
    ctx.fillText(state.sovereignLineText.replace('DROWNED SOVEREIGN · ', ''), banner.x + banner.w / 2, banner.y + 19);
  }
}

/** The fog-of-war minimap inside the right rail: bright sand seen, dark water unseen, frontier dashed. */
export function drawMinimap(ctx, state, x, y, w, h) {
  const { maze, map } = state;
  const mapH = h - 24;
  const cell = Math.max(1, Math.floor(Math.min(w / maze.cols, mapH / maze.rows)));
  const mw = cell * maze.cols;
  const mh = cell * maze.rows;
  const ox = x + Math.floor((w - mw) / 2);
  const oy = y + Math.floor((mapH - mh) / 2);

  ctx.fillStyle = PALETTE.waterDeep;
  ctx.fillRect(ox, oy, mw, mh);
  for (let cy = 0; cy < maze.rows; cy++) {
    for (let cx = 0; cx < maze.cols; cx++) {
      if (maze.isWall(cx, cy)) continue;
      const px = ox + cx * cell;
      const py = oy + cy * cell;
      if (isSeen(map, cx, cy)) {
        ctx.fillStyle = PALETTE.floor;
        ctx.fillRect(px, py, cell, cell);
      } else {
        ctx.fillStyle = PALETTE.waterDeep;
        ctx.fillRect(px, py, cell, cell);
      }
    }
  }
  // Frontier: a dashed amber edge where the known map meets the unknown.
  ctx.strokeStyle = 'rgba(255, 200, 97, 0.7)';
  ctx.lineWidth = 1;
  for (const f of frontierCells(map, maze)) {
    ctx.strokeRect(ox + f.x * cell + 0.5, oy + f.y * cell + 0.5, cell - 1, cell - 1);
  }
  // Exit marker and diver marker.
  ctx.fillStyle = PALETTE.exit;
  ctx.fillRect(ox + maze.exit.x * cell, oy + maze.exit.y * cell, cell, cell);
  ctx.fillStyle = PALETTE.pearlGlow;
  ctx.fillRect(ox + state.diver.x * cell, oy + state.diver.y * cell, cell, cell);
  // A bigger MAPPED % under the map.
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.amber;
  ctx.font = `700 20px ${FONT.numbers}`;
  ctx.fillText(`MAPPED ${Math.round(mappedShare(map) * 100)}%`, ox + mw / 2, oy + mh + 18);
}

/** The tide height helper shared with the HUD gauge. */
export function currentTideHeight(tide) {
  return tideHeight(tide);
}
