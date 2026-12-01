# tidehollow-survival

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/jekojek/tidehollow-survival/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/jekojek/tidehollow-survival/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

Tidehollow is a complete 2D island survival game that plays offline in a desktop browser. You are Tama, castaway on a small island. Gather wood, stone, berries and fiber; craft a campfire, a torch, rope and a shelter; eat when hungry; keep the campfire fed with wood or it goes out and the wolves close in; fight off the wolves that come out at night — and survive 3 days until the rescue boat arrives at dawn.

## How to play

- **Move:** WASD or arrow keys (D moves right, A moves left)
- **Act:** left mouse click — chop trees, mine rocks, pick bushes, attack wolves
- **Eat:** E key or the "Makan Berry" button (+25 hunger)
- **Feed the fire:** left-click the campfire itself with wood in your pack (+60 seconds of flame per wood; a fire that runs dry goes out and stops warding wolves off — watch the fuel bar above it)
- **Craft:** the buttons at the bottom — Campfire (3 wood + 2 stone), Torch (1 wood + 1 fiber), Rope (3 fiber), Shelter (4 wood + 2 rope)
- **Sleep:** at the shelter during dusk/night to heal +30 HP and wake at dawn
- **Win:** survive through the night of Day 3. **Lose:** health reaches 0 (starvation or wolves).

## Run it

```sh
# Play locally (any static server works; the game needs no network)
python3 -m http.server 8080 --directory game
# open http://localhost:8080
```

```sh
# Hand the entry in (what the grader runs)
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Files

- `game/` — the playable game: `index.html`, `style.css`, `src/` (one file per job: config, random, world, player, wolves, crafting, daynight, render, audio, shots, sim, main)
- `screenshots/` — 4 real renders of the game's own code (day gathering, night wolves, shelter built, dusk storm), staged by playing the rules forward from a fixed seed; the day scene is uninterrupted play, the late-game scenes set up inventory/time first (see `game/src/shots.js`)
- `main.ts` — the entrypoint: copies `game/` + `screenshots/` to `/output` and writes `dossier.json`
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

---

<sub>Entered on [make.fun](https://make.fun/?ref=xesesfrd&utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
