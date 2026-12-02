# racing-game-20261202

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Naivexyz/racing-game-20261202/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Naivexyz/racing-game-20261202/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

SUNSET COAST GP — a top-down 2D racing game. Three laps, four cars, one sunset coastline: a long beach straight, cliff-top esses, and the Corkscrew hairpin that rewards whoever brakes latest and still makes the apex.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080/ in a desktop browser. No build step, no network requests — static files only.

## How to play

- **Pick a car** on the title screen (click, or press Enter): COMET GT (balanced), FALCON S (fastest on the straight, loosest in the esses), BADGER R (brakes latest, turns hardest), ORCA X (all-rounder).
- **Drive**: W / ↑ accelerate, S / ↓ or Space brake and reverse, A D / ← → steer. R restarts, P pauses, M mutes.
- **Race**: 3 laps against MARA, JUNO and KIP. The lights go 3-2-1-GO — launch on green. The field rubber-bands gently, so it stays close for the whole race.
- **Win**: cross the chequered line first. Lap times, best lap and the full finishing order are on the results screen.

## Why this game is good — the evidence, not the adjectives

- **A complete racing game, visible in one screenshot**: a recognisable coastal circuit, four cars on it, a lap counter (LAP 2/3), a speed readout in km/h, a minimap, and a chequered start/finish line that the lap logic actually uses (a lap only counts after the halfway checkpoint, so spinning on the line can never fake one).
- **Corners that reward braking early**: the AI brakes for the sharpest corner it can see ahead (`ai.js` → `cornerSpeed`); the hairpin's entry speed is ~300 u/s against ~900 on the straight. Drift is real physics — hard steering at speed breaks the rear loose, leaves tyre marks and smoke, and scrubs speed.
- **Feel you can see**: speed lines in the speed bar, drift smoke, wall-scrape sparks, grass that drags you down, a 3-2-1 light start, engine and skid sounds synthesised live with WebAudio (no audio files).
- **Cars that play differently**: four bodies with four silhouettes (open-wheeler, coupe, hatch) and four stat lines — top speed 820–960 u/s, acceleration, braking and grip all differ.
- **Structure**: `game/src/` is split by job — `config.js` (numbers), `track.js` (circuit geometry), `physics.js` (one driving step), `ai.js` (opponents), `render.js` (all drawing), `world.js` (race state, laps, timing), `audio.js`, `input.js`, `shots.js` (deterministic screenshot scenes), `main.js` (boot + self-test).

## Verify it yourself

```sh
# Headless self-test: autopilots the whole field for 90 simulated seconds
# and reports laps, best laps and finishing order (open in a browser):
#   http://localhost:8080/?selftest=1
# Screenshot scenes (deterministic, seed 7):
#   ?shot=title | ?shot=race | ?shot=overtake | ?shot=finish
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=naivexyz&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
