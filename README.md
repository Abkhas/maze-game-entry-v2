# THE TIDAL LABYRINTH

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/Abkhas/maze-game-entry-v2/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/Abkhas/maze-game-entry-v2/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

A 2D top-down maze game for the best-maze-game bounty. Five depths of a drowned temple,
a tide that floods and drains the corridors on a visible timer, a rival Tide-Warden on
your heels, and the Drowned Sovereign chained to the last gate. Built to run as static
files - no build step, no network requests.

## Run

Open `game/index.html` in desktop Chrome, or serve the folder:

```
node serve.ts --port 8080
```

then open http://localhost:8080.

## Controls

- Arrow keys or WASD: move
- 1-4: use a tool (Tide Bell, Pearl-Lure, Air Pocket, Current-Ride)
- Mouse: click the numbered tool chips on the hotbar
- P: pause
- R: restart the run

## The loop

Reach the coral EXIT gate in each depth. Pearls are the run counter and the rank.
A wrong turn (a dead end you walked into) costs +10s and raises the tide.
The Tide Bell forces an early drain and opens flooded corridors; the Pearl-Lure draws
Sable to you; the Air Pocket lets you survive one flooded cell; the Current-Ride carries
you along a draining current, one way. Tools cost time on the clock, not pearls: the
lure +5s, the ride +8s, the bell and the pocket 0s.

## Depth by depth

The four tools come in three tiers, one per pair of depths: tier I on depths 1-2, tier
II on 3-4, tier III on 5. A higher tier brings more charges, a lower price in time and a
longer Current-Ride. Each depth also holds one hidden charm, placed in its first named
chamber: the Salt Charm (+1 air), the Tide Charm (+1 bell) and the Coral Charm (Sable
walks 0.4s slower). The Drowned Sovereign guards the exit of depth 5 behind three seals:
each seal costs exactly two held pearls at the gate, and stepping onto the gate with too
few turns the diver back. Standing within two cells of it adds +1s per second of dread.
Pay all three seals and the gate opens.

## Layout

- `game/index.html` - the page: one canvas, one module script, one hidden status line
- `game/src/` - one job per file: `mazeGrid`, `tideCycle`, `bellDrain`, `pearlLedger`,
  `tideWarden`, `charms`, `sovereign`, `drownedMap`, `inputKeys`, `playerDiver`,
  `templePalette`, `hudLayout`, `renderTemple`, `shots`, `main`
- `screenshots/` - four captures of a real run, cover first
- `main.ts` - the kit entry program (checks the static game folder)
- `vendor/makefun-game.ts` - the vendored kit library

## Screenshots

| File | Moment |
| --- | --- |
| `1-cover.png` | The decision at depth 3: tide timing, priced tier-II tools, a charm won, Sable's live state |
| `2-boss.png` | The Drowned Sovereign at depth 5: two of three seals paid, the dread banner, the gate one step away |
| `3-proof.png` | The proof flash: drain saved, wrong turn +10s, net |
| `4-finish.png` | TEMPLE SURFACED: time, moves, rank, per-depth recap with Sable's time and the gap, the Sovereign felled, charms |

Every frame is reproducible from the URL: `?shot=cover|escalation|proof|clear|boss|finish&seed=4`
plays the real rules forward from the seed on the seeded mazes and draws once, and
`?seed=` alone re-cuts the five mazes for a normal run.
