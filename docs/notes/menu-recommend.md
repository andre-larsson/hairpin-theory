# The recommended setup

What the menu offers as the recommended setup for a car on a world: the aero kit and the driver's five settings
(`src/game/recommend.ts`: `recommendedFor(vehicle, environment, surface)`, with one line of why for each). Measured on
2026-12-08. The answer is the driver's settings as built on every world, under every dome and on worlds of the
driver's own. Since 2026-12-15 the rear wing is part of the aero kit that every car is built with, and the kit is
recommended as built, at Medium, everywhere ("The aero kit that is recommended", at the end); until then the rear wing
was recommended at half on a sealed road where there was air enough and its load on the rear wheels was moderate
("The wing that is recommended", the sections on the wing, kept as they were measured). Each why says what the
setting does there.

The fan car's fan force (since 2026-12-15) is recommended, since 2026-12-20, at the strongest step that the air lets
its fans press with on a car set up for the gravity: 400% under the Moon's and Titan's domes and in Titan's air, 300%
under Mars's dome, Stock elsewhere ("The fan force", at the end). Until then it was Stock everywhere: more force had
been measured only under Titan's domes.

## How it was measured

`node tools/drive.ts` drives whole races with the two drivers of the tests (`test/support.ts`): the autopilot at
0.9 and the keys driver at 0.85, with the aids on, every car set up for the world's gravity as the page does. For
this part it got the driver's setup (`--ride`, `--springs`, `--brakes`, `--diff`, `--gearing`, each a whole step from
−2 to 2, put on after the setup for the gravity and the wing, as `choice.ts: resolve` does) and `--air-pace` (below).

- Worlds: Earth, the Moon, Mars, Titan and LHS 1140 b, each with all of its courses (the open ones, its landform's,
  and the two under a dome), every car that runs there: on the Moon, Mars, Titan and LHS 1140 b only the electric car
  outside the domes, as an engine needs oxygen.
- Settings: as built, the wing flat, at half and steep, and each step of each of the five settings, one at a time:
  30 runs of every race in all. One run each.
- Noise: the as-built car six more times, at skills a ten-thousandth to three either side (0.8997 to 0.9003 and
  0.8497 to 0.8503). The two drivers react to the car, so a ten-thousandth is enough to send a run down another path.
- A race is quicker (↑) or slower (↓) where its time moved more than twice the spread of the seven as-built runs
  (the spread taken as at least 0.02%). A setting is a gain on a world where, for both drivers, no race was slower,
  at least half were quicker, and the resets in all were no more than the as-built runs' mean and twice their spread.

### The noise

| world | races (autopilot, keys) | autopilot: spread of a race, median and most | keys: median | keys: races with a reset in some run as built | keys: resets in all, as built |
| --- | --- | --- | --- | --- | --- |
| Earth | 32, 32 | 0.02%, 0.05% | 0.05% | 11 of 32 | 22 ± 8 |
| Moon | 15, 15 | 0.02%, 0.03% | 0.05% | 4 of 15 | 3 ± 1 |
| Mars | 14, 14 | 0.02%, 0.03% | 0.09% | 3 of 14 | 3 ± 1 |
| Titan | 15, 15 | 0.02%, 0.10% | 0.04% | 2 of 15 | 2 ± 1 |
| LHS 1140 b | 14, 14 | 0.03%, 0.05% | 0.07% | 1 of 14 | 0 ± 1 |

The autopilot's runs differ by about 0.02%; the keys driver's by 0.04% to 0.09% where it stays on the road, and by
tens of percent where a run goes off. On Earth, 11 of 32 races went off in at least one of the seven as-built runs.

## The driver's setup

Each cell is the races quicker ↑ and slower ↓, the autopilot's and then (after ·) the keys driver's; R, where the
keys driver reset more than the as-built runs' mean and twice their spread, is its resets against that mean. ✓
would mark a gain. There is none.

| setting | Earth | Moon | Mars | Titan | LHS 1140 b |
| --- | --- | --- | --- | --- | --- |
| ride −2 | 2↑ 1↓ · 1↑ 2↓ R167596/22 | 2↑ 2↓ · 3↑ 1↓ | 2↑ 2↓ · 2↑ 3↓ | 2↑ 2↓ · 4↑ 3↓ | 1↑ 1↓ · 0↑ 1↓ |
| ride −1 | 0↑ 0↓ · 1↑ 2↓ | 1↑ 1↓ · 1↑ 2↓ R6/3 | 0↑ 1↓ · 0↑ 1↓ | 2↑ 2↓ · 2↑ 3↓ | 0↑ 1↓ · 1↑ 0↓ |
| ride +1 | 1↑ 0↓ · 1↑ 1↓ | 1↑ 2↓ · 1↑ 2↓ | 1↑ 0↓ · 0↑ 1↓ R5/3 | 2↑ 2↓ · 2↑ 3↓ | 0↑ 2↓ · 0↑ 3↓ |
| ride +2 | 2↑ 4↓ · 0↑ 7↓ | 2↑ 2↓ · 1↑ 4↓ R9/3 | 2↑ 2↓ · 0↑ 0↓ | 3↑ 2↓ · 1↑ 5↓ | 0↑ 1↓ · 2↑ 0↓ |
| springs −2 | 3↑ 0↓ · 3↑ 1↓ | 1↑ 2↓ · 1↑ 2↓ | 2↑ 1↓ · 0↑ 1↓ | 2↑ 1↓ · 2↑ 2↓ | 1↑ 0↓ · 0↑ 2↓ R3/0 |
| springs −1 | 0↑ 0↓ · 3↑ 1↓ | 1↑ 2↓ · 1↑ 1↓ | 2↑ 0↓ · 0↑ 0↓ R5/3 | 1↑ 1↓ · 1↑ 0↓ | 2↑ 0↓ · 0↑ 3↓ |
| springs +1 | 0↑ 1↓ · 0↑ 2↓ | 1↑ 1↓ · 1↑ 2↓ | 0↑ 0↓ · 2↑ 2↓ R6/3 | 1↑ 1↓ · 2↑ 1↓ | 0↑ 1↓ · 0↑ 0↓ |
| springs +2 | 1↑ 3↓ · 0↑ 4↓ | 1↑ 2↓ R1/0 · 4↑ 1↓ | 1↑ 1↓ · 2↑ 0↓ | 1↑ 2↓ · 0↑ 1↓ | 0↑ 4↓ · 1↑ 2↓ |
| brakes −2 | 0↑ 0↓ · 2↑ 3↓ | 0↑ 0↓ · 1↑ 0↓ | 0↑ 0↓ · 1↑ 0↓ | 0↑ 0↓ · 0↑ 0↓ | 0↑ 0↓ · 0↑ 2↓ |
| brakes −1 | 0↑ 0↓ · 1↑ 0↓ | 0↑ 0↓ · 1↑ 3↓ R5/3 | 0↑ 0↓ · 1↑ 1↓ | 0↑ 0↓ · 0↑ 0↓ | 0↑ 0↓ · 0↑ 1↓ |
| brakes +1 | 0↑ 0↓ · 2↑ 0↓ | 0↑ 0↓ · 1↑ 1↓ | 0↑ 0↓ · 0↑ 3↓ | 0↑ 0↓ · 0↑ 1↓ | 1↑ 0↓ · 0↑ 1↓ R2/0 |
| brakes +2 | 0↑ 0↓ · 0↑ 2↓ R49/22 | 0↑ 0↓ · 0↑ 1↓ | 0↑ 0↓ · 0↑ 3↓ | 0↑ 0↓ · 0↑ 1↓ | 1↑ 0↓ · 0↑ 1↓ |
| diff −2 | 0↑ 11↓ · 0↑ 2↓ | 0↑ 9↓ · 1↑ 3↓ | 0↑ 7↓ · 0↑ 2↓ | 0↑ 8↓ · 0↑ 5↓ | 0↑ 6↓ · 1↑ 2↓ |
| diff −1 | 0↑ 7↓ · 0↑ 1↓ | 0↑ 6↓ · 1↑ 2↓ | 0↑ 4↓ · 1↑ 4↓ | 0↑ 7↓ · 0↑ 0↓ | 0↑ 5↓ · 0↑ 0↓ |
| diff +1 | 5↑ 0↓ · 0↑ 3↓ | 4↑ 1↓ · 0↑ 1↓ | 3↑ 0↓ · 2↑ 2↓ | 6↑ 1↓ · 1↑ 4↓ | 2↑ 1↓ · 1↑ 2↓ |
| diff +2 | 5↑ 9↓ · 2↑ 4↓ | 5↑ 1↓ · 2↑ 1↓ | 5↑ 1↓ · 2↑ 3↓ | 6↑ 2↓ · 2↑ 2↓ | 3↑ 4↓ · 0↑ 3↓ |
| gearing −2 | 7↑ 6↓ · 12↑ 2↓ | 0↑ 7↓ · 3↑ 3↓ | 0↑ 11↓ · 3↑ 5↓ R7/3 | 0↑ 13↓ · 1↑ 6↓ | 2↑ 9↓ · 2↑ 4↓ R2/0 |
| gearing −1 | 3↑ 4↓ · 9↑ 6↓ | 0↑ 6↓ · 2↑ 5↓ | 0↑ 9↓ · 2↑ 3↓ | 0↑ 11↓ · 0↑ 4↓ | 1↑ 6↓ · 2↑ 3↓ R2/0 |
| gearing +1 | 1↑ 4↓ · 3↑ 10↓ | 5↑ 0↓ · 2↑ 3↓ | 5↑ 0↓ · 0↑ 3↓ R8/3 | 10↑ 0↓ · 4↑ 2↓ R4/2 | 3↑ 2↓ · 2↑ 2↓ |
| gearing +2 | 1↑ 12↓ · 1↑ 9↓ | 6↑ 2↓ · 2↑ 6↓ | 10↑ 0↓ · 2↑ 3↓ | 13↑ 0↓ · 2↑ 5↓ | 5↑ 4↓ · 1↑ 4↓ |

- Set up for the gravity (`setUpFor`), the car is Earth's car with every speed by the square root of the gravity: its
  springs carry it at the same height, its couplings bind the wheels as much and its gears reach their limit at the
  same share of its top speed. What is best on Earth is best on each world, and on Earth the car is built for its
  stages. So no world needed another step.
- The largest moves were small and did not agree between the drivers. A step tighter in the differentials made the
  autopilot 0.03% to 0.08% quicker under most domes and the keys driver no quicker. Shorter gears made the autopilot
  0.04% to 0.11% quicker on the Moon, Mars, Titan and LHS 1140 b's open stages, and the keys driver slower on more
  races than they made it quicker (under the Moon's dome and Titan's, 1 quicker and 5 slower). Longer gears made the
  keys driver quicker on 10 of Earth's open races (median 0.17%) and the autopilot slower on 3.
- Taken ground by ground (gravel, snow, tarmac, the domes), one passed the rule: on Mars's gravel (two races, the electric car), the gears two steps shorter, while one
  step shorter made the keys driver 7% slower with 6 resets. Nine runs each of the keys driver (0.8496 to 0.8504):
  on north-cut, as built 1.216 of the pace (median) with a reset in 4 runs, shorter 1.193 with none; on mill-race,
  as built 1.259 with a reset in 6, shorter 1.268 with resets in 8. Not a gain across the stages.
- The ride height 4 cm lower once sent the electric car on Earth's mill-race into numbers that are not numbers, and it
  was reset every tick from then (R167596 in the table; see Limits).

## The wing

### With the game's drivers

The reference speeds that the autopilot, the keys driver and the rivals go by (`pace.ts: buildPace`) know no air: they
are the same with a wing or without. So these drivers take every corner as fast with the wing as without, and its
grip only adds a margin that they do not use, while its drag slows them on the straights. Nothing was gained:

| wing | Earth | Moon | Mars | Titan | LHS 1140 b |
| --- | --- | --- | --- | --- | --- |
| flat | 0↑ 0↓ · 0↑ 0↓ | 0↑ 0↓ · 0↑ 0↓ | 0↑ 0↓ · 0↑ 5↓ R6/3 | 0↑ 0↓ · 1↑ 0↓ | 0↑ 1↓ · 0↑ 0↓ |
| half | 0↑ 0↓ · 1↑ 0↓ | 1↑ 2↓ · 1↑ 1↓ | 0↑ 0↓ · 3↑ 2↓ | 1↑ 3↓ · 4↑ 2↓ | 0↑ 0↓ · 0↑ 1↓ |
| steep | 1↑ 3↓ · 3↑ 4↓ R44/22 | 2↑ 2↓ · 1↑ 2↓ | 1↑ 3↓ · 2↑ 3↓ | 1↑ 10↓ · 4↑ 3↓ | 0↑ 3↓ · 0↑ 3↓ |

Steep, the keys driver went off more on Earth's open stages (44 resets against 22 ± 8), and on Earth's ridge-road in
the electric car took 911.2 s with 22 resets against 361.5 s with none.

Since a wheel meets the ground where its line first comes into it (2026-12-10, `BEST_VERSION` v8; driving.md, "Where
a wheel meets the ground"), that race was driven at nine skills, 0.8496 to 0.8504, before and after. As built, 361.3
to 361.7 s with no reset, both. With the wing steep, before: 366.0 to 995.8 s (median 720.4), 0 to 27 resets (median
17); after: 369.2 to 898.6 s (median 397.9), 1 to 22 resets (median 2), every run slower than every run as built. So
steep still costs this driver, and less than it did. The tables and the runs in this note were measured before v8 and
have not been measured again.

### With drivers that know the air

A driver who takes each corner as fast as the wing's grip allows gains more. `--air-pace` has both drivers go by
reference speeds with the air in them: the downforce of the body and the wing adds to the weight that the tyres grip
with in a corner and under the brakes, and the drag slows the car under the brakes and takes from its push under
power. Wherever there was air, the wing at half made their reference time 0.2% to 0.4% shorter, and on Titan 1%:

| where | car | reference time saved, measured | `wingSaves` |
| --- | --- | --- | --- |
| Earth, open stages (mean of 6) | rally car | 0.31% | 0.29% |
| Earth, open stages | classic | 0.33% | 0.32% |
| Earth, open stages | front-wheel drive | 0.34% | 0.30% |
| Earth, open stages | electric | 0.27% | 0.30% |
| every dome (crater-ring, basalt-yard) | rally car | 0.28% | 0.29% |
| every dome | classic | 0.29% | 0.32% |
| every dome | front-wheel drive | 0.30% | 0.30% |
| every dome | electric | 0.24% | 0.30% |
| LHS 1140 b, open stages (mean of 6) | electric | 0.25% | 0.29% |
| Titan, open stages (mean of 7) | electric | 0.99% | 0.85% |
| Mars, open stages | electric | 0.00% | 0.004% |

Driven, with one run each, the wing at half made these drivers quicker on most races, and steep more so. Taken world
by world it did not pass the rule above; taken ground by ground it passed under three of the domes (the Moon's,
Mars's and Titan's; not Earth's or LHS 1140 b's, which are the same air and the same car at another speed) and on a
few open grounds (Earth's tarmac, Titan's snow and tarmac, LHS 1140 b's gravel and snow, of one to twelve races each).
With nine runs a race (the keys driver at 0.8496 to 0.8504; `--keys` and `--air-pace`), it went off more with the
wing on Earth's and LHS 1140 b's tarmac, was slower and went off more on Titan's gravel and snow, and was quicker with
no more resets only under the Moon's and Mars's domes, on Titan's tarmac and in 5.4 kg/m³ at Earth's gravity:

| world: stages | wing | runs each | the game's speeds: runs with a reset, resets, median time against none | speeds with the air: the same |
| --- | --- | --- | --- | --- |
| Earth: col-descent, crater-ring, ridge-road, switchbacks | none | 144 | 3, 3 | 5, 6 |
| Earth: col-descent, crater-ring, ridge-road, switchbacks | half | 144 | 8, 33, +0.00% | 8, 64, −0.25% |
| Earth: col-descent, crater-ring, ridge-road, switchbacks | steep | 144 | 15, 115, −0.01% | 18, 72, −0.46% |
| LHS 1140 b: col-descent, crater-ring, ridge-road, switchbacks | none | 63 | 0, 0 | 3, 3 |
| LHS 1140 b: col-descent, crater-ring, ridge-road, switchbacks | half | 63 | 2, 2, −0.02% | 2, 30, −0.20% |
| LHS 1140 b: col-descent, crater-ring, ridge-road, switchbacks | steep | 63 | 1, 1, −0.02% | 4, 26, −0.37% |
| Titan: col-descent, crater-ring, ridge-road, switchbacks | none | 63 | 7, 7 | 5, 5 |
| Titan: col-descent, crater-ring, ridge-road, switchbacks | half | 63 | 0, 0, +0.00% | 5, 5, −0.23% |
| Titan: col-descent, crater-ring, ridge-road, switchbacks | steep | 63 | 0, 0, +0.02% | 24, 48, −0.11% |
| the Moon: crater-ring | none | 36 | 0, 0 | 0, 0 |
| the Moon: crater-ring | half | 36 | 0, 0, −0.01% | 0, 0, −0.26% |
| the Moon: crater-ring | steep | 36 | 0, 0, −0.00% | 0, 0, −0.48% |
| Mars: crater-ring | none | 36 | 0, 0 | 0, 0 |
| Mars: crater-ring | half | 36 | 0, 0, +0.09% | 0, 0, −0.25% |
| Mars: crater-ring | steep | 36 | 0, 0, +0.07% | 8, 8, −0.12% |
| Titan: dune-corridor, frost-line, mill-race, north-cut | none | 36 | 6, 6 | 19, 20 |
| Titan: dune-corridor, frost-line, mill-race, north-cut | half | 36 | 7, 8, −0.42% | 29, 31, +1.16% |
| Titan's gravity, 1.35 kg/m³: col-descent, ridge-road, switchbacks | none | 27 | 3, 3 | 8, 8 |
| Titan's gravity, 1.35 kg/m³: col-descent, ridge-road, switchbacks | half | 27 | 9, 9, +0.00% | 9, 9, −0.19% |
| Titan's gravity, 21.6 kg/m³: col-descent, ridge-road, switchbacks | none | 27 | 0, 0 | 5, 5 |
| Titan's gravity, 21.6 kg/m³: col-descent, ridge-road, switchbacks | half | 27 | 0, 0, +0.20% | 16, 25, +0.83% |
| 9.81 m/s², 5.4 kg/m³: col-descent, ridge-road, switchbacks | none | 27 | 2, 2 | 2, 2 |
| 9.81 m/s², 5.4 kg/m³: col-descent, ridge-road, switchbacks | half | 27 | 0, 0, +0.00% | 0, 0, −0.69% |
| 4 m/s², 4.8 kg/m³: col-descent, ridge-road, switchbacks | none | 108 | 5, 7 | 0, 0 |
| 4 m/s², 4.8 kg/m³: col-descent, ridge-road, switchbacks | half | 108 | 0, 0, −0.00% | 23, 27, −0.92% |

The keys driver alone, nine runs a race at skills from 0.8496 to 0.8504, every car that runs there: outside a dome on
Titan, LHS 1140 b and the worlds of the driver's own made from them, the electric car only; at 4 m/s² and 4.8 kg/m³,
made from Earth, the air has oxygen and all four run. The median is over the races, of the median of each race's
runs.

The wing kit sits 1.55 m behind the centre of mass, behind the rear axle of every car. Its downforce goes to the rear
wheels and lifts the front: at Earth's 47 m/s, at half, the rally car's rear axle carries 8.8% more and its front
0.6% less. The car runs wide in a fast corner where it did not before. To see whether that is why, the same nine
runs were driven (the game's keys driver, Earth's ridge-road, col-descent and switchbacks, four cars, 108 runs) with
the wing's downforce put where the body's is (at the centre of mass for a car with no aero), so that it adds to both
axles alike (a copy of the vehicle with the wing's `z` and `y` moved, in a script that was not kept):

| wing | runs with a reset | resets |
| --- | --- | --- |
| none | 3 | 3 |
| half, behind the rear axle (the kit) | 8 | 33 |
| steep, behind the rear axle | 15 | 115 |
| half, where the body's downforce acts | 7 | 8 |
| steep, where the body's downforce acts | 1 | 1 |

So it is the balance. A wing that pushes on both axles, as a front splitter with the rear wing would, is not in the
game.

### Worlds of the driver's own

Five worlds of the driver's own (`--gravity`, `--air`), on north-cut, frost-line, ridge-road, col-descent and the
two domes, with the game's drivers, four more as-built runs for the noise, and the settings that the air would most
likely move: the wing, and the gears two steps longer or shorter (where the drag holds the car back, the last gear
is never reached).

| world | gears two steps longer | gears two steps shorter | wing at half | wing steep |
| --- | --- | --- | --- | --- |
| 4 m/s², 4.8 kg/m³ (from Earth) | 3↑ 6↓ · 7↑ 7↓ | 6↑ 5↓ · 3↑ 6↓ | 1↑ 7↓ · 5↑ 2↓ | 1↑ 15↓ · 5↑ 5↓ |
| Titan with 21.6 kg/m³ | 0↑ 11↓ · 1↑ 8↓ | 10↑ 0↓ · 3↑ 5↓ | 1↑ 6↓ · 2↑ 5↓ | 1↑ 7↓ · 2↑ 6↓ |
| Mars with 0.08 kg/m³ | 0↑ 10↓ · 3↑ 4↓ | 9↑ 0↓ · 0↑ 5↓ | 1↑ 1↓ · 5↑ 1↓ | 2↑ 3↓ · 2↑ 4↓ |
| LHS 1140 b at 9.81 m/s², 5.4 kg/m³ | 0↑ 7↓ · 3↑ 3↓ | 5↑ 2↓ · 0↑ 5↓ | 0↑ 4↓ · 4↑ 0↓ | 1↑ 7↓ · 2↑ 3↓ |
| 20 m/s², 0.6 kg/m³ (from Earth) | 5↑ 7↓ · 5↑ 3↓ | 3↑ 11↓ · 4↑ 8↓ | 0↑ 2↓ · 1↑ 4↓ | 0↑ 6↓ · 1↑ 3↓ |

No gain. As on the five worlds, shorter gears made the autopilot a little quicker (0.05% to 0.14% where it was) and
not the keys driver; the wing, which these drivers do not use, mostly made them slower, by up to 1% steep in
Titan's air four times over.

## The formula

`basisOf(vehicle, environment)` works out, from the car's own numbers, the gravity and the air:

- reach, the fastest the car goes there: its top speed, or where its body's drag takes all of its power (½ ρ v³ cdA =
  power), if that is less. The wing does its work at speed, so this is where it is weighed.
- grip, of the car's weight, what the wing at half pushes down with at that speed: ½ ρ v² A cl / m g. A corner taken
  as fast as the grip allows goes √(1 + grip) as fast.
- drag, of the car's power, what the wing at half takes at that speed: ½ ρ v³ A cd / power, with cd its profile's
  0.04 and the drag that its downforce induces, cl² / (π 0.85 · 4.5). A top speed is (1 − drag)^⅓ as high.
- rear and front, what the downforce adds to each axle's load at rest: grip (a + z) / a and grip (b − z) / b, with
  z = 1.55 m behind the centre of mass and a, b the centre of mass to the axles. A lever shares the load.
- gears, the speed at which the last gear or the motors reach their limit (`limitSpeed`).

`wingSaves` = 0.2 (grip / 2 − drag / 3): if all of a stage's time were spent at the reach speed, half of it in
corners, the corners would be grip / 2 quicker and the straights drag / 3 slower; the measured savings were about a
fifth of that (0.15 to 0.27 over every world and car), as most of the time is spent slower, where the wing does
little. It holds the measured cases above to a fifth.

Since 2026-12-14 each why says what is recommended and, in a clause, what the setting does here, and not the runs it
was found by: the user found the menu telling of its own making ("did not make both drivers quicker", "in 9 runs a
stage", "less than one run differs from the next"). The measurements are this note's; the menu says "No rear wing: on
loose ground it costs more on the straights than it gives in the corners", "Springs as built: change them to suit how
you drive", "Gearing as built: the last gear reaches 220 km/h, more than the 169 km/h the car reaches here" (speeds
in km/h, as the HUD has them). `test/recommend.test.ts` holds each why to naming its setting and to none of those
words. What follows is what each why said until then, and still what decides it.

The wing's why: with no air, it gives no grip. Where it would save less than one run differs from the next (0.05%,
the keys driver's median spread), it says so with the number. Elsewhere it says about what it saves (the formula is a fit in the middle of what was measured, not a bound), at what speed,
and what it adds to the rear wheels' load, the reason that the drivers went off more with it. Gravity cancels out of
grip and drag for a car set up for its world under a dome: the reach speed goes with √g and so ½ ρ v² A cl / m g is
the same, and every dome gets Earth's numbers.

The five settings' whys say the number each one is: the centre of mass's height on that ground, the gravity the
springs and the differentials are set for, the front's share of the braking, and the speed of the last gear against
the speed the car reaches. A car not set up for the world's gravity (`tools/drive.ts --setup earth`; the page always
sets it up) is told to be set up first.

`test/recommend.test.ts` holds: no wing where there is no air; every setting one that the menu offers, with one line
of why that has a number; the same answer for a world of the driver's own with a world's gravity and air; the
basis written out again from the laws; the settings as built on every world and dome, and the wing at half or none
in each case that was measured; the savings above; and, driven in the test, the game's keys driver on Earth's
ridge-road in the electric car, as built (361.5 s, no reset) and slower, off the road, with the wing steep.

## Limits

- Measured on 2026-12-08, with the cars as they were. On 2026-12-10 the engines' braking became a half to two thirds
  of what it was, and on gravel and snow the springs were made 0.65 of what they were (about three of the springs'
  steps softer, as 1.15⁻³ is 0.66), the body 17.5 mm higher and the travel to the bump stops 0.2 m (`reference.md`,
  "Validation").
  The recommendation is still the car as built, which now has those springs, but the sweeps here were not driven
  again: whether a step of springs or ride height from the new setups is a gain on gravel and snow is not measured.
  The old springs on gravel are past the stiffest step, so the driver cannot set them.
- The game's own drivers and the rivals go by `buildPace`, which knows no air, so for them a wing can only cost. A
  player who uses its grip saves up to 0.3% in Earth's air (0.4 s on crater-ring) and up to 1% in Titan's. If the pace learns the air, measure the wing again: `--air-pace` in `tools/drive.ts` is a copy of
  `buildPace` with the air in it, as `pace.ts` was on 2026-12-08, and does not follow a change there.
- One run per setting, the noise from seven. A gain smaller than 0.02% for the autopilot, or than a race's spread for
  the keys driver, would not have been seen.
- Not measured: rain, fog, night, the stages the other way, a rally (tyres that wear), a build of the driver's own,
  and two settings moved at once. The worlds of the driver's own measured are the five above, on six stages.
- The ride height 4 cm lower (`--ride -2`) with the keys driver at 0.85 sent the electric car on Earth's mill-race
  through the air for 5.9 s, its numbers went to NaN and it was reset at every tick and did not finish. Since then a
  reset puts back every number that is not finite, and the race finishes (585.1 s, 7 resets): `driving.md`, "A car
  whose numbers went wrong was put back for ever".
- The wing is recommended for a driver who uses its grip (below, "The wing that is recommended"). With the electric
  car on ridge-road, on Earth and on LHS 1140 b, that driver went off more with it; the rule does not know the stage
  and recommends it there too.
- Not driven with the wing at half and the air in the pace, nine runs a race: Earth's dome apart from Earth's open
  air (it is the same air and the same car), Titan's dome, the stages the other way, rain, fog and night.

## The wing that is recommended

Decided by the user on 2026-12-08: the menu recommends the wing for a driver who uses its grip, where the runs
favour it. The rule (`recommendedFor`): the wing at half where there is air, it saves more than one run differs from
the next (`wingSaves` at or over 0.05%), the road is sealed, and its load on the rear axle at the speed the car
reaches is at most three tenths of what the axle carries (`REAR_MOST`); none elsewhere. It is never recommended
steep: steep, the car went off more wherever that was driven. The game's own drivers and the rivals still go by
speeds that know no air, so with the wing they are slower on the straights and no quicker in the corners; the why
says "if you use its grip in the corners".

What it rests on, beside the table above (the Moon's and Mars's domes, Titan's sealed stages and 5.4 kg/m³ at Earth's
gravity quicker with no more resets; 4.8 kg/m³ at 4 m/s², rear load 34%, off in 23 runs of 108 against none;
21.6 kg/m³ at Titan's gravity, 43%, slower; Titan's gravel and snow slower): the keys driver with the air in the
pace, nine runs a race at skills 0.8496 to 0.8504, the wing at half against none, on 2026-12-08. The median time's
change, and the runs with a reset of nine (with the wing, without):

| stage | rally car | classic | front-wheel drive | electric |
| --- | --- | --- | --- | --- |
| Earth, col-descent | −0.24%, 0, 0 | −0.32%, 0, 0 | −0.28%, 0, 0 | −0.22%, 0, 0 |
| Earth, ridge-road | −0.28%, 0, 0 | −0.36%, 0, 0 | −0.33%, 1, 3 | +1.13%, 6, 2 (62 resets against 2) |
| Earth, switchbacks | −0.20%, 0, 0 | −0.28%, 0, 0 | −0.25%, 0, 0 | −0.20%, 0, 0 |
| Earth, crater-ring (its dome) | −0.21%, 0, 0 | −0.27%, 0, 0 | −0.27%, 1, 0 | −0.21%, 0, 0 |
| Earth, basalt-yard (gravel, its dome) | −0.17%, 0, 0 | −0.28%, 8, 5 | −0.15%, 0, 0 | −0.08%, 0, 0 |
| LHS 1140 b, col-descent | | | | −0.18%, 0, 0 |
| LHS 1140 b, ridge-road | | | | +0.07%, 2, 3 (30 resets against 3) |
| LHS 1140 b, switchbacks | | | | −0.21%, 0, 0 |
| LHS 1140 b, crater-ring (its dome) | −0.29%, 0, 0 | −0.36%, 0, 0 | −1.24%, 0, 0 | −0.10%, 0, 0 |
| LHS 1140 b, basalt-yard (its dome) | −0.11%, 0, 0 | −1.74%, 4, 4 | −0.11%, 0, 0 | −0.11%, 0, 0 |
| Earth, north-cut (gravel) | +55.06%, 7, 5 | −14.56%, 4, 7 | +0.53%, 4, 3 | −14.29%, 9, 9 |
| Earth, mill-race (gravel) | +6.48%, 6, 9 | +83.07%, 9, 5 | −0.27%, 2, 5 | +2.56%, 9, 8 |
| Earth, frost-line (snow) | −0.38%, 1, 3 | +1.17%, 8, 8 | −0.16%, 0, 1 | −0.43%, 8, 8 |

So the excess of resets on Earth's and LHS 1140 b's sealed stages that the table above shows is one car on one stage,
the electric car on ridge-road; elsewhere on sealed roads the wing was 0.1% to 0.4% quicker with no more runs off
(1.2% and 1.7% in two races under LHS 1140 b's dome). On gravel and snow that driver goes off in most runs with the
wing or without, and the times say nothing for the wing; on basalt-yard's gravel it was a little quicker, and the
rule leaves it out with the rest of the loose ground.

Since the recommendation now differs from the car as built on sealed roads, the menu's preset names them apart, a
choice on the recommendation takes the wing on and off as the stage's ground changes, and a best time with the wing
is kept under its own key (`+wing50`).

## The aero kit that is recommended (2026-12-15)

The kit (`driving.md`, The aero kit) is on as every car is built, at Medium, and the page's reference speeds know its
air, so the autopilot and the rivals use its grip as a driver does. Measured with `tools/drive.ts --wing off|0|0.5|1`
on Earth, Mars, Titan and LHS 1140 b, every course and dome there, the four cars (the electric car alone where an
engine cannot run), the autopilot at 0.9 and the keys driver at 0.85, one run a race at each setting: the median
race's time against the kit off, and the keys driver's resets in all (off, Low, Medium, High).

| world | autopilot: Low, Medium, High | keys: Low, Medium, High | keys' resets |
| --- | --- | --- | --- |
| Earth (32 races each) | −0.9%, −1.2%, −1.5% | −0.8%, −1.1%, −1.3% | 50, 63, 65, 89 |
| Mars (14) | −0.7%, −1.0%, −1.1% | −0.1%, −0.5%, −0.9% | 3, 12, 4, 10 |
| Titan (15) | −1.0%, −1.3%, −1.5% | −2.9%, −1.3%, −1.9% | 3, 4, 6, 8 |
| LHS 1140 b (14) | −0.9%, −1.1%, −1.3% | −0.7%, −0.9%, −1.4% | 2, 2, 4, 1 |

The autopilot had no more than two resets at any setting on any world. Mars's gain is its domes', whose air is
Earth's; in its own air the kit presses down with a sixtieth of Earth's share. With the keys driver on Earth's
col-descent, switchbacks, crater-ring and basalt-yard each setting was quicker than the one below it, for every car;
on ridge-road too but for two runs that went off (the front-wheel-drive car at Low, the electric car at High). The
other resets come from north-cut, mill-race and frost-line, where that driver goes off in most runs with the kit or
without, and one run had 42 (the front-wheel-drive car on mill-race at High). High
was a few tenths of a percent quicker than Medium for the autopilot, and for the keys driver not beyond what one run
differs from the next; it puts the kit's centre of pressure 0.24 m behind the centre of mass, and the electric car on
Earth's ridge-road went off with it (395.9 s and a reset, where Medium took 357.1 s with none; with the tyres' wear,
which moves the last bits, 378.5 s and 2.4 m off the road; held in
`test/recommend.test.ts`). So the recommendation is the kit as built everywhere, and its why says what it does there:
with no air, nothing; where at the car's top speed it presses down with less than a hundredth of the weight (Mars's
own air), that the air is too thin; elsewhere the share of the weight it presses down with flat out (`basisOf`: the
speed at which the drag of the body and the kit takes all the power, or the top speed). One run a race was taken, not
the nine of 2026-12-08: the question was whether another setting stands out, and none did.

For the fan car (2026-12-15, `driving.md`, The fan car) the line says too with what share of its weight its fans press
it, at any speed and whatever the kit's setting, in the world's air and on the car as it is built (on Earth 140%; on
Mars, set up for it, 6.2%; on Titan built for Earth, 1000%; 150%, 6.5% and 1100% until the fan car's fans and its
stronger brakes and springs had a mass, 2026-12-17), or that with no air they do nothing; the kit's own share
then drops "shared as the weight is", so that the line keeps to one line of the card. Nothing else was recommended
otherwise for it until the fan force was measured at each step (2026-12-20, "The fan force", at the end), and since
then both lines give the share at the force recommended, of the car's weight with its kit.

## After the road's width varied (2026-12-15)

The kit's settings driven again on the roads of varying width (stages.md, The road's width), all courses and cars, the
keys driver's resets with the kit off, Low, as built, between and High: Earth 22, 29, 30, 38, 22; Mars 4, 7, 9, 12, 6;
Titan 5, 4, 4, 11, 11; LHS 1140 b 6, 3, 2, 4, 5. The autopilot had none at any setting. So what spoke against High on Earth
(89 resets against 63) is gone, and on Titan it stands: there the electric car on RIDGE ROAD takes 960 s at High and goes
5.7 m off the road, 951 s as built and stays on it, which the test now holds in place of the same on Earth. The
recommendation was left as built everywhere. Not done: the rest of the setup measured again on these roads.

## The motors and the battery (2026-12-17)

Since later that day twice the stock power is recommended on Titan (`driveOf` in `recommend.ts`), as the user asked after
DUNE CORRIDOR was laid for it ("make the engine stronger for recommended for Titan setup, at least for that track"): for
every electric car on that road, full, sprint and reverse, and for the fan car on every road there. The rule does not name
the world: the drag takes all of the stock power below the car's top speed, the car is set up for the gravity, and the road is
laid for its world (`StageDef.laying`) or the car has fans. CRATER RIM, with no air, keeps Stock. A rally has one setup
for all of its stages, by its first, and none begins on Titan, so each keeps Stock. Measured with `tools/drive.ts --drive`, one run each:

| on DUNE CORRIDOR, 16 runs each (8 skills, both ways) | stock | twice | four times |
| --- | --- | --- | --- |
| electric: autopilot, keys; resets with keys | 6677, 7029 s; 2 | 6135, 6774 s; 4 | 6151, 7306 s; 36 |
| Titan rover | 6454, 7046 s; 3 | 6252, 6908 s; 11 | 6507, 7261 s; 23 |
| fan car | 6027, 6117 s; 0 | 5119, 5268 s; 0 | 4631, 5017 s; 5 |

The top speed at the autopilot's 0.9 goes from 51 to 62 km/h in the electric and the fan car and from 59 to 66 in the rover.
The rover gains least, 2 to 3%, for more resets; it is recommended there too since the user asked for it. On Titan's
eight other courses both ways, twice the power made the electric car 2.7% quicker with the autopilot and 1.9% slower with
keys, with 19 resets in place of 6, and the rover alike (24 for 5), so Stock stays there; the fan car was 9% and 8% quicker
with none. The rivals drive the same build, so they are quicker too. A best time is kept for each step. What
follows is how it was until then.

An electric car's motors and battery (`cars-and-worlds.md`, The motors and the battery as a setting) were recommended
as built for the world, Stock, everywhere (`Recommended.drive`, 1). With `tools/drive.ts` the electric car was at most
3.6% quicker with more power (on Titan), and the driver with keys left the road far more often (on Titan 3, 13 and 22
times in nine stages at 1, 2 and 4 times the power); less power was slower everywhere. The fan car is not so: on
Titan it was 9.8% and 16% quicker at twice and four times the power, and the driver with keys left the road no more
often (none at any step); Stock is recommended for it too, as chosen, and left to the user (`docs/PLAN.md`,
Decisions for the user). Its why
says the power and the pack, that they are sized for the gravity here, and for how many minutes the pack feeds the
motors flat out.

## The fan force (2026-12-20)

As the user asked ("check the recommended settings for the fan car at the different worlds"), after asking whether the
fan car is slower than the electric car on the Moon. It is, by little, where there is no air: set up for the Moon, on
its seven open courses the autopilot's times add up to 0.3% more (15.7 s over 5023 s, at most 6.4 s on COL DESCENT),
as its fans press with nothing there and it carries 66 kg more (1140 kg against 1074); the keys driver's runs scatter
both ways by their resets. Under the Moon's domes it is 25 to 33% quicker at the stock force.

Measured with `tools/drive.ts --fans`, set up for each world's gravity: the fan car at every step of the setup, 50% to
400%, at the stock motors and twice them (`--drive`), on every course of the five worlds (open and under the domes)
both ways, the autopilot at 0.9 and the keys driver at 0.85: 2,464 races. Past 400%, which the setup does not offer, 600%
and 800% under the Moon's and Titan's domes and in Titan's air, 104 races more. The sums of the times, against Stock:

| | the air allows | 150% | 200% | 300% | 400% | energy, Stock to the strongest |
| --- | --- | --- | --- | --- | --- | --- |
| Moon, under the domes | 7.7 × | −6.0, −6.9% | −10.0, −11.5% | −14.5, −17.5% | −16.6, −20.9% | 4.1 to 8.5 kWh |
| Mars, under the domes | 3.15 × | −6.0, −6.8% | −9.9, −11.5% | −14.7, −17.5% | not offered (315%: −15.4, −18.2%) | 9.8 to 16.9 kWh |
| Titan, under the domes | 9.3 × | −6.1, −6.9% | −10.0, −11.5% | −14.4, −17.4% | −16.4, −20.9% | 3.4 to 7.1 kWh |
| Titan's air, motors twice (as recommended) | 15 × | −5.4, −6.0% | −8.9, −10.0% | −12.8, −14.6% | −14.6, −17.0% | 48.7 to 67.9 kWh |
| Titan's air, stock motors | 15 × | −3.9, −4.6% | −6.1, −7.2% | −7.6, −9.5% | −7.0, −9.7% | 34.8 to 52.3 kWh |

(the autopilot, then the keys driver). No reset at any step above Stock in these places; at Stock, with the motors
twice, one with keys under the Moon's domes and one under Titan's. At the strongest step every course was quicker both
ways with both drivers: under the domes by 14 to 23%, in Titan's air with the motors twice by 4.9% (DUNE CORRIDOR, where
the car runs at its top speed) to 23% (SWITCHBACKS). What it costs: 1.4 to 2.1 times the energy, with the pack giving
all its current in every race (in Titan's air its cold pack's 0.67, at Stock as at 400%); the brakes within 3 °C or
cooler (with the autopilot up to 17 °C cooler); the tyres warmer (under the Moon's domes 28 to 40 °C, Mars's 43 to 63
°C) and their tread worn up to 1.8 times as fast, at most 1.02% a race. Past 400%: under the Moon's domes the autopilot
−16.0% at 600% and −12.7% at 800%, the keys driver −24.0 and −24.3%; under Titan's the same to 0.2; in Titan's air, the
motors twice, −15.1 and −13.8%, −18.4 and −17.9%. The motors' power holds the car on the straights, so the setup's steps
stay as they are.

Where the air allows no more than Stock, the lower steps were slower or within the noise: on Earth at 50% 10.8% and 30%
slower, the keys driver off the road 17 times where at Stock never; on LHS 1140 b, whose fans press with all its air
allows, 61% of the weight, less than the force set up for its gravity, 75% the same as Stock and 50% up to 1.1% slower; on
Mars's own air and in the Moon's vacuum, where the fans press with 7% of the weight or nothing and a lower step only
builds the car for less load, the autopilot the same to 0.1% and the keys driver's runs both ways (on Mars at 50%, 2.1%
quicker with 2 resets for 7 at the stock motors, 4.0% slower with 23 for 13 at twice). So Stock stays there.

The rule (`fansOf` in `recommend.ts`): on a car set up for the gravity, the strongest step of the setup's that is at
most what the air lets the fans press with (`fanReach` over the force), and at least Stock. A car built for another
gravity keeps Stock, as for the motors: it was not measured. Its line says with what share of the car's weight the
fans press at that step and at Stock ("Fan force at 400%: the fans press with 560% of the car's weight, where stock is
140%, for more grip in every corner."). That share, and the kit's line's, are now of the car's weight with its kit, as
the setup's card of the fan force has it ("Presses with 10.2 kN, 5.6 × its weight"): the line said 570% there, of the
car without it; on Earth 140% either way. Seen on the setup's screen in headless Chrome under the Moon's dome, the
preset Recommended for the Moon with the fan force at 400%. A rally takes its first stage's recommendation for all of
its stages, as before, and on a stage whose air allows less the force is held to it (`choice.ts`: `fansIn`): UNDER
GLASS, which begins under the Moon's dome, has 400% there and under Titan's, 315% under Mars's (measured above) and
Stock under LHS 1140 b's. The rivals
drive the same build, so they are quicker there too. A best time is kept for each force (`+fans400`), so none changes.

`test/recommend.test.ts` holds the step from the fans' law written out again for every world, dome and world of the
driver's own, every car, set up or not; the measured steps on the five worlds, the choice getting all of that force,
and the two lines' shares; and the autopilot under the Moon's dome on BASALT YARD more than a tenth quicker at the
force recommended, with no reset. Eight errors put in on purpose (always Stock, a car not set up, the run's air
ignored, a step past what the air allows, the kit's line at Stock, the Stock share, the weight without the kit, the
recommendation as it was) each made a test fail.

## On a portal track (2026-12-21)

Since the car became one car with one setup through every world of a portal track (`portals.md`, One car through every
portal), its setup has one more setting there, Built for: the world whose gravity the car is set up for, of those whose
build carries it on the track's heaviest (on both tracks Earth and LHS 1140 b). The recommendation there is not this
note's formula, which reads one world's gravity and air: `portalRecommendedFor` in `recommend.ts` gives the car as it
is built, for its own world, with every setting at its stock, and the preset's card is titled for the track and says
first what the build is for. Measured with `tools/portals.ts` over both tracks with both drivers, by this note's method
(quicker for both, no more resets, every run finished): built for LHS 1140 b neither the electric car nor the fan car
gained, and no step of any other setting gained on WORLD LINE; on WORLD HOPS the fan force at 200% and more did, by
0.3% and 4.1%, and on WORLD LINE it had the keys driver put back nine times as often. The tables are in `portals.md`.
The car recommended there, the fan car, is marked in the cars' list (`PORTAL_CAR`).
