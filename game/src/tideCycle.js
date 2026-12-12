// tideCycle: the tide clock and the flood state of every corridor. The tide rises and falls on a
// visible cycle; low corridors flood as it rises and drain as it falls, so the route changes while
// the diver runs. It also owns the run timer and the wrong-turn penalty, since both ride the tide.

/** One depth's tide tuning: deeper temple, faster water. */
export const TIDE_SETTINGS = [
  { period: 26, floodAt: 0.5, startPhase: 0.05 },
  { period: 24, floodAt: 0.5, startPhase: 0.1 },
  { period: 22, floodAt: 0.5, startPhase: 0.15 },
  { period: 20, floodAt: 0.5, startPhase: 0.2 },
  { period: 18, floodAt: 0.5, startPhase: 0.25 },
];

export const WRONG_TURN_PENALTY = 10;

/** Creates one depth's tide: phase runs 0..1 (0 = slack low, 0.5 = high water), then repeats. */
export function createTide(depthIndex) {
  const setting = TIDE_SETTINGS[depthIndex];
  return {
    depthIndex,
    period: setting.period,
    floodAt: setting.floodAt,
    phase: setting.startPhase,
    heldBell: false,
    elapsed: 0,
    timer: 0,
    penaltyTotal: 0,
    drainSaved: 0,
  };
}

/** Advances the tide by dt seconds; returns true when its phase wrapped (a new tide turn). */
export function advanceTide(tide, dt) {
  const before = tide.phase;
  tide.elapsed += dt;
  tide.phase = (tide.phase + dt / tide.period) % 1;
  return tide.phase < before;
}

/** 0 at slack water, 1 at the flood's peak: the height the gauge shows. */
export function tideHeight(tide) {
  return (1 - Math.cos(tide.phase * Math.PI * 2)) / 2;
}

/** Whether a cell at (x, y) is under water now: flooded between floodAt and 1-floodAt of the cycle. */
export function isFlooded(tide, x, y) {
  const rising = tide.phase >= tide.floodAt && tide.phase < 1 - tide.floodAt + 0.5;
  const inFlood = tide.phase >= tide.floodAt && tide.phase < 0.95;
  if (!inFlood) return false;
  // A stable per-cell offset makes the water creep in cell by cell, not all at once.
  const offset = ((x * 7 + y * 13) % 10) / 40;
  return inFlood && tide.phase > tide.floodAt + offset && rising;
}

/** Seconds until the water next drains low enough to reopen flooded cells. */
export function secondsUntilDrain(tide) {
  const target = 0.95;
  const wait = target > tide.phase ? target - tide.phase : target + 1 - tide.phase;
  return wait * tide.period;
}

/** Seconds until the next flood begins. */
export function secondsUntilFlood(tide) {
  const wait = tide.floodAt > tide.phase ? tide.floodAt - tide.phase : tide.floodAt + 1 - tide.phase;
  return wait * tide.period;
}

/** Rings the Tide Bell: forces an early drain now (flooded cells open until the next flood). */
export function forceDrain(tide) {
  tide.phase = 0.96;
  tide.heldBell = true;
}

/** A wrong turn: +10 s on the clock. Returns the penalty for the flash marker. */
export function applyWrongTurn(tide) {
  tide.timer += WRONG_TURN_PENALTY;
  tide.penaltyTotal += WRONG_TURN_PENALTY;
  return WRONG_TURN_PENALTY;
}

/** Ticks the run clock (seconds survived on this depth). */
export function tickTimer(tide, dt) {
  tide.timer += dt;
}

/** mm:ss for the HUD. */
export function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const m = Math.floor(total / 60).toString().padStart(2, '0');
  const s = (total % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}
