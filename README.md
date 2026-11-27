[![make.fun](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057) [![Rank](https://make.fun/badge/best-flight-game-20261126-0057/msobi/cloudpost-courier/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057) [![Reward](https://make.fun/badge/best-flight-game-20261126-0057/msobi/cloudpost-courier/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)

# Cloudpost Courier

A tiny mail-plane flight game for the browser. You are the pilot of a
little propeller mail plane on **Gullwing Isle**: take off from the island
strip, thread the eight glowing mail rings in order — past Eagle Ridge,
the lighthouse at Saffron Light and the turbines — then come home and put
her down gently on the runway. Mind the fuel, respect the stall, and
don't bend the aeroplane.

Everything is original and procedural: the island, the aeroplane, the
sounds (synthesised live with WebAudio) and the code. The only library is
three.js, vendored as a single minified file. The game is plain static
files — no build step, no network — and plays fully offline.

## Play it

Serve the `game/` folder with any static file server and open it in a
desktop browser. From this repository root:

```
node serve.ts            # then open http://localhost:8091
```

## How to fly

| Input | What it does |
| --- | --- |
| **W / S** or **↑ / ↓** | Pitch (W climbs) |
| **A / D** or **← / →** | Bank and turn |
| **R / F** or **mouse wheel** | Throttle up / down |
| **Mouse** | Steer by moving it — its distance from the centre is the stick |
| **S** while on the ground | Brake |
| **P** or **Esc** | Pause |
| **M** | Sound on/off |
| **Enter / Space** | Start / fly again |

Throttle up with **R**, let her roll, and pull back with **W** once the
airspeed passes about 55 knots. Follow the amber arrow at the top of the
screen to the next ring; flying through a ring's centre scores a
"needle" bonus. The sortie ends when you land: gently, on the runway,
with all eight rings flown, is the win. Hard arrivals, ditching in the
sea, landing early or running the tank dry all end the day badly.

The panel is a real one: artificial horizon, airspeed, altimeter and
compass, with altitude, speed and heading also in the top-right readout,
a fuel gauge and a stall warning that means it.

## Layout

- `game/index.html` — the page, HUD and screens
- `game/src/config.js` — the island, runway, flight model and course, tuned in one place
- `game/src/input.js` — keyboard and mouse
- `game/src/audio.js` — the WebAudio engine, wind and chimes
- `game/src/world.js` — Gullwing Isle: terrain, airfield, village, lighthouse, turbines, rings
- `game/src/plane.js` — the mail plane and its flight model
- `game/src/hud.js` — the instrument panel
- `game/src/game.js` — the sortie: states, mission, scoring, camera
- `game/src/main.js` — boot, the loop, and the `?shot=` screenshot poses
- `game/vendor/three.min.js` — three.js r147, vendored (MIT, © Three.js authors)
- `screenshots/` — four real renders of the game in a browser; the first is the cover
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` with `buildDossier` from
  `vendor/makefun-game.ts` (the make.fun kit's library, unchanged)

## License

MIT — see `LICENSE`. three.js is under its own MIT license, noted above.
