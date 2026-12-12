// sovereign: the DROWNED SOVEREIGN, the boss who holds the coral gate of the last depth. She is a body
// in the maze, not a menu: three tide seals chain the gate shut, each seal is paid at the gate with
// two held pearls, and while a seal holds, standing within two cells of her costs +1s a second of
// dread. Break all three and she sinks and the depth finishes.

import { spendPearl } from './pearlLedger.js';

/** The Sovereign's exact numbers: three seals, two pearls each, dread within two cells. */
export const SOVEREIGN = {
  name: 'DROWNED SOVEREIGN',
  seals: 3,
  toll: 2,
  reach: 2,
  dreadPerSecond: 1,
};

/** A fresh Sovereign for the last depth: every seal chained, nothing paid yet. */
export function createSovereign() {
  return { seals: SOVEREIGN.seals, max: SOVEREIGN.seals, toll: SOVEREIGN.toll, paid: 0, dread: 0 };
}

/** Whether the diver is inside the Sovereign's dread reach (two cells of the gate). */
export function inDreadReach(sovereign, diver, exit) {
  return !!sovereign && sovereign.seals > 0 && Math.abs(diver.x - exit.x) + Math.abs(diver.y - exit.y) <= SOVEREIGN.reach;
}

/**
 * The gate's answer when the diver steps onto it. With seals holding and enough held pearls it spends
 * exactly `toll` pearls and breaks one seal; with too few it turns the diver back; with no seals left
 * the gate is open. Returns { kind: 'open' | 'broken' | 'sealed', message }.
 */
export function tollGate(sovereign, ledger) {
  if (!sovereign || sovereign.seals <= 0) return { kind: 'open', message: null };
  if (ledger.held < sovereign.toll) {
    return {
      kind: 'sealed',
      message: `GATE SEALED · ${sovereign.seals}/${sovereign.max} seals · ${sovereign.toll} pearls each`,
    };
  }
  for (let i = 0; i < sovereign.toll; i++) spendPearl(ledger);
  sovereign.seals--;
  sovereign.paid += sovereign.toll;
  return {
    kind: sovereign.seals > 0 ? 'broken' : 'open',
    message: `SEAL BROKEN · ${sovereign.seals}/${sovereign.max} left · -${sovereign.toll} pearls`,
  };
}

/** The one-line state the gate banner and the finish screen print. */
export function sovereignLine(sovereign) {
  if (!sovereign) return '';
  if (sovereign.seals <= 0) return `SOVEREIGN FELLED · ${sovereign.max} seals · ${sovereign.paid} pearls paid`;
  return `${SOVEREIGN.name} · SEALS ${sovereign.seals}/${sovereign.max} · ${sovereign.toll} PEARLS EACH · DREAD +${SOVEREIGN.dreadPerSecond}s/s`;
}
