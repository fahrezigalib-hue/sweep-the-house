# Sweep the House

[![make.fun bounty](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=badge)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/fahrezigalib-hue/sweep-the-house/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=badge)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/fahrezigalib-hue/sweep-the-house/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=badge)

Curling where the brush rewrites the ice. Every lane you sweep stays polished
for the rest of the end, and later stones riding that lane keep their speed.
Build a slick road for your next draw, guard it, or bait the CPU onto it.

## Play

Serve the static game and open it in a desktop browser:

```sh
node serve.ts
```

No build step, no dependencies, no network. Canvas 2D and procedural WebAudio.

## Modes

- **Match**: 4 ends, 6 stones per team per end, hammer (last rock) swaps to
  the team that did not score, blank ends keep the hammer. The CPU skip
  searches real shots (draw, guard, takeout, freeze, come-around) by playing
  each one forward on a physics clone, and its execution error shrinks every
  end, so late ends feel like a skip who has read the ice.
- **Challenges**: six set shots (Draw to the Button, Guard the Shot Rock,
  Double Takeout, Freeze on the Shot, Come Around the Guard, Hammer Hero),
  each scored 0 to 3 stars, saved locally.

## Controls

- Mouse: aim. Wheel or W/S: power. A/D or arrow keys: spin (curl left/right).
- Click or Space: throw. The dotted line previews the unswept slide.
- While your stone slides: hold Space or the mouse, or scrub the mouse fast,
  to sweep. Sweeping carries the stone farther, straightens its curl, and
  polishes an Ice Memory lane. Stamina drains and the brush heats up; a hot,
  tired brush stops working, so sweep with a plan.
- P pause, R restart, H help, M sound, Esc menu.

## Physics

Friction slows every stone; rotation curls it sideways, more as it slows.
Stone collisions are near-elastic with spin transfer, so takeouts, raises and
freezes all behave. Stones stopping before the hog line without touching
anything are hogged out; stones leaving the sheet or passing the back line
are removed. Closest stone to the button scores, counting every stone nearer
than the opponent's best.

## Entry program

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/`
to `/output` and writes `/output/dossier.json` with the vendored make.fun
library. Outside the grader:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

MIT licensed. See `LICENSE`.
