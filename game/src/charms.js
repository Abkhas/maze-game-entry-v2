// charms: three amulets hidden in the named chambers of depths 2, 3 and 4. Each is a physical pick-up
// on the map, drawn once its chamber is explored, and each one changes the run with an exact effect:
// one more air pocket, one more bell, or a slower Sable. The belt and the warden read the bonus, so a
// charm is never a hidden multiplier - the hotbar's counts and Sable's step show it.

/** The three charms, one per depth: where it hides, what it does, and the line the HUD prints. */
export const CHARM_DEFS = [
  { id: 'salt', name: 'Salt Charm', short: 'SALT', depth: 1, effect: '+1 air pocket per depth', line: 'SALT +1 air' },
  { id: 'tide', name: 'Tide Charm', short: 'TIDE', depth: 2, effect: '+1 bell use per depth', line: 'TIDE +1 bell' },
  { id: 'coral', name: 'Coral Charm', short: 'CORAL', depth: 3, effect: 'Sable steps slower', line: 'CORAL Sable slowed' },
];

/** The charm hidden on a depth, or null: one per depth 2, 3 and 4. */
export function charmForDepth(depthIndex) {
  return CHARM_DEFS.find((charm) => charm.depth === depthIndex) ?? null;
}

/**
 * Places one depth's charm on its first named chamber, so it sits on a real landmark of the map and
 * is reachable through open corridors. Returns { ...def, x, y, taken } or null.
 */
export function placeCharm(maze, depthIndex) {
  const def = charmForDepth(depthIndex);
  if (!def) return null;
  const chamber = maze.chambers[0];
  if (!chamber) return null;
  return { ...def, x: chamber.x, y: chamber.y, taken: false };
}

/** The charm a step at (x, y) collects, or null: the pick-up is spent exactly once. */
export function collectCharmAt(pickup, x, y) {
  if (!pickup || pickup.taken || pickup.x !== x || pickup.y !== y) return null;
  pickup.taken = true;
  return pickup;
}

/**
 * What the collected charms add to a fresh depth: extra bell and air uses for the belt, and extra
 * seconds on Sable's step. Every entry is an integer count or an exact second value.
 */
export function charmBonus(charms = []) {
  const bonus = { bell: 0, air: 0, wardenStep: 0 };
  for (const charm of charms) {
    if (charm.id === 'salt') bonus.air += 1;
    if (charm.id === 'tide') bonus.bell += 1;
    if (charm.id === 'coral') bonus.wardenStep += 0.4;
  }
  return bonus;
}
