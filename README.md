[![make.fun · best-pinball-game-20261208-1600](https://make.fun/badge/best-pinball-game-20261208-1600.svg)](https://make.fun/bounty/best-pinball-game-20261208-1600?utm_source=github&utm_medium=readme&utm_campaign=best-pinball-game-20261208-1600)
[![rank](https://make.fun/badge/best-pinball-game-20261208-1600/hz2008729-star/neon-nova-pinball/rank.svg)](https://make.fun/bounty/best-pinball-game-20261208-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-pinball-game-20261208-1600)
[![reward](https://make.fun/badge/best-pinball-game-20261208-1600/hz2008729-star/neon-nova-pinball/reward.svg)](https://make.fun/bounty/best-pinball-game-20261208-1600?utm_source=github&utm_medium=readme&utm_campaign=best-pinball-game-20261208-1600)

# NEON NOVA Pinball

An original neon-space pinball game, built for the make.fun bounty
"Make the best pinball game" (best-pinball-game-20261208-1600).

## Play

Open `game/index.html` in a desktop browser (or serve the folder with any
static server — `node serve.ts` — and open http://localhost:8080). No network
access needed; everything is local.

- **Space (hold)** — charge the plunger, **release** to launch
- **Z / ←** — left flipper, **M / →** — right flipper (or click the left / right half of the table)
- **P** — pause, **R** — restart, **1 / 2** — Arcade / Pro difficulty

## Rules

3 balls per game. Bumpers 100, targets 150, rollover 250, spinner 100,
slings 50, ramp 500. Light all of **N-O-V-A** for a **JACKPOT +5000**.
Combos build a multiplier up to x5, and every combo milestone lights a
letter so every player gets a shot at the jackpot. 10-second ball save at
the start of each ball.

## Shots

`screenshots/` holds three real renders: title, play, and game over
(`?shot=start|play|end&seed=1` reproduces them deterministically).

## License

MIT — see LICENSE.
