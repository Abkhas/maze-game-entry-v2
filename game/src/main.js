// main: the run itself. It owns the state machine (title, play, depth clear, finish), builds each
// depth from the core modules, applies every input, and each frame draws the temple and the HUD from
// one snapshot of the state. Nothing here invents a number: the HUD reads the tide, the ledger, the map
// and the warden directly, so the screen can always be checked against the simulation.

import { DEPTH_PLANS, buildMaze, mazeDistance } from './mazeGrid.js';
import {
  createTide, advanceTide, tideHeight, isFlooded, secondsUntilDrain, secondsUntilFlood,
  applyWrongTurn, tickTimer, formatTime,
} from './tideCycle.js';
import { createBelt, useTool, toolTier } from './bellDrain.js';
import { createLedger, beginDepth, placePearls, collectPearlAt, rankOf } from './pearlLedger.js';
import { createWarden, advanceWarden, wardenLine, rivalTable, wardenEvent, RIVAL_TIMES } from './tideWarden.js';
import { placeCharm, collectCharmAt, charmBonus, CHARM_DEFS } from './charms.js';
import { createSovereign, inDreadReach, tollGate, sovereignLine, SOVEREIGN } from './sovereign.js';
import { createMap, revealAround, mappedShare } from './drownedMap.js';
import { createInput } from './inputKeys.js';
import { createDiver, moveDiver, ageWake, deadEndAhead } from './playerDiver.js';
import {
  LAYOUT, drawTopBar, drawLeftRail, drawRightRail, drawHotbar, drawSpecStrip, drawProofOverlay,
  drawRedFlash, drawTitleScreen, drawDepthClear, drawFinishScreen, toolAt,
} from './hudLayout.js';
import { drawTemple, drawMinimap, mazeMetrics } from './renderTemple.js';
import { PALETTE, FONT } from './templePalette.js';
import { stageShot } from './shots.js';

const DEPTH_COUNT = DEPTH_PLANS.length;
const RANKS = ['S', 'A', 'B', 'C', 'D', 'E'];
// The whole run is seeded: ?seed= re-cuts the five mazes, and ?shot= freezes a staged scene, so every
// screenshot frame and every run is reproducible from the URL alone.
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const SEED = Number(params.get('seed') ?? 20261212) || 20261212;

const canvas = document.getElementById('game');
canvas.width = LAYOUT.width;
canvas.height = LAYOUT.height;
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

// ---- static data for every depth: the spec strip's counts and par, all read from the mazes ----

const depthSpecs = DEPTH_PLANS.map((plan, i) => {
  const maze = buildMaze(i, SEED);
  const shortest = mazeDistance(maze, maze.start, maze.exit);
  const par = Math.round(shortest * 1.2) + 20;
  return { plan, maze, shortest, par };
});
const chambersTotal = depthSpecs.reduce((n, d) => n + d.maze.chambers.length, 0);
const floodGates = depthSpecs.reduce((n, d) => n + countFloodGates(d.maze), 0);
const parTotal = depthSpecs.reduce((n, d) => n + d.par, 0);
const pearlsTotal = DEPTH_PLANS.reduce((n, p) => n + p.pearls, 0);

function countFloodGates(maze) {
  let n = 0;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (maze.isWall(x, y)) continue;
      let exits = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!maze.isWall(x + dx, y + dy)) exits++;
      if (exits >= 3) n++;
    }
  }
  return n;
}

// ---- the run ----

const game = {
  mode: 'title',
  paused: false,
  depthIndex: 0,
  elapsed: 0,
  flash: 0,
  proof: null,
  proofPenalty: 0,
  drainSavedTotal: 0,
  wrongTurnTotal: 0,
  caughtTotal: 0,
  toolTotal: 0,
  sovereignDread: 0,
  charms: [],
  charmPickup: null,
  sovereign: null,
  penaltyLog: [],
  event: null,
  warn: null,
  ledger: createLedger(),
  depthStats: [],
  movesTotal: 0,
  movesThisDepth: 0,
  runTime: 0,
  finalRank: 'C',
  best: null,
};

function initDepth(index) {
  const spec = depthSpecs[index];
  game.depthIndex = index;
  game.maze = spec.maze;
  game.plan = spec.plan;
  game.metrics = mazeMetrics(spec.maze);
  game.map = createMap(spec.maze);
  game.diver = createDiver(spec.maze);
  game.pearls = placePearls(spec.maze, index, SEED);
  beginDepth(game.ledger, game.pearls);
  game.tide = createTide(index);
  // The charms already won shape this depth's belt and Sable's step; the one hidden here is physical.
  const bonus = charmBonus(game.charms);
  game.belt = createBelt(index, bonus);
  game.warden = createWarden(spec.maze, index, bonus.wardenStep);
  game.charmPickup = placeCharm(spec.maze, index);
  game.sovereign = index === DEPTH_COUNT - 1 ? createSovereign() : null;
  game.sovereignDread = 0;
  game.par = spec.par;
  game.movesThisDepth = 0;
  game.proof = null;
  game.penaltyLog = [];
  game.event = null;
  game.warn = null;
}

function startRun() {
  game.ledger = createLedger();
  game.depthStats = [];
  game.movesTotal = 0;
  game.runTime = 0;
  game.proofPenalty = 0;
  game.drainSavedTotal = 0;
  game.wrongTurnTotal = 0;
  game.caughtTotal = 0;
  game.toolTotal = 0;
  game.sovereignDread = 0;
  game.charms = [];
  game.finalRank = 'C';
  initDepth(0);
  game.mode = 'play';
}

function finishDepth() {
  // Whole seconds, the same value the recap row prints, so the finish screen's FINAL TIME is exactly
  // the sum of its per-depth rows and never a second or two off from rounding each row separately.
  const time = Math.floor(game.tide.timer);
  const pearls = game.ledger.perDepth[game.depthIndex].found;
  const rank = rankOf(pearls, game.plan.pearls, time, game.par);
  game.depthStats.push({ name: game.plan.name, time, moves: game.movesThisDepth, pearls, rank });
  game.runTime += time;
  if (game.depthIndex + 1 >= DEPTH_COUNT) {
    game.finalRank = rankOf(game.ledger.found, pearlsTotal, game.runTime, parTotal);
    game.best = game.best === null ? game.runTime : Math.min(game.best, game.runTime);
    game.mode = 'finish';
  } else {
    game.mode = 'clear';
  }
}

function advance() {
  if (game.mode === 'title') startRun();
  else if (game.mode === 'clear') {
    initDepth(game.depthIndex + 1);
    game.mode = 'play';
  } else if (game.mode === 'finish') startRun();
}

// ---- input ----

const input = createInput(canvas, {
  onAdvance: advance,
  onRestart: () => { if (game.mode === 'play') startRun(); },
  onPause: () => { if (game.mode === 'play') game.paused = !game.paused; },
});

// Everything a step onto a new cell does: reveal the fog map, collect a pearl or a charm, then
// check the gate. On the last depth the Sovereign's seals answer first: a seal costs exactly two
// held pearls and turns the diver back; with no seals left the gate finishes the depth.
function afterStep(from) {
  revealAround(game.map, game.maze, game.diver.x, game.diver.y);
  const pearl = collectPearlAt(game.ledger, game.diver.x, game.diver.y);
  if (pearl) game.event = { text: `PEARL FOUND · ${game.ledger.held} held`, t: 2.5 };
  const charm = collectCharmAt(game.charmPickup, game.diver.x, game.diver.y);
  if (charm) {
    game.charms.push(charm);
    game.event = { text: `${charm.name.toUpperCase()} · ${charm.effect}`, t: 3.5 };
  }
  if (game.diver.x !== game.maze.exit.x || game.diver.y !== game.maze.exit.y) return;
  if (game.sovereign) {
    const answer = tollGate(game.sovereign, game.ledger);
    if (answer.kind === 'open') {
      finishDepth();
      return;
    }
    if (from) {
      game.diver.x = from.x;
      game.diver.y = from.y;
    }
    game.event = { text: answer.message, t: 3.5 };
    if (answer.kind === 'sealed') game.warn = { text: answer.message, kind: 'red', t: 2.5 };
    return;
  }
  finishDepth();
}

function handleMove(move) {
  if (!move || game.mode !== 'play' || game.paused || game.diver.ride) return;
  const [dx, dy] = move;
  const from = { x: game.diver.x, y: game.diver.y };
  const result = moveDiver(game.diver, dx, dy, {
    maze: game.maze,
    isFlooded: (x, y) => isFlooded(game.tide, x, y),
  });

  if (result.kind === 'blocked') return;

  if (result.kind === 'flooded') {
    game.warn = { text: 'FLOODED AHEAD — air pocket (3) or current-ride (4)', kind: 'water', t: 1.8 };
    return;
  }

  game.movesTotal++;
  game.movesThisDepth++;
  afterStep(from);

  if (result.kind === 'wrongTurn') {
    applyWrongTurn(game.tide);
    game.flash = 1;
    game.proofPenalty += 10;
    game.wrongTurnTotal += 10;
    game.penaltyLog.push(game.elapsed);
    game.warn = { text: '-10s WRONG TURN — TIDE RISING', kind: 'red', t: 2.2 };
  }
}

function handleTool(key) {
  if (game.mode !== 'play' || game.paused) return;
  const id = { 1: 'bell', 2: 'lure', 3: 'air', 4: 'ride' }[key];
  if (!id) return;
  const result = useTool(game.belt, id, {
    tide: game.tide,
    diver: game.diver,
    maze: game.maze,
    warden: game.warden,
  });
  game.event = { text: result.message, t: 3 };
  if (result.used) game.toolTotal += game.belt[id].cost;
  if (result.used && id === 'bell') {
    // The proof overlay only claims a saved drain when the water actually cost something: a bell
    // rung at low tide pushes the flood back but saves no wait, so it shows the event line alone.
    game.drainSavedTotal += result.savedSeconds;
    if (result.savedSeconds > 0) game.proof = { saved: game.drainSavedTotal, penalty: game.proofPenalty, t: 4.5 };
  }
}

// ---- per-frame update ----

function update(dt) {
  game.elapsed += dt;
  game.flash = Math.max(0, game.flash - dt * 2);
  if (game.proof) {
    game.proof.t -= dt;
    // The net is live, not frozen: a wrong turn while the flash is up still counts against it.
    game.proof.penalty = game.proofPenalty;
    game.proof.net = game.proof.saved - game.proof.penalty;
    if (game.proof.t <= 0) game.proof = null;
  }
  if (game.event) {
    game.event.t -= dt;
    if (game.event.t <= 0) game.event = null;
  }
  if (game.warn) {
    game.warn.t -= dt;
    if (game.warn.t <= 0) game.warn = null;
  }
  if (game.mode !== 'play' || game.paused) return;

  advanceTide(game.tide, dt);
  tickTimer(game.tide, dt);
  // The Sovereign's dread: inside her reach, every second costs exactly one more second.
  if (inDreadReach(game.sovereign, game.diver, game.maze.exit)) {
    const gain = dt * SOVEREIGN.dreadPerSecond;
    game.tide.timer += gain;
    game.sovereign.dread += gain;
    game.sovereignDread += gain;
  }
  ageWake(game.diver, dt);
  advanceWarden(game.warden, dt, { maze: game.maze, diver: game.diver, tide: game.tide });

  // A current-ride carries the diver along the flooded run, one way, then sets them down.
  if (game.diver.ride) {
    game.diver.ride.t += dt;
    if (game.diver.ride.t >= 0.4) {
      const from = game.diver.ride.from;
      game.diver.x = game.diver.ride.to.x;
      game.diver.y = game.diver.ride.to.y;
      game.diver.facing = game.diver.ride.dir;
      game.diver.ride = null;
      game.movesTotal++;
      game.movesThisDepth++;
      afterStep(from);
    }
  }

  // Sable pressing the diver costs time once, then she is carried back toward the gate.
  if (game.warden.x === game.diver.x && game.warden.y === game.diver.y) {
    game.tide.timer += 5;
    game.caughtTotal += 5;
    game.flash = 0.7;
    game.event = { text: 'SABLE CAUGHT YOU · +5s', t: 3 };
    game.warden.x = game.maze.exit.x;
    game.warden.y = game.maze.exit.y;
    game.warden.trail = [];
  }

  handleMove(input.takeMove());
  const toolKey = input.takeTool();
  if (toolKey) handleTool(toolKey);
  const click = input.takeClick();
  if (click) {
    const slot = toolAt(click.x, click.y);
    if (slot >= 0) handleTool(String(slot + 1));
  }
}

// ---- the snapshot the HUD draws from ----

function floodWindow() {
  return game.tide.phase >= game.tide.floodAt && game.tide.phase < 0.95;
}

/**
 * The next-run hook, honest either way: the deepest depth this run fell behind Sable on, or - when
 * she was outswum at every depth - the depth where her time was closest, the margin to defend.
 */
function nextHookText() {
  let behind = null;
  let closest = null;
  game.depthStats.forEach((row, i) => {
    const rival = RIVAL_TIMES[i];
    if (!rival) return;
    const margin = toSeconds(rival.time) - row.time;
    if (margin < 0) behind = rival;
    if (!closest || margin < closest.margin) closest = { rival, margin };
  });
  if (behind) return `NEXT RUN: BEAT SABLE'S ${behind.time} AT DEPTH ${behind.depth}`;
  if (closest) return `NEXT RUN: HOLD THE LEAD · SABLE'S CLOSEST AT DEPTH ${closest.rival.depth} (+${closest.margin}s)`;
  return `NEXT RUN: BEAT SABLE'S ${RIVAL_TIMES[0].time} AT DEPTH 1`;
}

function toSeconds(mmss) {
  const [m, s] = mmss.split(':').map(Number);
  return m * 60 + s;
}

/** One priced option from a tool: its live count and its price in the unit the tool charges. */
function optionRow(tool, line, safe = false) {
  return { name: tool.name.toUpperCase(), line, cost: tool.cost, price: tool.price, left: tool.left, safe };
}

function snapshot() {
  const tide = game.tide;
  const flooding = floodWindow();
  const drainIn = Math.round(secondsUntilDrain(tide));
  const floodIn = Math.round(secondsUntilFlood(tide));
  const depthLedger = game.ledger.perDepth[game.depthIndex] ?? { found: 0, held: 0, spent: 0, pearls: [] };
  const bell = game.belt.bell;
  const exitSteps = mazeDistance(game.maze, game.diver, game.maze.exit);
  const deadEnd = deadEndAhead(game.maze, game.diver);

  return {
    depthIndex: game.depthIndex,
    depthCount: DEPTH_COUNT,
    planName: game.plan.name,
    timeText: formatTime(tide.timer),
    moves: game.movesTotal,
    pearlsHeld: game.ledger.held,
    pearlsFound: game.ledger.found,
    pearlsSpent: game.ledger.spent,
    pearlsTotal,
    depthPearls: depthLedger.found,
    depthPearlsTotal: game.plan.pearls,
    ledgerBalanced: game.ledger.held + game.ledger.spent === game.ledger.found,
    mappedPct: Math.round(mappedShare(game.map) * 100),
    tideHeight: tideHeight(tide),
    tideFlooding: flooding,
    tideText: flooding ? `TIDE FLOODING · drains in ${drainIn}s` : `TIDE LOW · floods in ${floodIn}s`,
    decision: {
      headline: flooding
        ? `FLOODED SHORTCUT: ring the bell — saves ${drainIn}s, or wait ${drainIn}s for the drain`
        : `TIDE LOW: go now — the flood starts in ${floodIn}s, or ring the bell early`,
      // Each option's count and price is the belt's own live number, in the unit it charges.
      options: [
        optionRow(game.belt.bell, 'force the drain · open flooded cells', true),
        optionRow(game.belt.lure, 'draws Sable to you'),
        optionRow(game.belt.air, 'survive one flooded cell'),
        optionRow(game.belt.ride, 'cross flooded cells, one way'),
      ],
    },
    belt: game.belt,
    toolTier: toolTier(game.depthIndex),
    toolTierTotal: 3,
    tierText: ['I', 'II', 'III'][toolTier(game.depthIndex)],
    charms: game.charms.map((c) => c.line),
    charmCount: game.charms.length,
    charmTotal: CHARM_DEFS.length,
    sovereign: game.sovereign,
    sovereignLineText: game.sovereign ? sovereignLine(game.sovereign) : '',
    bossNear: !!game.sovereign && inDreadReach(game.sovereign, game.diver, game.maze.exit),
    bossSealed: !!game.sovereign && game.sovereign.seals > 0,
    sovereignDread: Math.round(game.sovereignDread),
    exitSteps: Number.isFinite(exitSteps) ? exitSteps : 0,
    wardenLineText: wardenLine(game.warden, game.diver, game.maze),
    rivalRows: rivalTable(game.depthIndex + 1, game.depthStats),
    eventText: game.event ? game.event.text : wardenEvent(game.warden),
    deadEnd,
    warn: game.warn,
    proof: game.proof,
    flash: game.flash,
    penaltyTotal: game.wrongTurnTotal,
    caughtTotal: game.caughtTotal,
    toolTotal: game.toolTotal,
    cleanTime: formatTime(Math.max(0, game.runTime - game.wrongTurnTotal - game.caughtTotal - game.toolTotal)),
    chambersTotal,
    floodGates,
    parText: formatTime(parTotal),
    ranksCount: RANKS.length,
    depthList: DEPTH_PLANS.map((plan, i) => ({ name: plan.name, cols: plan.cols, rows: plan.rows, pearls: plan.pearls, tier: ['I', 'II', 'III'][toolTier(i)] })),
    nextBoss: game.depthIndex + 1 === DEPTH_COUNT - 1,
    finalTime: formatTime(game.runTime),
    totalMoves: game.movesTotal,
    rank: game.mode === 'finish' ? game.finalRank : 'C',
    // The depth just cleared, with both times: the clear screen shows the gap to Sable at a glance.
    lastDepth: game.depthStats.length
      ? (() => {
        const last = game.depthStats[game.depthStats.length - 1];
        const rival = RIVAL_TIMES[game.depthStats.length - 1];
        const margin = rival ? toSeconds(rival.time) - last.time : null;
        return {
          name: last.name,
          time: formatTime(last.time),
          rival: rival ? rival.time : '--:--',
          margin: margin === null ? '--' : `${margin < 0 ? '-' : '+'}${Math.abs(margin)}s`,
          ahead: margin !== null && margin >= 0,
        };
      })()
      : null,
    nextDepthName: depthSpecs[Math.min(game.depthIndex + 1, DEPTH_COUNT - 1)].plan.name,
    // The next-run hook: the deepest depth where this run's time fell behind Sable's, or the last
    // depth when she was outswum everywhere it was measured.
    nextHook: nextHookText(),
    lastDepthTime: game.depthStats.length ? formatTime(game.depthStats[game.depthStats.length - 1].time) : '00:00',
    lastDepthMoves: game.depthStats.length ? game.depthStats[game.depthStats.length - 1].moves : 0,
    lastDepthPearls: game.depthStats.length ? game.depthStats[game.depthStats.length - 1].pearls : 0,
    lastDepthRank: game.depthStats.length ? game.depthStats[game.depthStats.length - 1].rank : 'C',
    // Each recap row beside Sable's recorded time for that depth, with the signed gap: the comparison
    // strip of the run, depth by depth, read off the same RIVAL_TIMES table the rail shows.
    runStats: game.depthStats.map((s, i) => {
      const rival = RIVAL_TIMES[i];
      const margin = rival ? toSeconds(rival.time) - s.time : null;
      return {
        name: s.name,
        time: formatTime(s.time),
        moves: s.moves,
        pearls: s.pearls,
        rank: s.rank,
        rival: rival ? rival.time : '--:--',
        margin: margin === null ? '--' : `${margin < 0 ? '-' : '+'}${Math.abs(margin)}s`,
        ahead: margin !== null && margin >= 0,
      };
    }),
  };
}

// ---- draw ----

function draw() {
  ctx.clearRect(0, 0, LAYOUT.width, LAYOUT.height);
  ctx.fillStyle = PALETTE.void;
  ctx.fillRect(0, 0, LAYOUT.width, LAYOUT.height);

  if (game.mode === 'title') {
    drawTitleScreen(ctx, snapshot());
    return;
  }

  const s = snapshot();
  const state = {
    ...s,
    maze: game.maze,
    metrics: game.metrics,
    map: game.map,
    diver: game.diver,
    pearls: game.pearls,
    charmPickup: game.charmPickup,
    warden: game.warden,
    elapsed: game.elapsed,
    isFlooded: (x, y) => isFlooded(game.tide, x, y),
    warn: game.warn,
    deadEnd: deadEndAhead(game.maze, game.diver) && !game.warn ? true : false,
  };

  drawTemple(ctx, state);
  drawTopBar(ctx, s);
  drawLeftRail(ctx, s);
  drawRightRail(ctx, s, (c, x, y, w, h) => drawMinimap(c, state, x, y, w, h));
  drawHotbar(ctx, s);
  drawSpecStrip(ctx, s);
  drawProofOverlay(ctx, s);
  drawRedFlash(ctx, game.flash);

  if (game.paused) {
    ctx.fillStyle = 'rgba(4, 18, 26, 0.55)';
    ctx.fillRect(0, 0, LAYOUT.width, LAYOUT.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.amber;
    ctx.font = `700 40px ${FONT.ui}`;
    ctx.fillText('PAUSED · P TO RESUME', LAYOUT.width / 2, LAYOUT.height / 2);
  }
  if (game.mode === 'clear') drawDepthClear(ctx, s);
  if (game.mode === 'finish') drawFinishScreen(ctx, s);
}

// ---- the loop ----

let last = 0;
function frame(now) {
  const dt = last === 0 ? 0 : Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  draw();

  if (statusEl) {
    const s = snapshot();
    statusEl.textContent = `DEPTH ${s.depthIndex + 1} of ${s.depthCount}, TIMER ${s.timeText}, MOVES ${s.moves}, PEARLS ${s.pearlsHeld}, MAPPED ${s.mappedPct}%, EXIT ${s.exitSteps} steps, ${s.tideText}`;
  }
  requestAnimationFrame(frame);
}

// A staged shot (?shot=cover|escalation|proof|finish&seed=4): the scene drives the real handlers - the
// same move, tool and frame update the player's input uses - then the frame is drawn once and the
// loop never starts, so a capture is deterministic.
initDepth(0);
if (shotName) {
  stageShot(shotName, {
    game,
    move: handleMove,
    tool: handleTool,
    tick: (dt) => update(dt),
    advance,
    enterDepth: (index) => {
      startRun();
      for (let d = 1; d <= index; d++) initDepth(d);
    },
  });
  draw();
} else {
  requestAnimationFrame(frame);
}
