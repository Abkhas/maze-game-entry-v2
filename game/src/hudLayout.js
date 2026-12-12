// hudLayout: the whole scoreboard around the maze, drawn on a 1024x640 canvas: the top bar with the
// objective and the big HUD numbers, the left rail with the live decision and its priced options, the
// right rail with the fog map, the rival warden and her times, the numbered tool hotbar, the footer spec
// strip and the rule panel, plus the proof overlay and the title, depth-clear and finish screens. Every
// number drawn here comes from the game state snapshot main.js builds; nothing is invented. The HUD is
// a fixed 1024x640 canvas that the page scales down, so every label stays legible at 768x480.

import { PALETTE, FONT } from './templePalette.js';

/** The fixed frame: one layout for every screen, so the contact sheet always reads the same way. */
export const LAYOUT = {
  width: 1024,
  height: 640,
  top: { x: 0, y: 0, w: 1024, h: 74 },
  left: { x: 10, y: 82, w: 208, h: 466 },
  maze: { x: 226, y: 82, w: 572, h: 466 },
  right: { x: 806, y: 82, w: 208, h: 466 },
  hotbar: { x: 10, y: 556, w: 1002, h: 40 },
  spec: { x: 10, y: 602, w: 1004, h: 28 },
};

/** The hotbar slot rectangles, shared by the drawing and the mouse hit test. */
export const HOTBAR_SLOTS = [0, 1, 2, 3].map((i) => ({
  x: LAYOUT.hotbar.x + i * 252,
  y: LAYOUT.hotbar.y,
  w: 246,
  h: LAYOUT.hotbar.h,
}));

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, box, title) {
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, box.x, box.y, box.w, box.h, 6);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1;
  ctx.stroke();
  if (title) {
    ctx.fillStyle = PALETTE.amber;
    ctx.font = `700 12px ${FONT.ui}`;
    ctx.textAlign = 'left';
    ctx.fillText(title, box.x + 10, box.y + 16);
  }
}

function wrapText(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function stat(ctx, x, y, label, value, color) {
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.textMuted;
  ctx.font = `700 11px ${FONT.ui}`;
  ctx.fillText(label, x, y);
  ctx.fillStyle = color ?? PALETTE.text;
  ctx.font = `700 22px ${FONT.numbers}`;
  ctx.fillText(value, x, y + 24);
}

/** The top bar: objective line, the four big HUD numbers and the tide gauge. */
export function drawTopBar(ctx, s) {
  const top = LAYOUT.top;
  ctx.fillStyle = '#05201f';
  ctx.fillRect(top.x, top.y, top.w, top.h);
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.beginPath();
  ctx.moveTo(0, top.h - 1);
  ctx.lineTo(top.w, top.h - 1);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.amber;
  ctx.font = `700 18px ${FONT.ui}`;
  ctx.fillText(`DEPTH ${s.depthIndex + 1}/${s.depthCount} · ${s.planName.toUpperCase()}`, 14, 24);
  ctx.fillStyle = PALETTE.textMuted;
  ctx.font = `12px ${FONT.ui}`;
  // The second line is the live breadth: the charms won so far, or the objective before any.
  ctx.fillText(
    s.charms.length ? `CHARMS ${s.charmCount}/${s.charmTotal} · ${s.charms.join(' · ')}` : 'Reach the coral EXIT gate · gather pearls · beat the tide',
    14,
    44,
  );

  stat(ctx, 430, 14, 'TIMER', s.timeText, PALETTE.text);
  stat(ctx, 540, 14, 'MOVES', String(s.moves), PALETTE.text);
  stat(ctx, 650, 14, 'PEARLS', String(s.pearlsHeld), PALETTE.pearl);
  stat(ctx, 760, 14, 'DEPTH', `${s.depthIndex + 1}/${s.depthCount}`, PALETTE.amber);

  // Tide gauge: a hard-edged bar with the flood height and the next turn named.
  ctx.textAlign = 'right';
  ctx.fillStyle = s.tideFlooding ? PALETTE.waterEdge : PALETTE.green;
  ctx.font = `700 12px ${FONT.ui}`;
  ctx.fillText(s.tideText, 1010, 26);

  const gx = 430;
  const gy = 52;
  const gw = 580;
  const gh = 10;
  ctx.fillStyle = '#0a2a30';
  roundRect(ctx, gx, gy, gw, gh, 4);
  ctx.fill();
  const fill = Math.max(2, Math.round(gw * s.tideHeight));
  ctx.fillStyle = s.tideFlooding ? PALETTE.waterEdge : PALETTE.amber;
  roundRect(ctx, gx, gy, fill, gh, 4);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdgeBright;
  ctx.lineWidth = 1;
  roundRect(ctx, gx, gy, gw, gh, 4);
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.textMuted;
  ctx.font = `700 10px ${FONT.ui}`;
  ctx.fillText('TIDE', gx - 38, gy + 9);
}

/** The left rail: the live decision, its numbered priced options and the rule panel. */
export function drawLeftRail(ctx, s) {
  const rail = LAYOUT.left;

  // Headline decision: one line with a number and its loss.
  const headlineBox = { x: rail.x, y: rail.y, w: rail.w, h: 96 };
  panel(ctx, headlineBox, 'DECISION');
  ctx.fillStyle = PALETTE.text;
  ctx.font = `700 14px ${FONT.ui}`;
  ctx.textAlign = 'left';
  const lines = wrapText(ctx, s.decision.headline, rail.w - 20);
  lines.slice(0, 4).forEach((line, i) => ctx.fillText(line, rail.x + 10, rail.y + 33 + i * 16));

  // Priced options 1-4: payoff and loss, count left, safe one marked. The counts and the seconds
  // are the belt's live numbers, so an option never claims a price the tool no longer charges.
  const optBox = { x: rail.x, y: rail.y + 102, w: rail.w, h: 200 };
  panel(ctx, optBox, 'PRICED OPTIONS');
  const options = s.decision.options;
  options.forEach((opt, i) => {
    const y = optBox.y + 30 + i * 40;
    const spent = opt.left <= 0;
    ctx.textAlign = 'left';
    ctx.fillStyle = spent ? PALETTE.textDim : opt.safe ? PALETTE.safe : PALETTE.text;
    ctx.font = `700 13px ${FONT.ui}`;
    ctx.fillText(`${i + 1}  ${opt.name}${opt.safe ? '  SAFE' : ''}`, rail.x + 10, y);
    // Count and price share the name line, so the description below never runs under them.
    ctx.textAlign = 'right';
    ctx.fillStyle = spent ? PALETTE.textDim : PALETTE.pearl;
    ctx.font = `700 11px ${FONT.numbers}`;
    ctx.fillText(`x${opt.left}`, rail.x + rail.w - 10, y);
    ctx.fillStyle = spent ? PALETTE.textDim : opt.cost > 0 ? PALETTE.red : PALETTE.green;
    ctx.fillText(opt.price, rail.x + rail.w - 34, y);
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.textMuted;
    ctx.font = `12px ${FONT.ui}`;
    const line = wrapText(ctx, opt.line, rail.w - 80);
    line.slice(0, 2).forEach((text, li) => ctx.fillText(text, rail.x + 18, y + 15 + li * 12));
  });

  // Rule panel: the loop at a glance.
  const ruleBox = { x: rail.x, y: rail.y + 308, w: rail.w, h: 158 };
  panel(ctx, ruleBox, 'RULE');
  const rules = [
    'TIDE floods low corridors,',
    'then drains them on its turn.',
    'BELL (1) forces the drain early.',
    'WRONG TURN +10s: the tide rises.',
    'MAP fills in as you explore.',
    'PEARLS are the run counter.',
  ];
  if (s.bossSealed) rules.push('SOVEREIGN: 2 pearls a seal.');
  ctx.font = `13px ${FONT.ui}`;
  ctx.fillStyle = PALETTE.textMuted;
  const spacing = rules.length > 6 ? 19 : 20;
  rules.forEach((line, i) => ctx.fillText(line, rail.x + 10, ruleBox.y + 33 + i * spacing));
}

/** The right rail: the fog map, the rival warden, her times and the live event line. */
export function drawRightRail(ctx, s, drawMap) {
  const rail = LAYOUT.right;
  const mapBox = { x: rail.x, y: rail.y, w: rail.w, h: 190 };
  panel(ctx, mapBox, `FOG MAP`);
  drawMap(ctx, mapBox.x + 4, mapBox.y + 20, mapBox.w - 8, mapBox.h - 44);

  // Sable's live state, wrapped to two short lines under the map.
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.warden;
  ctx.font = `700 13px ${FONT.ui}`;
  const wardenLines = wrapText(ctx, s.wardenLineText, rail.w);
  wardenLines.slice(0, 2).forEach((line, i) => ctx.fillText(line, rail.x, rail.y + 205 + i * 14));

  // The rival table: one row per depth, all five always listed, so the breadth of the temple is
  // legible at a glance. The row of the depth being dived is lit; depths already cleared show the
  // diver's own time beside Sable's, and the ones ahead show only hers.
  const tableBox = { x: rail.x, y: rail.y + 232, w: rail.w, h: 92 };
  panel(ctx, tableBox, 'RIVAL TIMES  ·  YOU / SABLE');
  s.rivalRows.forEach((row, i) => {
    const y = tableBox.y + 30 + i * 12;
    ctx.fillStyle = row.active ? PALETTE.amber : row.mine ? PALETTE.pearl : PALETTE.textMuted;
    ctx.font = `${row.active ? 700 : 400} 10px ${FONT.numbers}`;
    ctx.textAlign = 'left';
    ctx.fillText(`D${row.depth}`, rail.x + 10, y);
    ctx.fillText(row.mine ?? '--:--', rail.x + 40, y);
    ctx.textAlign = 'right';
    ctx.fillText(row.time, rail.x + rail.w - 10, y);
  });
  ctx.textAlign = 'left';

  // The event panel: the live warning first (a wrong turn, a flooded corridor, a pearl), else
  // Sable's state and the last tool message. Two short lines, wrapped to the rail.
  const eventBox = { x: rail.x, y: rail.y + 330, w: rail.w, h: 40 };
  panel(ctx, eventBox, 'EVENT');
  const eventLine = s.warn ? s.warn.text : s.eventText;
  ctx.fillStyle = s.warn && s.warn.kind === 'red' ? PALETTE.red : s.warn ? PALETTE.amber : PALETTE.warden;
  ctx.font = `700 12px ${FONT.ui}`;
  wrapText(ctx, eventLine, rail.w - 20).slice(0, 2).forEach((line, i) => ctx.fillText(line, rail.x + 10, eventBox.y + 28 + i * 13));

  const ledgerBox = { x: rail.x, y: rail.y + 376, w: rail.w, h: 90 };
  panel(ctx, ledgerBox, 'PEARL LEDGER');
  ctx.fillStyle = PALETTE.pearl;
  ctx.font = `700 13px ${FONT.numbers}`;
  ctx.fillText(`PEARLS  ${s.pearlsFound} found / ${s.pearlsTotal}`, rail.x + 10, ledgerBox.y + 34);
  ctx.fillStyle = PALETTE.textMuted;
  ctx.font = `12px ${FONT.numbers}`;
  ctx.fillText(`held ${s.pearlsHeld} · spent ${s.pearlsSpent}`, rail.x + 10, ledgerBox.y + 52);
  ctx.fillStyle = PALETTE.green;
  ctx.fillText(`this depth: ${s.depthPearls}/${s.depthPearlsTotal}`, rail.x + 10, ledgerBox.y + 70);
  ctx.fillStyle = PALETTE.textMuted;
  ctx.font = `12px ${FONT.ui}`;
  ctx.fillText(`EXIT ${s.exitSteps} steps`, rail.x + 10, ledgerBox.y + 90);
}

/** The numbered tool hotbar: key, name, count and cost for each of the four tools. */
export function drawHotbar(ctx, s) {
  const tools = [s.belt.bell, s.belt.lure, s.belt.air, s.belt.ride];
  tools.forEach((tool, i) => {
    const slot = HOTBAR_SLOTS[i];
    const empty = tool.left <= 0;
    ctx.fillStyle = empty ? 'rgba(6,30,34,0.45)' : PALETTE.panel;
    roundRect(ctx, slot.x, slot.y, slot.w, slot.h, 5);
    ctx.fill();
    ctx.strokeStyle = empty ? PALETTE.panelEdge : PALETTE.panelEdgeBright;
    ctx.stroke();

    ctx.fillStyle = empty ? PALETTE.textDim : PALETTE.amber;
    roundRect(ctx, slot.x + 8, slot.y + 7, 26, 26, 4);
    ctx.fill();
    ctx.fillStyle = PALETTE.deep;
    ctx.font = `700 17px ${FONT.ui}`;
    ctx.textAlign = 'center';
    ctx.fillText(tool.key, slot.x + 21, slot.y + 26);

    ctx.textAlign = 'left';
    ctx.fillStyle = empty ? PALETTE.textDim : PALETTE.text;
    ctx.font = `700 14px ${FONT.ui}`;
    // The tier is part of the name: the same tool is a better tool deeper in the temple.
    ctx.fillText(`${tool.name.toUpperCase()} ${['I', 'II', 'III'][tool.tier - 1] ?? 'I'}`, slot.x + 44, slot.y + 18);
    ctx.fillStyle = PALETTE.textMuted;
    ctx.font = `12px ${FONT.ui}`;
    ctx.fillText(tool.effect, slot.x + 44, slot.y + 33);

    ctx.textAlign = 'right';
    ctx.fillStyle = empty ? PALETTE.red : PALETTE.pearl;
    ctx.font = `700 14px ${FONT.numbers}`;
    ctx.fillText(`x${tool.left}`, slot.x + slot.w - 10, slot.y + 18);
    ctx.fillStyle = tool.cost > 0 ? PALETTE.red : PALETTE.green;
    ctx.font = `700 12px ${FONT.numbers}`;
    // The same unit as the options rail: seconds on the clock, or a use of the pocket.
    ctx.fillText(tool.price, slot.x + slot.w - 10, slot.y + 32);
    ctx.textAlign = 'left';
  });
}

/** The footer spec strip: only real counts, read from the game data. */
export function drawSpecStrip(ctx, s) {
  const box = LAYOUT.spec;
  ctx.fillStyle = '#05201f';
  roundRect(ctx, box.x, box.y, box.w, box.h, 4);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.textMuted;
  ctx.font = `13px ${FONT.ui}`;
  ctx.fillText(
    `${s.depthCount} depths · ${s.chambersTotal} named chambers · ${s.floodGates} flood gates · 4 tools x ${s.toolTierTotal} tiers · ${s.charmTotal} charms · 1 boss · par ${s.parText} · ${s.ranksCount} ranks`,
    box.x + 10,
    box.y + 19,
  );
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.amber;
  ctx.font = `700 13px ${FONT.ui}`;
  ctx.fillText('THE TIDAL LABYRINTH', box.x + box.w - 10, box.y + 18);
}

/** The proof overlay: three huge sim-derived numbers, framed by the red wrong-turn flash. */
export function drawProofOverlay(ctx, s) {
  if (!s.proof) return;
  const { saved, penalty, net } = s.proof;
  const box = { x: LAYOUT.maze.x + 60, y: LAYOUT.maze.y + 120, w: LAYOUT.maze.w - 120, h: 210 };
  ctx.fillStyle = 'rgba(4, 18, 26, 0.92)';
  roundRect(ctx, box.x, box.y, box.w, box.h, 8);
  ctx.fill();
  ctx.strokeStyle = PALETTE.red;
  ctx.lineWidth = 3;
  roundRect(ctx, box.x, box.y, box.w, box.h, 8);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.green;
  ctx.font = `700 40px ${FONT.numbers}`;
  ctx.fillText(`DRAIN SAVED ${Math.round(saved)}s`, box.x + box.w / 2, box.y + 58);
  ctx.fillStyle = PALETTE.red;
  ctx.fillText(`WRONG TURN +${penalty}s`, box.x + box.w / 2, box.y + 116);
  ctx.fillStyle = net >= 0 ? PALETTE.green : PALETTE.red;
  ctx.fillText(`NET ${net >= 0 ? '+' : ''}${Math.round(net)}s`, box.x + box.w / 2, box.y + 174);
}

/** The red flash frame drawn when a wrong turn lands. */
export function drawRedFlash(ctx, strength) {
  if (strength <= 0) return;
  ctx.strokeStyle = `rgba(255, 77, 77, ${Math.min(0.9, strength)})`;
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, LAYOUT.width - 10, LAYOUT.height - 10);
}

/** The title screen: name, promise, controls and the depth list. */
export function drawTitleScreen(ctx, s) {
  ctx.fillStyle = PALETTE.void;
  ctx.fillRect(0, 0, LAYOUT.width, LAYOUT.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.amber;
  ctx.font = `700 56px ${FONT.ui}`;
  ctx.fillText('THE TIDAL LABYRINTH', LAYOUT.width / 2, 150);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `18px ${FONT.ui}`;
  ctx.fillText('A pearl diver in a sunken temple whose tide never sits still.', LAYOUT.width / 2, 190);

  ctx.fillStyle = PALETTE.textMuted;
  ctx.font = `14px ${FONT.ui}`;
  ctx.fillText('ARROWS / WASD move · 1-4 tools · R restart · P pause', LAYOUT.width / 2, 240);

  const rows = s.depthList;
  rows.forEach((row, i) => {
    const y = 300 + i * 34;
    ctx.fillStyle = i === 0 ? PALETTE.amber : PALETTE.textMuted;
    ctx.font = `${i === 0 ? 700 : 400} 16px ${FONT.ui}`;
    ctx.fillText(`${i + 1}. ${row.name}  ·  ${row.cols}x${row.rows}  ·  ${row.pearls} pearls  ·  tools ${row.tier}`, LAYOUT.width / 2, y);
  });

  ctx.fillStyle = PALETTE.textDim;
  ctx.font = `13px ${FONT.ui}`;
  ctx.fillText('3 charms hide in named chambers · the Drowned Sovereign chains the last gate', LAYOUT.width / 2, 478);

  ctx.fillStyle = PALETTE.pearl;
  ctx.font = `700 22px ${FONT.ui}`;
  ctx.fillText('PRESS SPACE TO DIVE', LAYOUT.width / 2, 530);
  ctx.fillStyle = PALETTE.textDim;
  ctx.font = `12px ${FONT.ui}`;
  ctx.fillText('Coral exit gate · fog map · rival warden Sable · Tide Bell', LAYOUT.width / 2, 570);
  ctx.fillStyle = PALETTE.textDim;
  ctx.font = `12px ${FONT.ui}`;
  ctx.fillText('1024 x 640 · keyboard and mouse', LAYOUT.width / 2, 600);
}

/** The depth-clear screen between depths: the stats, the rank and the next depth hook. */
export function drawDepthClear(ctx, s) {
  ctx.fillStyle = 'rgba(4, 18, 26, 0.94)';
  ctx.fillRect(0, 0, LAYOUT.width, LAYOUT.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.amber;
  ctx.font = `700 46px ${FONT.ui}`;
  ctx.fillText(`DEPTH ${s.depthIndex + 1} SURFACED`, LAYOUT.width / 2, 200);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `700 34px ${FONT.numbers}`;
  ctx.fillText(`TIME ${s.lastDepthTime}  ·  MOVES ${s.lastDepthMoves}  ·  PEARLS ${s.lastDepthPearls}`, LAYOUT.width / 2, 270);
  // The depth just cleared, side by side with Sable: her recorded time and the signed gap.
  if (s.lastDepth) {
    ctx.font = `700 20px ${FONT.numbers}`;
    ctx.fillStyle = s.lastDepth.ahead ? PALETTE.green : PALETTE.red;
    ctx.fillText(`YOU ${s.lastDepth.time}  /  SABLE ${s.lastDepth.rival}  ·  ${s.lastDepth.margin}`, LAYOUT.width / 2, 302);
  }
  ctx.fillStyle = PALETTE.pearl;
  ctx.font = `700 28px ${FONT.ui}`;
  ctx.fillText(`RANK ${s.lastDepthRank}`, LAYOUT.width / 2, 348);
  ctx.fillStyle = PALETTE.textMuted;
  ctx.font = `16px ${FONT.ui}`;
  ctx.fillText(`NEXT DEPTH: ${s.nextDepthName.toUpperCase()}`, LAYOUT.width / 2, 410);
  if (s.nextBoss) {
    ctx.fillStyle = PALETTE.red;
    ctx.font = `700 14px ${FONT.ui}`;
    ctx.fillText('THE DROWNED SOVEREIGN HOLDS THE GATE · 3 SEALS · 2 PEARLS EACH', LAYOUT.width / 2, 442);
  }
  ctx.fillStyle = PALETTE.pearl;
  ctx.font = `700 20px ${FONT.ui}`;
  ctx.fillText('PRESS SPACE TO DIVE DEEPER', LAYOUT.width / 2, 490);
}

/** The finish screen: temple surfaced, the run's numbers, the rank and the next-depth hook. */
export function drawFinishScreen(ctx, s) {
  ctx.fillStyle = 'rgba(4, 18, 26, 0.96)';
  ctx.fillRect(0, 0, LAYOUT.width, LAYOUT.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.amber;
  ctx.font = `700 52px ${FONT.ui}`;
  ctx.fillText('TEMPLE SURFACED', LAYOUT.width / 2, 110);
  ctx.fillStyle = PALETTE.pearl;
  ctx.font = `700 11px ${FONT.ui}`;
  ctx.fillText('ALL FIVE DEPTHS CLEARED', LAYOUT.width / 2, 138);

  ctx.fillStyle = PALETTE.text;
  ctx.font = `700 20px ${FONT.ui}`;
  ctx.fillText('FINAL TIME', LAYOUT.width / 2 - 300, 196);
  ctx.fillText('TOTAL MOVES', LAYOUT.width / 2, 196);
  ctx.fillText('RANK', LAYOUT.width / 2 + 300, 196);
  ctx.font = `700 48px ${FONT.numbers}`;
  ctx.fillText(s.finalTime, LAYOUT.width / 2 - 300, 250);
  ctx.fillText(String(s.totalMoves), LAYOUT.width / 2, 250);
  ctx.fillStyle = PALETTE.amber;
  ctx.fillText(s.rank, LAYOUT.width / 2 + 300, 250);

  const recap = s.runStats;
  recap.forEach((row, i) => {
    const y = 310 + i * 30;
    ctx.fillStyle = PALETTE.textMuted;
    ctx.font = `14px ${FONT.ui}`;
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}. ${row.name}`, 178, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 14px ${FONT.numbers}`;
    ctx.fillText(`${row.time}  ·  ${row.moves} moves  ·  ${row.pearls} ${row.pearls === 1 ? 'pearl' : 'pearls'}`, 614, y);
    // Sable's recorded time and the signed gap, so the strip compares every depth of the run.
    ctx.fillStyle = PALETTE.textMuted;
    ctx.font = `13px ${FONT.numbers}`;
    ctx.fillText(`SABLE ${row.rival}`, 700, y);
    ctx.fillStyle = row.ahead ? PALETTE.green : PALETTE.red;
    ctx.font = `700 13px ${FONT.numbers}`;
    ctx.fillText(row.margin, 748, y);
    // Each depth's rank, beside its row, so the recap shows where the run was strong.
    ctx.fillStyle = row.rank === 'S' || row.rank === 'A' ? PALETTE.amber : PALETTE.textMuted;
    ctx.fillText(`RANK ${row.rank}`, 824, y);
  });

  // The boss and the charms, on the same sheet as the times: breadth at the end of the run.
  if (s.sovereignLineText) {
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.red;
    ctx.font = `700 12px ${FONT.numbers}`;
    ctx.fillText(`${s.sovereignLineText} · DREAD ${s.sovereignDread}s`, LAYOUT.width / 2, 458);
  }
  if (s.charmCount > 0) {
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.green;
    ctx.font = `12px ${FONT.numbers}`;
    ctx.fillText(`CHARMS ${s.charmCount}/${s.charmTotal} · ${s.charms.join(' · ')}`, LAYOUT.width / 2, 570);
  }

  // The penalty totals: every extra second the run cost, added back to the same FINAL TIME above,
  // so the sheet shows what the tide and the wrong turns took and what the run would have been.
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.textMuted;
  ctx.font = `12px ${FONT.numbers}`;
  ctx.fillText(
    `PENALTIES  ·  wrong turns +${s.penaltyTotal}s  ·  Sable +${s.caughtTotal}s  ·  tools +${s.toolTotal}s  ·  clean ${s.cleanTime}`,
    LAYOUT.width / 2,
    484,
  );

  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.pearl;
  ctx.font = `700 22px ${FONT.ui}`;
  ctx.fillText(s.nextHook, LAYOUT.width / 2, 512);
  ctx.fillStyle = PALETTE.textMuted;
  ctx.font = `14px ${FONT.ui}`;
  ctx.fillText('PRESS SPACE TO DIVE THE SAME DEPTHS AGAIN', LAYOUT.width / 2, 542);
  ctx.fillStyle = PALETTE.textDim;
  ctx.font = `11px ${FONT.ui}`;
  ctx.fillText(`held + spent = found  ·  ${s.pearlsHeld} held + ${s.pearlsSpent} spent = ${s.pearlsFound} found`, LAYOUT.width / 2, 590);
}

/** Which tool slot a canvas-space click landed on, or -1. */
export function toolAt(x, y) {
  return HOTBAR_SLOTS.findIndex((slot) => x >= slot.x && x <= slot.x + slot.w && y >= slot.y && y <= slot.y + slot.h);
}
