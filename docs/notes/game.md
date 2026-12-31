# The game around the driving

The choice and its address, a rally as an event, rivals with a character and the driver's setup. The cameras,
replays and ghosts are in cameras-replays-ghosts.md.

## The choice and its address

The menu itself, its screens, keys and look, is in `menu.md`. A choice is pure data (`src/game/choice.ts`):
`choiceOf` reads it from the address's keys (`CHOICE_KEYS`: stage, world, car, wing, weather, hour, setup, rally,
day, land, reverse, the setup's five, ride, springs, brakes, diff and gearing, and the fourteen of the driver's own
things: see Own), `paramsOf` writes it back with the first choice's values left out (so the first choice is the bare
address), `resolve` says what it runs (the course and the course on the world's land, the air under a dome or in the
weather and the hour, the car that runs and the car set up for the world with its wing, why a car or a weather is not
offered, and the best time's key), and `rowsOf` and `stepRow` give each thing to choose and step through it, passing
over what is struck and round past the ends; the menu (`src/game/menu.ts`) builds its screens on them.
`test/choice.test.ts` holds that every address in this file, and some that name things wrongly, resolve as the page
resolved them before the menu (its code kept in the test word for word), that a choice goes to its address and back,
and the rows on the Moon and under a dome. The page (`src/main.ts`) builds a run with `begin(choice)` without
loading the page again: the stage, the picture (`view.show` frees the stage it replaces: after ten changes of stage
the graphics card holds what it held before them), the panel, the best time and a race waiting to start. START
writes the choice into the address (`history.replaceState`): the page's own keys, such as `auto`, `camera` and
`gearbox`, stay, and `at` and `check` are dropped. A bare address opens on the menu, on the setup recommended for its
choice; one that names a choice, `auto` or `at` starts that run at once, so `tools/smoke.mjs --query` runs as before.

## A rally as an event

The stages that share a set of tyres, with a service after them, are a loop in the code (`RallyDef.loops`) and a
section on the page ("6 stages in 2 sections", "Start section 1", "Service after section 1 of 2"): the user found
"loop" unclear on 2026-12-12 and chose "section", the word a rally's rules use for a part of it between two
regroups or services (from memory, not looked up).

`src/game/rally.ts`: a rally (`RALLIES`: since 2026-12-17 the four of Four rallies, below; until then first FOREST AND
HILLS, north-cut and mill-race then ridge-road and switchbacks, and SNOW AND ICE, frost-line and col-descent then
north-cut and switchbacks; in the first two each loop needs other tyres than the other)
is driven in the car chosen in the menu (and until 2026-12-14 in the world chosen there: see Rallies whose stages fix
their own world and weather), its stages one after the other with one time (`rallyTime`: the
stages' times with their penalties, and the lateness at service). Before each loop the driver fits a set of tyres for
one surface (`Vehicle.fitted`: on another surface's road they grip as that surface's own tyre does, less a tenth,
`OTHER_SURFACE`, the same rule as past a change of surface, and warm as their own compound; the pace knows; unset, the
stage's own, so every number of the reference is as it was) and carries 0 to 2 spare wheels (`withSpares`: 20 kg each,
1.9 m behind the centre of mass, in the mass and in the pitch and yaw inertia; both chosen, the mass quoted from
memory). What a stage leaves on the car stays for the next (`Carried`: the bodywork, the steering's pull, the broken
parts, the coolant and the battery's charge; the brakes and the tyres cool to the air's temperature between stages); a
new set of tyres has no flat. On a stage, with the car standing, F (X on a gamepad) fits a spare in place of the worst
flat tyre and puts 2 minutes on the clock (`SPARE_TIME`, chosen). Between the loops, a service of 30 min (chosen): the
driver chooses the repairs (a damper 8 min, a rear arm 12, the radiator and its coolant 10, the gearbox 20, the
bodywork and the steering 15, each chosen; the battery by a 50 kW charger, from what it holds to its start's share),
and each minute or part of one past the budget costs 10 s (as the world championship's rules have it, quoted from
memory). In a rally a stage is driven once: Enter after it goes on, and Enter while paused does not start it again.
The page (`src/main.ts`) shows a rally in screens of its own (see `menu.md`): a rally opens on its first loop's tyres
and spares; after each stage, Enter goes to the next, to the service or to the result, which lists each stage's time
and keeps a best time for the rally, the world and the car (none with `auto` or `at`). Esc from a rally's screen opens
the menu, and Esc there goes back to it. `?rally=round-the-clock` names a rally in the address (the menu writes it); with
`?at`, each of its stages starts there. `test/rally.test.ts` holds a loop driven by the autopilot with the damage of
its first stage still on the car in its second, the service's repairs and lateness and the charger, the spare, and the
fitted tyres' grip on tarmac and on switchbacks' two surfaces; `npm run smoke` drives the first rally (FOREST AND HILLS
until 2026-12-17, ROUND THE CLOCK since) through its four stages from 10 m before each finish
(`?rally=round-the-clock&auto=0.9&at=99999`), with two spares, the service and
tarmac for the second loop, to the result. The checks before it: the compound scaled by the gravity (`driving.md`,
Tyres and energy), so that a loop's set of cold tyres is drivable on every world. A rally's best time is kept under
one key for the whole rally (`rallyKeyOf`: the world in the weather and at the hour that any of its courses offers),
whichever stage is chosen. F works before GO too, for a flat that the last stage left (the time goes on the clock).
The smoke also drives a rally with the keys: before GO a flat, which F mends; a damper broken on the first stage that
the second still has, and that the service repairs (`--service-shot` takes its picture); `window.hairpin.car()` hands
the smoke the car. A limit: ice grips every tyre alike (`MU_ICE` in `underfoot`), so a set of snow tyres gains nothing
on col-descent's ice, where studded tyres would.

## Rivals with a character

`src/game/rivals.ts`: twelve rivals (`RIVALS`), each with a speed (`base`, a factor of the pace's time at `PAR`, 1.12),
a factor for each surface (on a road that changes its surface, the two by length) and for some worlds (L. AKERVIK is
quicker where the gravity is low, D. FORSMARK on LHS 1140 b, N. ILVES slower on every world but Earth), and a `risk`,
mistakes in a kilometre on the average (R. CASTELLAN is as quick as the next but makes 0.3 a kilometre, and so does
C. OKAFOR, in a first season; the rest 0.02 to 0.15). The first seven take 1.06 to 1.52 of the pace's time before
their mistakes. Five more were added on 2026-12-14 (`docs/PLAN.md`, 7), since the user, after the playtest of
2026-12-09, wanted rivals an average driver can beat: S. BRANDT, A. MORLEY, N. ILVES, C. OKAFOR and H. LUNDIN, at
1.60 to 2.11 of it (`base` 1.43 to 1.88). Measured with `tools/drive.ts` on the three stages of `STAGES` in the rally
car that day: the autopilot at 0.9 of the pace took 1.12 to 1.14 of its time, and the driver with keys at 0.85 took
1.16 and 1.31 on two of them and 1.81 on north-cut, where it was put back on the road five times. So the five are
slower than both on a clean run, and the slowest is behind the driver with keys who was put back five times. Their number on a stage is
Poisson's for the risk times the length; each is at a place along the stage drawn evenly, costs 2 to 12 s (`MISTAKE`)
divided by the speed scale (longer where everything is slower), and ends the rival's run with a chance of 0.08
(`RETIRE`); every number is chosen. The draws come from a stream of the rival's own, seeded by the stage's seed, the
world's id (in its weather and at its hour) and the rival's name, so the same stage on the same world gives the same
times, and a rival added or the list reordered leaves the others as they were. A rival's time at each split and at the
finish is the pace's time to that place (`paceTime` in `pace.ts`, the same sum as `refTime`, which it equals at the
finish to the last bit) times their factors, with the mistakes before it; from a retirement on, Infinity (null in the
reference). They are worked out when the race is made (`race.rivals`), from the pace of the car the driver chose: in a
rally, the car without the tyres and spares the driver fitted (`createRace`'s `rivalCar`), so that gravel tyres on
tarmac slow the driver and not them. They stay times and not inputs, as the determinism findings ask. The standings at
the finish read them (`standings(rivals, time)`; a rival who retired is last); at each split the message says the
place and the gap to the rival just ahead, or in first place to the one just behind (`gapAt`; "Split 1 · 02:13.4 −0.6
· 3rd, 1.2 s behind M. VIRTASALO"). A rally keeps each stage's rival times (`StageTime.rivals`) and adds them up
(`rallyStandings`, `totalStandings`: a rival who retired from a stage is out of the rally, and the driver's total has
the lateness at service in it); the service's and the tyres' screens say the place after each stage, and the result
lists the standings with the gap to the first (in minutes from a minute on). Over the eight courses on the five
worlds, with each world's car, 14 of 280 runs of the first seven rivals end in a retirement. E. HALLGREN, clean, is quicker than the
autopilot at 0.9 on every surface (1.04 to 1.10 of the pace), so the autopilot is first only where he makes a mistake:
`test/worlds.test.ts`, `vehicles.test.ts` and `domes.test.ts` now take places 1 to 4. `test/rivals.test.ts` holds
`paceTime` against `refTime`, a rival with no mistakes to the last bit (by surface, by world and past a change of
surface), the mistakes' mean (to 15% over 400 rivals) and the retirements' count, the cost under a low gravity, the
draws' independence, the rivals unchanged by the driver's tyres and spares, the gaps at a split, and a rally's totals;
`npm run smoke` checks the first split's message (`--split-shot` takes its picture) and the rally's standings on its
result.

## The driver's setup

(The build, of mass, power and grip, is set on a screen under the cars since 2026-12-11, not on the setup's:
`menu.md`, The rest of the menu around the racing.)

`withTune(vehicle, tune)` in `vehicle.ts` (`Tune`: `ride`, `springs`, `brakes`, `diff`, `gearing`, each a whole step
from −2 to 2; as built, all 0, it gives the car itself): the ride height 2 cm a step (each surface's `cgH`: the
springs as long as they need to be, so the body and its centre of mass rest higher); the springs and the anti-roll
bars 15% stiffer a step and the dampers by its square root, so that they damp the bounce as much as a share of
critical (the ride height stays, as the springs' length is made for it); the front's share of the braking torque 3
points a step, the total as it was; the differentials' couplings and their limits 60% stiffer a step (the centre one
too); the final drive, or each motor's reduction, 6% shorter a step. Every step is chosen. It applies after
`setUpFor`, so on another world it moves the car set up for that world. The pace knows none of it (it knows neither
the springs, the brakes' balance, the couplings nor the gears), and the rivals drive the car as built
(`Run.rivalCar`). The choice has a key for each in the address (`?ride=1&springs=-2&brakes=2&diff=-1&gearing=1`), and
a best time with a setup is kept apart (`+ride1+springs-2…` after the car in the key; as built, the key is as it was).
The menu's setup screen has a row for each (`tuneRows`, `tuneWhy`: its five steps named, the brakes by the front's
share; see `menu.md`). `test/tune.test.ts` holds that as built is the car itself and its key and address are as
before, the address and the key with a setup, that the ride height raises the car at rest by its steps and the springs
leave it where it was (to 0.1 mm), the dampers' share of critical, the brakes' total and share, the couplings and the
gearing, that each setting changes a short run on the pad, and that the autopilot drives crater-ring at each extreme
of each with no reset in 1.05 to 1.25 of the pace; on the Moon's north-cut the electric car at each extreme drove it
in 1.135 to 1.136 of the pace with no reset. `npm run smoke` opens the setup from the menu, makes the springs stiffer,
goes back and drives (`--setup-shot` takes its picture).

Since 2026-12-17 an electric car's setup has its motors and battery, as one setting of five steps, each a share of the
power it has for the gravity with a pack to match, and the car's mass with them; as built (Stock) they are sized for
the world's gravity, and the car is 300 kg lighter on the Moon, Mars and Titan and 360 kg heavier on LHS 1140 b than
it was (`cars-and-worlds.md`, The motors and the battery as a setting). The recommendation keeps Stock.

## The driver's aids at their levels

Since 2026-12-11, at the user's request (`docs/PLAN.md`, C): the aids that a driver can turn in a real car, set in the
menu, also over a paused run. `src/game/assists.ts`; the row Assists opens its screen, on the hub and on the pause.
While driving they are set from the gamepad's d-pad, or with the keys 1, 2 and 3 (`menu.md`: The rest of the menu
around the racing).

- Three aids, each Off, Low, Standard or High. The anti-lock (`Options.abs`) and the traction control (`Options.tc`)
  take a share of the slip at which the tyres grip best: the aid lets a wheel reach that share of what Standard lets
  it (1.7 times the peak's slip under the brake; the peak's slip under power, with nothing left at twice it) before it
  steps in. Low is 1.6 and 2, High 0.8 and 0.8, Off none of the aid. The steering help (`Options.aid` with a gamepad,
  `aidKeys` with the keys) is 0, 0.5, 1 or 1.5 of Standard's share (0.4 and 0.85). The levels are chosen.
- Standard gives the step no number at all, and the step reads the old expression where none is given, so the
  reference holds (`npm run record -- --check`).
- Measured on 2026-12-11, in Node, from rest flat out for 3 s and then the brake to a stop, on RIDGE ROAD (tarmac):
  the mean of the most a wheel slips, Off / Low / Standard / High, is 0.10 / 0.09 / 0.07 / 0.06 for the
  four-wheel-drive car and 1.04 / 0.19 / 0.10 / 0.09 for the electric car; the least a braked wheel rolls, of the
  car's speed, is 0 (locked) / 0.66 / 0.77 / 0.80 and 0 / 0.63 / 0.75 / 0.79. At High the rear-wheel-drive and the
  front-wheel-drive car are slower off the line on tarmac (10.6 and 11.2 m/s after 3 s against 15.0 and 12.9): High
  was 0.6 at first, which held them to 7 to 8 m/s, and was raised to 0.8. On gravel the front wheels lock on the
  straight at every level, as the brake aid means them to (driving.md: the heap).
- They are the page's (`prefs.ts`), not the choice's: kept between visits, not in the address. A change reaches the
  car behind the menu at its next tick (`race.opt`).
- Best times: one for each course, world and car whatever the aids, as the user decided on 2026-12-11 (before, each
  combination of levels had a key of its own, `|aids:…`, and a run in which a level changed kept none; times kept
  under such keys are no longer read, and those at Standard are where they were). A best time holds the aids it was
  set with as the page writes them (`Best.aids`: "Standard", "TC Off · Anti-lag off", or "changed on the way" for a
  run or a rally in which a level changed after it began), a card in the menu says them under the time ("Set with"),
  and a finish that does not beat a best set with other aids says which. So there is one ghost too, the best run's.
  A time from before has no aids to say. "Standard" is what the page starts with: since 2026-12-14 that has the
  anti-lag on, and a car with a turbo says "Anti-lag off" where it is off; a time kept before then says "Standard"
  with it off and "Anti-lag" with it on, and is left as it was written.
- `?aids=0` still takes every aid away, and `?aid=` is over the steering help's level; both keep no best time.
- Seen in headless Chrome at 1280×720: the screen with its three gauges and the card; the smoke sets the traction
  control off over a run and reads what the step is given. Not driven by hand at any level but Standard.
- On the same screen, under Turbo, until 2026-12-14: the anti-lag, on or off, struck out for a car with no turbo
  (driving.md: Anti-lag). It is the setup's since then (The anti-lag in the setup, below). It started on that day, as
  the user asked; it started off before. The page keeps every setting whenever one
  changes, so a store from before held the anti-lag off whether the driver chose it or not: the store has a version
  since then (`v` 2 in `hairpin-theory/prefs`), and one with none is read with the anti-lag on and the rest as kept
  (`test/prefs.test.ts`). A driver who had turned it off before has it on once more. Since it went to the setup a
  kept one is not read at all.
- Not done: the brakes' balance and the differentials on the same screen (they are in the setup, which a run is built
  with); a key or a button that changes a level without the menu; the level on the HUD.

## Damage as a setting (2026-12-14)

The user chose on 2026-12-14 (`docs/PLAN.md`, AY): Realistic, as the car was hurt before, or Gentle, a hit hurting
the car as one at half the speed would (`driving.md`, Damage as a setting). Chosen without the user, as the plan left
it to decide:

- It is one of the page's settings, as the aids are (`prefs.damage`, 0 Realistic and 1 Gentle), on the Assists screen
  under Damage, kept between visits and not in the address; the page starts with Realistic, so a store from before
  reads as Realistic. A change reaches the car behind the menu at its next tick, and a run in which it changed after
  GO says "changed on the way", as for the aids.
- One best time whatever it is, as for the aids (the user's decision of 2026-12-11): the time says what it was set
  with ("Damage gentle" under Set with, beside "TC Off" and the like; `assistText`).
- A lesson fixes it at Realistic with the rest (`lessonAssists`): JUMPS is judged by the damage.
- Not set while driving: the keys 1 to 3 and the d-pad are the aids'.
- Tests: `test/assists.test.ts` (Realistic gives the step nothing, Gentle `harm` 0.5, and the words),
  `test/prefs.test.ts` (kept and read back; a store from before is Realistic), `test/menu.test.ts` (the row, its
  steps, the hub's Assists row saying "Damage gentle"). The smoke reads the row at Realistic.

## The anti-lag in the setup (2026-12-14)

The user's choice of 2026-12-14 (`docs/PLAN.md`, AP): the anti-lag is a strategy of the engine, not an aid to the
driver, so it is set in the setup. A real rally car's driver chooses a stage map or a road map for the engine from
the cockpit, with no mechanic (the Peugeot 208 T16's user guide of 2015, read on ManualsLib on 2026-12-14).

- It is part of the choice (`Choice.antilag`), on as the car is built: the address has `antilag=0` where it is off
  and nothing where it is on, so a bare address and a last drive kept before have it on. The setup's screen has a row
  for it under Engine for a car with a turbo (the four-wheel-drive car) and none for the others; ← → set it, and a
  change makes the setup the driver's own, as the other rows do. Stock has it on, and so does the recommendation on
  every world (`Recommended.antilag`; chosen without the user: it costs nothing that a stage counts, and holds the
  boost out of every corner wherever the engine runs); the recommendation's card says "Anti-lag on: the boost is there
  at once out of every corner."
- One best time whatever the anti-lag, as before: it is not in a best time's key (`carKey`), and the card says what
  the time was set with ("Anti-lag off" under Set with). The run's anti-lag is the choice's (`assistsNow` in
  `main.ts`), with the driver's aids beside it in `assistText` and `assistOptions`.
- Set in the setup only: 4 and the d-pad no longer switch it while driving (4 says "The anti-lag is set in the
  setup."), the Assists screen has the three aids alone, and the panel of the aids while driving has no row for it.
  In practice it is set from the pause's setup, as the rest of the setup is, and the run goes on with it from where
  the car is. The page's settings no longer keep it (`prefs.ts`), and one kept before is not read: a driver who had
  turned it off on the Assists screen has it on again, in the setup.
- The physics is as it was: the reference and `?check` drive with `Options.antilag` off as before (`npm run record --
  --check`: unchanged), and `BEST_VERSION` stays.
- Tests: `test/menu.test.ts` (the address, the key, the presets, the setup's row for the turbo car alone, ← making
  the setup the driver's own and the presets putting it on again, the Assists screen without it);
  `test/assists.test.ts` (the panel, and the aids with no anti-lag saying nothing of it); `test/prefs.test.ts` (a kept
  one not read). With the address not writing `antilag=0`, the menu's test failed. The smoke presses 4 while driving
  and reads the message and the step's options, unchanged.

## Rallies whose stages fix their own world and weather

Since 2026-12-11, at the user's request for more varied rallies, some that make the most of the differences between
stages, worlds and weathers and some with a theme (`docs/PLAN.md`, G). `LegDef` in `src/game/rally.ts`; `resolve(c,
leg)`, `rallyRuns` and `legLine` in `choice.ts`.

- A stage of a rally is a course, and what that stage fixes whatever the menu says: its world (as that world is: no
  gravity or air of the driver's own), its weather, its hour, that it is driven the other way, or that its sprint is
  driven. Until 2026-12-14 a stage given by its course's id alone was the course as the choice had it, as in the
  first two rallies. Since then every stage has its world, its weather and its hour (`legOf`: what a definition
  leaves out is Earth, a clear sky and the day), as the user chose after a review of the menu, so that the menu has
  no row for what a rally fixes (`menu.md`, A row for each thing to choose). A rally's key no longer changes with
  the choice's world, weather or hour (`test/choice.test.ts`).
- `resolve(choice)` of a rally's choice runs its first stage, and `resolve(choice, leg)` that stage; the run's
  `choice` stays the rally's, so nothing that a stage fixes reaches the address or the menu's choice (before, the
  page drove each stage by writing the course into the choice's `stage`). The car is set up for the gravity of each
  stage's world as it is for any run there.
- A car is refused for a rally if any of its stages refuses it, so that one car drives them all: FIVE WORLDS is the
  electric car's only. The best time's key is the rally's, by its first stage's world and conditions and the car.
- The rallies (eight, until 2026-12-17: see Four rallies): FOREST AND HILLS and SNOW AND ICE as before; FIVE WORLDS (NORTH CUT on Earth in rain, CRATER
  RIM's sprint on the Moon, MILL RACE on Mars in a storm of dust; DUNE CORRIDOR's sprint on Titan, RIDGE ROAD on
  LHS 1140 b); UNDER GLASS (the two dome courses on the Moon and Mars, then on Titan and LHS 1140 b: Earth's air
  under four gravities, every car); ALL WEATHERS (Earth in rain, fog, a low sun and at night); SPRINT CUP (six
  sprints); THERE AND BACK (NORTH CUT and RIDGE ROAD, each and then the other way); TARMAC NIGHTS (tarmac, at a low
  sun and at night). The stages and their order are chosen.
- Driven from start to end by the autopilot at 0.85 of the pace, in Node, each with no reset: UNDER GLASS 17 min,
  ALL WEATHERS 26, SPRINT CUP 13, THERE AND BACK 23, TARMAC NIGHTS 24. FIVE WORLDS took 43 min with the Moon's and
  Titan's whole stages (12 and 13 min each, at those worlds' speeds), so those two are their sprints; the electric
  car ended each stage with 0.70 to 0.88 of its charge. `test/rally.test.ts` holds that what each stage fixes is
  offered there, that one car runs every stage, and drives two stages of UNDER GLASS on two worlds.
- Seen in headless Chrome: the Event screen's list and FIVE WORLDS' stages on the Stage screen, each with its world;
  UNDER GLASS from the end of its first stage (the Moon's dome) on to its second, which is shown and named as on Mars
  under a dome, with no error. The status line said of FIVE WORLDS' first stage that Earth's air has too little
  oxygen (the refusals are the rally's, not the stage's): it now says that some of the rally's stages have too little.
  Not driven by hand.
- Limits: a loop's tyres are chosen once though its stages may be on different worlds' ground (the screen lists
  them); the rivals' field is the same on every world; a rally of the driver's own is not there.

## Four rallies (2026-12-17)

The user, asked whether the rallies and WORLD LINE should use the new roads of the Moon, Titan, Mars and LHS 1140 b: "Yes,
and if anything, fewer rallies but make them more varied, themed and fun." Six of the eight were on Earth alone, and none
went on the worlds' own roads but in sprints. So four, each with one idea (`RALLIES`); the stages, their order, weather and
hours are chosen:

- ROUND THE CLOCK (Earth, every car): a day, from NORTH CUT in rain and MILL RACE in fog on gravel, to SWITCHBACKS under a
  low sun (its road turning to gravel past the hairpins, on the section's tarmac tyres) and COL DESCENT by night. It takes
  in FOREST AND HILLS, ALL WEATHERS and TARMAC NIGHTS. The first in the list, and the one the smoke drives.
- SNOW AND ICE (Earth, every car): FROST LINE in fog and then the other way at night, on snow tyres; then COL DESCENT's
  sprint, with its ice, under a low sun, and RIDGE ROAD's sprint the other way at night. It takes in THERE AND BACK and
  SPRINT CUP. The shortest, about 15 minutes.
- FIVE WORLDS (the electric car and the fan car): each world's own road, and Earth's NORTH CUT: CRATER RIM's sprint on the
  Moon, NANEDI CANYON on Mars in a storm of dust; DUNE CORRIDOR's sprint on Titan, ICE COAST on LHS 1140 b. The Moon's
  and Titan's are their sprints, as the whole roads take near 7 minutes there.
- UNDER GLASS (the domes, every car), as it was.

The cars made for one world run none of them, as before: a rally on one world would drive its one own road again and again.

- A rally's best time is kept under its revision too (`RallyDef.revision`, in `rallyKeyOf`'s key: `rally:five-worlds@2/…`),
  raised when its stages change, so that a time over the old stages is not shown as one over the new; the id stays, so
  an address that names it still does. SNOW AND ICE, FIVE WORLDS and WORLD LINE are at 2; UNDER GLASS keeps its key and
  its times. The address of a rally that is gone (`?rally=forest-hills`) chooses no rally, as any unknown id does.
  `BEST_VERSION` stays.
- Driven whole in Node, the autopilot at 0.85, the car carried from stage to stage, every repair at service, no reset:
  ROUND THE CLOCK 24.0 min in the rally car (340, 267, 307 and 526 s) and 25.1 in the front-wheel-drive car; SNOW AND
  ICE 14.6 in the rally car; FIVE WORLDS 20.5 in the electric car (306, 162, 355, 155 and 253 s) and 18.0 in the fan car.
  The test's driver with keys at 0.85: ROUND THE CLOCK 6 resets, all on MILL RACE in fog after NORTH CUT in rain had
  damaged the car to 0.75; SNOW AND ICE 1 in the classic car; FIVE WORLDS 3, one on each of the first three stages.
- `test/rally.test.ts` holds each rally's stages as they are driven (worlds, weather, hours, surfaces, ways, lengths; each
  world's own road in FIVE WORLDS), one car through all, and the keys with their revisions; it failed with the revision
  left out of the key.
- Limits: as before. Not driven by a person.

## Practice

Since 2026-12-12 (the playtest's Q, "no goals, just to drive and practise the different stages with different
setups"): a choice can be practice (`Choice.practice`, `?practice=1`; `practises` in `choice.ts`: not a rally's
stage or the stage of the day's). A practice run keeps no best time and no ghost (it is `untimed` in `src/main.ts`),
has no rivals (the race's are emptied, so a split says its time only and the finish no place), shows no best on the
HUD, on the card of what is driven or on the home's Drive tile, and has no result: at the finish the message gives the time, and after the run-off Enter drives it again. The
clock still runs, so that two setups can be timed against each other by eye. Paused, the menu has a Setup row (main
says when: `MenuContext.retune`, which a lesson's run over a practice choice is not): what
is set there is kept on the pause (a time trial's pause puts the run's choice back), and as the run goes on (Resume or
Esc) the run is built again for the new setup with the car where it was along the road, on its centre, with a
countdown (`retune` and `practiceAt` in `main.ts`; after the finish it starts from the start); Restart stage starts it
from the start with the new setup. Either is kept as the last drive and written to the address. A split behind the
car where it starts is not said (`passSplits` in `race.ts`, which `?at` uses too: before, a run from along the stage
said "Split 1 · 00:00.0" for each split behind it). Such a split's time is NaN: the HUD shows no split for it,
and the replay keeps the next one's number. Seen in headless Chrome at 1280×720 (`--eval` with keys sent to
the page): with the autopilot 80.5 m along North Cut, the pause's rows (Resume, Restart stage, Setup, Assists, Options,
Home), the springs a step stiffer, Esc back to the pause (Setup now "Your own"), Resume: a new car at 80.6 m, a
countdown, no rivals, the address with `springs=1`; the preset As built in place of Recommended for Earth on Earth is
the same car, and the run went on as it was. From 6250 m: "Finish · 00:07.6", and after the run-off no result, the HUD
offering Enter to drive again; Esc there opens the home, its Drive tile "Practice · Earth · …" with no best. Esc
from the pause with the springs changed: a new car where the old stood (82.4 m), paused; Restart stage with them
changed again: a new car at the start (35.5 m), the address with `springs=2`. `?at=2500` on a time trial: no split on
the HUD for the one behind the car. Not seen: by a driver's hand, with a gamepad, at 390×844 over a run. Not done: a lap of a stage (the car goes back to the start by Enter after the finish), a
place chosen along the stage from the menu (`?at` does it for testing).

Since 2026-12-15 (AM, the lab as a game mode: `testing.md`, The lab as a game mode) the setup changed from the pause
is taken at speed: the run built for it takes over the car where it is, as it moves, on the same clock and with no
countdown (`retune` in `main.ts`, `carryRace` in `race.ts`); `practiceAt` is gone. Esc from the pause with a change
leaves the new run paused. Seen in headless Chrome at 640×360 (`tools/shot.mjs`, the autopilot on North Cut): paused
at 00:03.1 and 68 km/h, Setup, the springs two steps stiffer, Esc, Esc: the run went on at 00:03.2 and 71 km/h with no
countdown, the address with `springs=2`, the car in second gear among the trees with the next call shown. Practice's stage row has no test track since (they are the lab's; a time trial's row
still has both, and keeps best times on them), and its tile clears the physics' switches.

## The driving school

Since 2026-12-11, at the user's request (`docs/PLAN.md`, I): "driving school (reuse tracks if possible)". The
lessons, their order, their words and their bars are a first set, chosen without the user: the content is the user's
to change. `src/game/school.ts`; the home's tile School (the hub's row until 2026-12-11) and its screen (`menu.ts`); `?lesson=launch`.

- Seven lessons, each a short drive with one thing to do and a bar: THE START (the tarmac straight: 0 to 100 km/h in
  6 s), BRAKING (the same: from 100 km/h to rest in 42 m), BRAKING ON GRAVEL (the gravel straight: in 47 m), JUMPS
  (the six jumps on gravel: to the finish in 75 s with no more than 0.03 of damage), CORNERS (NORTH CUT's sprint),
  HAIRPINS (SWITCHBACKS' sprint) and SNOW (FROST LINE's sprint), the last three within the time of the car's pace over
  the stage divided by 0.7 (2:05, 3:05 and 2:03).
- Every lesson is on Earth, clear and by day, in the four-wheel-drive car as built (`resolveLesson`), so that a bar
  means the same for everyone; the assists are the driver's. The choice behind the lesson stays as it was, as in a
  rally's stage, and START on the hub drives that choice again.
- Judged from the figures of the run (`measure.ts`: the first 0 to 100, the first stop from 100) or at the finish;
  the page says "Passed · 5.2 s (the bar is 6.0 s)" or "Not yet · …". A pass keeps its figure under `school:<id>` in
  the store of best times (not for the autopilot or a run altered for testing); the home's tile says "3 of 7 passed". A
  lesson's run keeps no best time for its track.
- Where the bars come from, measured in Node (`test/school.test.ts` holds each): flat out the car reaches 100 km/h in
  5.0 s; with the brake held it stops from 100 km/h in 38.9 m on tarmac (44.4 m with the wheels locked and no
  anti-lock, which fails) and 43.3 m on gravel (49.3 m at six tenths of the brake, which fails); held to 97 km/h it
  crosses the jumps in 58.5 s with 0.02 of damage, and flat out with 0.07, which fails; the autopilot at 0.8 of the
  pace passes each stage's bar by a tenth with no reset, and at 0.6 fails it.
- Seen in headless Chrome: the School screen with CORNERS' card and its bar, and THE START driven by the autopilot
  from `?lesson=launch`, with its verdict read from `window.hairpin.lesson()`. Not driven by hand: whether the bars
  are right for a person, and the tips' wording, are untried.
- Limits: no lesson shows a line to follow or a ghost of a good run (since 2026-12-21 the braking chapter's guide shows
  where the car would stop: The braking chapter, below); there are no medals above a pass; the screen's footer still
  says that ← → change something.

### A screen for each lesson, the quarter mile and the box (2026-12-14)

As the user asked on 2026-12-14:

- **A lesson's screen.** "Before starting any section, show popup/screen with the instructions". Enter or a click
  on a lesson in the list opens its screen (`lesson` in `menu.ts`): its name as the title, "Driving school · lesson
  2 of 7" under it, Start lesson (which drives it) and All lessons (as Esc, the list on that lesson). The card has
  the bar and the best, what the lesson asks, how it is judged (`JUDGED`, by the kind of goal) and the tip. The
  result's Next lesson opens the next lesson's screen over the list, where it drove the lesson at once. The address
  `?lesson=` still drives at once, and with `?at` starts there.
- **The first lesson** ("Change goal to driving a quarter mile (convert to km)"): THE QUARTER MILE, from rest over
  402.336 m (`QUARTER_MILE` in `measure.ts`, a quarter of 1609.344 m), said as 0.40 km, within 14.5 s. The meter
  times the distances it is set to (`runs`): the lesson's quarter mile, or 400 m on a test track as before. The bar,
  measured in Node: flat out with the aids the car does it in 13.28 s (13.22 s without), and at three quarters of
  the throttle in 15.65 s, which fails. The car waits 4.5 m behind the start line, so the quarter mile from rest ends
  2 m before the strip's first arch, at 400 m past the line: the tip says it ends at the arch.
- **The second lesson** ("Change goal to finishing the track within a set time, AND stopping within a designated
  area"): STOP IN THE BOX. A lime box is painted on the tarmac straight from 1160 to 1180 m past the start line, its
  end 20 m short of the finish line (`BOX` in `school.ts`; `buildBoxMesh`, lines 0.5 m wide, drawn only in the
  lesson). The lesson is judged when the car is at rest (under 0.3 m/s) with all of it in the box: the car's middle
  ± 2 m, `bumperStep + bumperR`, the length its circles have. The time is the race's clock from GO, within 33 s.
  Past the box, or over the finish line, it is not passed. Short of the box no verdict comes, and the clock runs.
  The bar, measured in Node: flat out, then the brake held where v² / 21 m is left to the box's middle (the car stops
  at about 10.5 m/s² from 214 km/h), rests at 1169.7 m in 30.4 s; braking 30 m later is past the box; three quarters
  of the throttle rests in it in 35.0 s, which fails.
- Both keep their ids (`launch`, `braking`), so an address that names one drives it. Their passes went with the best
  times of v19 and v20.
- Tests:
  - `test/school.test.ts`: the verdicts written out (the quarter mile against 1609.344 / 4; the box at rest inside,
    its tail out, moving, past, late); the bars by the rules above; the box's paint, across at each end and along
    each side, over the road.
  - `test/menu.test.ts`: the lesson's screen, its rows, card and keys; Start; Esc and All lessons; a click from the
    list; Next lesson from a result.
  - The box's end judged by the car's middle and not its front failed a test.
- Seen in headless Chrome: the lesson's screen at 1280×720 (STOP IN THE BOX) and at 390×844 (THE QUARTER MILE); the
  box from 40 m and 10 m (`?lesson=braking&at=1150`). Not driven by hand, so whether the bars suit a person is
  untried.


### Shorter lessons, with the assists fixed (2026-12-14)

The user's feedback of 2026-12-14 on the seven lessons (`docs/PLAN.md`, AQ): "I think assists settings should be
locked here", and each track shorter ("maybe total time 15s max" for the box).

- **The assists.** A lesson names its own (`Lesson.assists`); one that names none, as all seven do, has the three at
  Standard and no anti-lag, whatever the driver has set (`lessonAssists` in `school.ts`; `assistsNow` in `main.ts`),
  as the bars were measured so. Over a lesson's run the pause has no Assists row (`MenuContext.taught`); the keys
  that set an aid while driving (1 to 4, the d-pad) say "A lesson fixes the assists at Standard." and change nothing;
  the lesson's card has "Assists · Standard" beside the target and the best, and its Start says so. THE QUARTER
  MILE's tip lost its sentence about traction control off.
- **The tracks.** The school's own (`SCHOOL_TRACKS` in `proving.ts`), not in `COURSES` and not offered among the
  stages; a lesson names one by its id (`courseById`):

  | lesson | before | now |
  | --- | --- | --- |
  | 2 STOP IN THE BOX | the tarmac strip of 1.2 km, the box at 1160 to 1180 m, 33 s | `school-strip-tarmac`, 0.30 km, the box at 250 to 270 m, 13.7 s |
  | 3 BRAKING ON GRAVEL | from 100 km/h to rest in 47 m on 1.2 km of gravel | the box again on `school-strip-gravel`, 14.1 s |
  | 4 JUMPS | six jumps on 1.5 km, 75 s | `school-jumps-gravel`: three of 0.8, 1.4 and 2.2 m at 180, 360 and 540 m on 0.7 km, 35 s, damage 0.03 at most |
  | 5 CORNERS | NORTH CUT's sprint, 2.14 km, 2:05 | `school-corners`, NORTH CUT's first 0.96 km, six corners, 56 s |
  | 6 HAIRPINS | SWITCHBACKS' sprint, 2.64 km, 3:05 | `school-hairpins`, SWITCHBACKS' numbers on 1.0 km of tarmac with a stack of four hairpins a fifth of the way along, 68 s |
  | 7 SNOW | FROST LINE's sprint, 1.85 km, 2:03 | `school-snow`, FROST LINE's first 0.75 km, six corners, 45 s |

  NORTH CUT's and FROST LINE's parts are their sprints with another share (nominal 1.0 and 0.8 km), whose finishes
  stand on the nearest straight. The stages' targets are the pace's time divided by 0.7 as before (the pace 39.0, 47.9
  and 31.4 s).
- **Passes.** Lessons 2 to 7 are other tasks, so their passes are kept apart from those before (`Lesson.edition`,
  `school:braking@2` in the store of best times); lesson 1's is kept as it was. The ids stay, so `?lesson=braking`
  drives the new box.
- **The bars, measured in Node on 2026-12-14** (`test/school.test.ts` drives each rule again, with the assists the
  lesson fixes): flat out, then the brake held where v² / 2a is left to the box's middle (a 10.5 m/s² on tarmac, 8.6
  on gravel), the car brakes from 136 km/h at 192 m and rests in the box after 12.6 s on tarmac, from 131 km/h and
  13.0 s on gravel; at three quarters of the throttle 14.2 s and 14.4 s, which fail; braking 30 m late is past the
  box. The jumps held to 97 km/h: 28.7 s with 0.02 of damage; held to 80 km/h, 33.7 s with none; flat out 22.7 s with
  0.10, which fails; at 50 km/h 64.1 s, which fails. Since every car is built with the aero kit (2026-12-15,
  `driving.md`, The aero kit): held to 97 km/h 0.057 of damage, which fails, and to 90 km/h 30.5 s with 0.013; held to
  80 km/h 33.8 s with none; at 40 km/h 64.1 s, which fails (at 50 km/h, steered straight ahead, the car now goes off
  the road and strikes a tree). The autopilot at 0.8 of the pace passes each stage's part with no reset, and at 0.6
  fails it. The box's tip says "from 135 km/h it takes some 70 m", as measured (72 m).
- With the jumps' bar written as 75 s, the jumps' test failed; with the box's end at 20 m from the finish, its
  paint's test failed.
- Not seen by a driver's hand: whether 13.7 s and the others suit a person.

### The jumps made more lenient (2026-12-21)

The user asked whether the damage from the jumps is realistic ("it seems a bit harsh, but maybe its realistic"), and on
the answer (the blow was right for the jump, the wing was not: `driving.md`, The wing meets the air at an angle) asked
for the wing to be put right and "also make the third jump a bit more lenient".

- The third jump is 16 m to each side where it was 12 (`SCHOOL_JUMPS` in `proving.ts`): still 2.2 m high and the
  highest of the three, its slope 12° at its steepest where it was 16°. A car that leaves a crest fast leaves it near
  its steepest, half way up, and comes down on the level at √(v² sin² β + g h), so a gentler slope throws it less high.
  A slope to land on was not taken: the track is level, so the ground past the crest falls only the crest's 2.2 m, and
  a cos² side is nearly flat where the car comes down, 38 to 45 m past the top.
- Measured in Node, the four-wheel-drive car as built held to a speed and steered as the autopilot steers, with the
  wing meeting the air at an angle, the body's damage over the run (the bar 0.03), for each half-length of the third
  jump:

  | half-length | 90 km/h | 100 | 110 | 120 | 130 | flat out |
  | --- | --- | --- | --- | --- | --- | --- |
  | 12 m (as it was) | 0.001 | 0.034 | 0.063 | 0.056 | 0.078 | 0.22 |
  | 14 m | 0 | 0.004 | 0.028 | 0.044 | 0.078 | 0.16 |
  | 16 m (taken) | 0 | 0 | 0.003 | 0.031 | 0.052 | 0.115 |
  | 18 m | 0 | 0 | 0 | 0.007 | 0.040 | 0.14 |

  With the wing as it was and the jump as it was, 0.017 at 90 km/h, 0.071 at 100, 0.095 at 110 and 0.33 flat out. So
  the car now passes held to 110 km/h where it passed to 90, and flat out it still breaks, as the tip says; 16 m was
  chosen from these as "a bit" more lenient, 18 m passing to 120.
- `test/school.test.ts` holds: held to 80, 90 and 110 km/h it passes, flat out it is too bent, at 40 km/h too slow,
  and the game's figure held to 90 km/h is 30.37 s (it was 30.48). Its runs are now steered as the autopilot steers:
  held straight ahead at 80 km/h the car drifted 6 m by the finish and struck the arch's post, and steered back to the
  middle by its distance from it alone it weaved after the jumps until it did. The electric car's jumps on Earth, Mars
  and LHS 1140 b pass held to 80 km/h as before (on Earth 33.42 s, Mars 37.70, LHS 1140 b 33.07), and flat out on
  Earth and LHS 1140 b is too bent. On Mars flat out now passes at the edge, held straight ahead: 36.5 s with 0.022 of
  damage, where it was 49.7 s with 0.054. Its second jump throws the car 3.7 s and it comes down 38° nose down, as
  before (Mars's air gives the wing a sixtieth of Earth's force, so it is not the wing: the crest turns the car as it
  leaves it); its third now throws it 2.9 s, where it threw it 4.0. Steered as the autopilot steers, it comes down from
  the third rolled 40° and strikes the finish's arch (0.47), where it came down with 0.087. Its tip said "flat out is
  slower", which a car steered as the autopilot steers had not been (34.6 s with 0.087); it now says the car "turns nose
  down in the air: flat out it comes down on its nose". The other tips stand. The test held flat out on Mars and each
  crawl to the words "the bar is", which a pass's text has too ("Passed · 0:36.5 (the bar is 0:40.0)"): it now asks
  each to fail, and Mars's flat out to pass at 36.5 s. The lesson's passes are kept: it is the same task, made easier
  (`Lesson.edition` stays 2).
- Not seen by a driver's hand: whether 16 m is lenient enough.

### Courses: the cars and the worlds (2026-12-15, AR of `docs/PLAN.md`, step 1)

(Since 2026-12-21 the school is in chapters, and these courses are no more: The school in chapters.)

The user asked on 2026-12-14: "Could we add more variations in type of vehicles/worlds and setups, to teach the
driver the differences?", and chose what was suggested: the school becomes courses of lessons, a new lesson a task of
the basics with one thing changed. The lessons, their names, words and order are chosen without the user (the plan
leaves them to decide).

- **The courses** (`SCHOOL_GROUPS`, `Lesson.group` in `school.ts`): Basics, the seven of before; The cars, seven; Five
  worlds, thirteen (and Setup, one, since step 3). The school's screen lists them under their names, one list that scrolls (seen at 1280 × 720 and
  390 × 844); a lesson's screen says "Five worlds · lesson 4 of 13"; the result's Next lesson is the next in the same
  course, and after a course's last there is none (`lessonAfter`). The home's tile counts them all (27, and 28 with the setup's).
  Since 2026-12-21 the five boxes of the worlds are variations of the chapter on braking, in the basics, and Five worlds
  has eight lessons (The braking chapter, below).
- **A lesson names its car and its world** (`Lesson.car`, `Lesson.world`): `resolveLesson` drives it there, clear and
  by day, in that car as built and built for the world's gravity, as the first choice is (`setUp`). Its card says
  "STRAIGHT · Moon · Electric". THE QUARTER MILE in the rear-wheel-drive car fixes the traction control at Off
  (`Lesson.assists`), and the card says "TC Off"; the keys that set an aid say "A lesson fixes the assists."
- **The cars**, on Earth:
  - REAR-WHEEL DRIVE: the quarter mile on tarmac with no traction control, 15.5 s. Flat out the rear wheels spin and
    the car never passes 54 km/h; easing the throttle as the driven wheels run 2 m/s faster than the car does it in
    14.67 s (1 m/s: 15.08 s, 4 m/s: 15.33 s); three quarters of the throttle 15.97 s, which fails. With the traction
    control, flat out did it in 14.58 s. On gravel with none, flat out was quickest (16.07 s), so it is no lesson
    of the throttle there; on snow neither flat out nor three quarters finished.
  - FRONT-WHEEL DRIVE: the hairpins, within the pace's time / 0.7.
  - ELECTRIC: the box on tarmac, 12.7 s: braking at 9.56 m/s² where the box's middle is left, it rests there in
    12.00 s; three quarters of the throttle 13.22 s.
  - SNOW in the rear-wheel-drive, front-wheel-drive, electric and fan cars, within each one's pace / 0.7: the
    autopilot at 0.8 of the pace took 45.1, 44.6, 41.0 and 30.3 s, where the four-wheel-drive car took 41.1 s.
- **Five worlds**, in the electric car, which runs on each: the box on gravel, the jumps and NORTH CUT's first
  kilometre (the pace's time / 0.7). Measured with the same rules as the basics:

  | world | stop, brake held | the box by the rule, bar | jumps | corners' target |
  | --- | --- | --- | --- | --- |
  | Earth | 8.82 m/s² (from 135 km/h in 80 m) | 12.40 s, 13.1 s | held to 80 km/h 33.5 s, 0.015 of damage; flat out 0.29; bar 36 s | 0:55.0 |
  | the Moon | 1.37 m/s² (from 56 km/h in 89 m) | 30.08 s, 31.7 s | none | 2:17.2 |
  | Mars | 3.06 m/s² (from 74 km/h in 70 m) | 21.87 s, 23.1 s | held to 60 48.8 s; flat out 53.7 s with 0.022; bar 51.5 s | 1:31.1 |
  | Titan | 1.39 m/s² (from 40 km/h in 45 m) | 36.97 s, 39.0 s | none | 2:24.6 |
  | LHS 1140 b | 13.20 m/s² (from 164 km/h in 79 m) | 10.32 s, 10.9 s | held to 80 32.9 s; flat out 0.24; bar 35 s | 0:46.5 |

  Since the aero kit has its mass (2026-12-17, `driving.md`, The kit's mass), the boxes by the rule take 12.42, 30.15,
  21.95, 37.12 and 10.32 s, and the bars of the Moon, Mars and Titan are 31.8, 23.2 and 39.1 s, 0.1 s more, so that the
  rule passes them with 5% to spare; the jumps take 33.55, 48.58 and 32.92 s.

  Since the motors and the pack are sized for each world (2026-12-17, `cars-and-worlds.md`, The motors and the
  battery as a setting), the car on the Moon, Mars and Titan is some 300 kg lighter and on LHS 1140 b 360 kg heavier,
  and the lessons there were measured again. Its stops: the Moon 1.36 m/s² (from 60 km/h in 101 m), Mars 3.05 (from
  79 km/h in 78 m), Titan 1.47 (from 42 km/h in 47 m), LHS 1140 b 12.92 (from 152 km/h in 70 m). The boxes by the rule
  take 29.30, 20.98, 34.88 and 10.83 s, and their bars are 31.0, 22.2, 36.8 and 11.5 s (31.8, 23.2, 39.1 and 10.9
  before). Three quarters of the throttle no longer fails every box: the Moon's lighter car is held by its grip, and
  with three quarters came within 5.4% of flat out (30.93 s), where the bar must be 5% over it. Two thirds is the slow
  rule now: 13.93, 14.20, 32.02, 23.80, 40.15 and 12.55 s, each past its bar. On Mars the jumps held to 60 km/h took
  47.3 s and flat out 48.2 s, within the bar of 51.5 s: held to 75 to 90 km/h they take 36 to 39 s (at 80, 37.57 s,
  the `par`), at 70 the car was put back on the road once (54.5 s), and flat out it is put back once too, so the bar
  is 40 s, the speed that passes 80 and the one too slow 60, as on Earth and LHS 1140 b. LHS 1140 b's jumps take
  33.07 s, and flat out bend the car (0.63). THE WING's bar is 49 s (below).
  Since 2026-12-20 the car carries a panel that faces the sky on the Moon and Mars, 3.8 and 13 kg (`driving.md`, Its
  mass, its size on the roof and its picture): the box on the Moon takes 29.32 s and on Mars 21.03, the jumps on Mars
  held to 80 km/h 37.63 s; flat out there lands at the edge of the damage's bar, and is now too bent (0.054, 49.7 s)
  where it was too slow (0.021). It fails either way.

  Three quarters of the throttle failed each box (13.48, 32.50, 24.03, 41.08, 11.13 s; two thirds since 2026-12-17,
  above), and braking 30 m late is past it. On Mars flat out is slower over the jumps: the car flies further and cannot drive in the air (until 2026-12-21: The jumps made more lenient, above). The jumps are
  not on the Moon nor on Titan: the car does not reach on 0.7 km a speed that hurts it, and every speed held above
  70 km/h (the Moon) or 60 (Titan) crossed them in the same time, 67.4 s and 73.9 s, so there was nothing to choose.
  The plan's table of 2026-12-14 (a stop from 100 km/h on the 1.2 km strip) was measured before the aero kit, the
  wear and the springs, and none of its figures is a bar here.
- **The bars** are set so that the rule passes with some 5% to spare: `test/school-courses.test.ts` drives each rule
  again (the quarter mile by the throttle eased, each box by its car's stop on its world, the jumps held to a speed,
  the stages by the autopilot at 0.8 and 0.6 of the pace). With the rear-wheel-drive start given its traction control,
  or Mars's jumps a bar of 55 s, a test failed.
- Seen in headless Chrome: the school's list by course, at both sizes, scrolled to the worlds with THE MOON ·
  CORNERS' card and its target; the Moon's box lesson from `?lesson=box-moon`, its task on the screen. Not driven by
  hand: whether the bars suit a person.
- Steps 2 to 4, the same day: the result's comparison and the course of the setup below, with the track that turns
  as one bend, for the wing on Titan (The setup).

### A lesson's result beside the one it repeats (2026-12-15, AR step 2)

- A lesson of the cars or the worlds names the lesson it repeats with one thing changed (`Lesson.versus`): the rear-
  wheel-drive start the quarter mile, the front-wheel-drive hairpins the hairpins, the electric box STOP IN THE BOX,
  the snow in each car SNOW; on Earth the worlds' box BRAKING ON GRAVEL, their jumps JUMPS and their corners CORNERS
  (in the four-wheel-drive car); on the other worlds Earth's three in the electric car. `test/school.test.ts` holds
  that each repeats a task of the same kind on the same kind of track, before it in the list.
- Its result has a table (`comparison` in `menu.ts`): this run's figure, marked, then the lesson it repeats, and for
  the snow the other cars' too, so the five go side by side (`comparedWith`). Each other row has the driver's best
  there once it is passed, or else the game's own figure (`gameFigure`): on a stage the time of the car's pace over
  it ("the pace"), and on a straight or the jumps what the rule that set its bar does ("the game's", `Lesson.par`:
  the quarter mile 13.34 s flat out, the boxes by braking where the box's middle is left, the jumps held to a speed).
  The two tests of the bars hold each `par` to its rule's run within 0.01 s. A lesson of the basics has no table.
- With the game's pace taken as the bar (not the bar × 0.7), or the snow's other cars left out, a test failed.

### The setup (2026-12-15, AR steps 3 and 4)

The plan's step 3 asked for a course where the car comes set up badly on purpose, the lesson's screen opens the one
setting, and only a setting that suits passes; step 4 for a track that turns, with lessons on the brakes' balance,
the differentials and the wing. Each setting was measured at each of its steps first, on the task a lesson would
use, and a lesson was made only where the figures leave a gap between the settings that pass and those that do not:
the gearing on Earth, and the aero kit on Titan.

- **THE GEARING** (`gearing`, the course Setup): the four-wheel-drive car comes with its shortest gearing
  (`Lesson.setup`), and the task is from rest to 200 km/h within 24 s on the 1.2 km straight. Flat out, steered
  gently to the middle: the shortest gearing tops out at 193 km/h in top gear and never reaches 200; one step longer
  22.06 s (205 km/h at the line), stock 21.92 s, longer 22.07 s, longest 22.36 s. At nine tenths of the throttle no
  gearing reaches 200 (196 to 200 km/h). Over 0 to 100 km/h the gearing changes 4.98 to 5.05 s, and the quarter
  mile 13.20 to 13.22 s (2026-12-14), which is why the lesson is the speed and not the start. The rear-wheel-drive and
  front-wheel-drive cars have the same gap a step sooner (stock and longer reach 200, the two short ones do not).
- **The lesson's screen** has a row for the setting (`setting`, ← →), named as the setup's screen names it
  (`tuneRowOf` in `choice.ts`: Shortest, Shorter, Stock, Longer, Longest), and the card a fact for it. It starts at
  the lesson's start each time the lesson is opened from the list (`MenuState.setting`); Start gives it to the page
  (`MenuResult.setting`), which keeps it for Retry (`lessonSetting` in `main.ts`); `resolveLesson` builds the car with
  it and the rest of the setup as built. The driver's own setup is not touched. The result has Change the gearing,
  back to the screen on the setting as it was set (`showResult` in `main.ts` gives the result's menu the run's
  setting; until it did, the screen opened on the lesson's start while Retry drove the setting set). The address keeps only `?lesson=gearing`, so a reload drives it as
  it comes.
- **THE WING** (`wing`, the course Setup; step 4): the electric car on Titan comes with no aero kit (the kit's Off,
  `Lesson.setup.key` `wing`; the screen's row steps through the kit's four, Off, Low, Medium and High), and the task
  is through the school's bend within 50 s with the car's middle on the road all the way (the goal `road`,
  `judgeRoad`: off the road the lesson is not passed at once, so the bend cannot be cut). The bend (`SCHOOL_BEND` in
  `proving.ts`, `StageDef.test.bend` in `stage.ts`): 80 m of straight, then 180° to the left at a radius of 100 m
  (the road's trace eases its curvature in, so 100 to 102.2 m from the centre), and the finish 30 m after it, on
  gravel, 0.42 km. Driven by a rule that steers at the road 6 m and half a second ahead and holds a speed: with no kit
  the car keeps to the road at 35.06 km/h at most and finishes in 52.27 s; on the inside line, as a 180° bend at the
  limit takes a time as the square root of its radius (95 m against 100), about 2.5% less, 51 s, still past the bar.
  With the kit at Low and Medium it stays on the road flat out, in 48.47 and 48.40 s (the lesson's `par`); at High,
  whose wing presses the rear more, flat out it runs wide, and held to 40 km/h it finishes in 48.53 s. So the bar
  leaves about 2.5% each way. The Titan rover, not the lesson's car: 50.58 s with no kit, 46.77 to 47.28 s with it.
  Since 2026-12-17 the electric car on Titan is 300 kg lighter (its motors and pack sized for Titan): with no kit it
  keeps to the road at 35.0 km/h at most (35.1 runs off) and finishes in 50.98 s, on the inside line about 49.7 s;
  with the kit at Low and Medium flat out 46.4 and 45.8 s, at High held to 40 km/h 47.0 s. The bar is 49 s, and the
  task says so.
  On Earth every step finishes in 20.95 s. Seen in headless Chrome: not yet (Still to test, `docs/PLAN.md`).
- **The circle** that found it (measured in Node on 2026-12-15; the scripts were not kept): the highest speed held
  for 15 s within 3 m of a circle of 60 m and of 40 m on the open ground (`test-open-*`), its centre 80 m from the
  start, judged from when the car first came onto it at that speed; a bisection to about 0.4 km/h, so most of the
  differences below are one or two of its steps. On Earth, in the four-wheel-drive, rear-wheel-drive and electric
  cars on tarmac and gravel, the kit from Off to High moved it 0.7 to 3.2% (Off the slowest every time, and the kit's
  three steps within 1% of each other), and the differentials 0 to 2.0%. On Titan's gravel the electric car held
  27.9 km/h on 60 m with no kit and 30.2 to 31.1 with it (22.0 and 23.2 to 23.5 on 40 m); the rover 27.0 and 29.0 to
  29.6 (22.0 and 22.9 to 23.2). Titan's air is 4.4 times as dense as Earth's, and the downforce at a speed grows with
  the radius that speed is held on, so the bend has a radius larger than the circle's. An earlier run, the speed
  ramped up on the circle until the car left it, gave the four-wheel-drive car 88 to 99 km/h on tarmac by the
  differentials with stock the slowest; held steady, every step held 86.7 km/h, so the ramp's figure is a moment,
  not a limit.
- **No lesson, and why** (measured the same way):
  - The brakes' balance, in a stop from 100 km/h with no anti-lock on the 1.2 km straight, with the pedal held at
    0.40 to 1.00 in steps of 0.05 and the shortest stop of each balance taken: on tarmac the four-wheel-drive car
    39.6 m at every step (at 0.65 of the pedal; its axles are coupled, so the balance cannot show), the rear-wheel-
    drive car 43.9 to 46.3 m (the front's share one step less the shortest, two more the longest) and the electric
    car 43.2 to 45.0 m; on gravel, where the full pedal was the shortest, all three within 0.5%. Steered to the
    middle or not, the same. A person's foot on the pedal varies a stop by more than these 2 m, and a pedal eased as
    the weight moves forward beats any one held, so no bar would be decided by the balance.
  - The differentials: the circle above.
  - The ride height and the springs over the jumps: the school's three, in the four-wheel-drive and electric cars on
    Earth and the electric car on Mars and LHS 1140 b, and the test track's six in the four-wheel-drive car, held to
    50 to 120 km/h and flat out, one run of each. At each speed the damage and the time of the five settings fell in
    no order: on the six jumps at 100 km/h stock took 84.4 s with 0.033 of damage and the settings either side 56.9
    and 70.7 s; flat out from 0.10 to 0.69. Such neighbours, 57 s against 84 s, are one run's chance (a landing that
    throws the car off the road or not), not the setting. Only on the school's three at 90 km/h did the four-wheel-
    drive car's damage fall with the height (0.029, 0.017, 0.013, 0.007, 0.003), and at 80 no setting had any and at
    100 every one too much. The plan's 1.00, 0.16 and 0.05 on the six jumps flat out (2026-12-14) were before the
    aero kit.
- Tests: `test/school-courses.test.ts` drives the gearing at each step (the shortest never reaches 200, the other
  four pass with 5% to spare, nine tenths fails) and the wing (with no kit at 30 to 35 km/h past the bar by more than
  the inside line saves, at 37 km/h and over off the road; with the kit at each step within it with 2.5% to spare;
  High flat out off the road); `test/proving.test.ts` holds the bend's shape (its radius, the way back, two radii
  across, level); `test/menu.test.ts` holds the row, its steps and ends, Start's setting, the driver's setup
  untouched, the reset on opening and the result's way back, for the gearing and the kit. With `resolveLesson`
  ignoring the setting, Start not giving it, or the finish judged 3 s generously, a test failed.

### The braking chapter (2026-12-21)

The user asked how to make the school "more fun, engaging and better at teaching the player driving in different
worlds, difference between cars/setups/physics but still accessible and not too many stages", and of the proposal (the
school in chapters, each a task in variations that change one thing; a guess before a variation; a notebook of the
driver's figures; a guide on the road; the run beside another after it) asked: "yes, build the braking chapter
prototype, including the quiz and notebook ideas". The other courses stay as they were. The chapter, its words, its
order, its questions, the guide's look and its margin are chosen without the user. Then, the same day: "instead of
"variation" suggest something that implies progression. also, some of the quiz questions only makes sense if you
played the previous variants, which can be skipped. I want the quiz question to appear as a new window/modal shown to
the player, not as part of the menu settings. also add a quiz question to the first step in the lesson. current quiz
phrasing is also a bit ambiguous, what is it more or less than?": the variations became steps, each question says the
stop it starts from and asks for a distance, the first step has one, and the question is a dialog at Start (below).

- **The chapter** (`CHAPTERS`, `Lesson.chapter`, `Lesson.variation` in `school.ts`): the box in seven steps (the code
  calls them variations, as `step` is a row's method in `menu.ts`), each changing one thing from one before it: Tarmac (STOP IN THE BOX, the four-wheel-drive car), Gravel (BRAKING ON
  GRAVEL), Electric car (on gravel on Earth), The Moon, Mars, Titan and LHS 1140 b (the electric car on gravel). They
  are the lessons they were, with their ids, tasks, bars and keys in the store of best times, so a pass is kept; the
  five boxes of the worlds left the course Five worlds (now its eight jumps and corners) and stand with the two in
  the basics, after the quarter mile. The school's list shows the chapter as one row, BRAKING, "2 of 7 passed", where
  STOP IN THE BOX was; its card says the steps, how many are passed and the next ("3 · Electric car"). Enter opens the
  chapter's screen on the first step not passed: the lesson's screen with a row Step (← →, "4 · The Moon"), "Braking ·
  step 4 of 7" under its name. After a step the result's Next step is the next ("5 · Mars"); after the last, Next
  chapter, JUMPS (The school in chapters). The steps can be taken in any order. The electric car's box on tarmac was
  in The cars, and was dropped with the courses.
- **The questions** (`Quiz`, `quizAnswer`): one before each step, of how much road its car needs to stop with the
  brake held from a speed. Each says the stop it starts from, with its figure, in that step or one before it, so that it
  can be answered with no step before it driven; the answers are three distances, the one closest to the stop measured
  the answer, and the dialog says "Choose the closest" (until the user's second message they were words against a step
  before it, "About the same", "More", and the question "compared with Earth"). From 40 km/h (`QUIZ_FROM`, a speed the
  car reaches on every world; on Titan it barely passes 45), but the first step's, of 80:

  | step | the question gives | the answers (m) | measured (m) |
  | --- | --- | --- | --- |
  | 1 Tarmac | 7 m from 40 km/h on tarmac; asks of 80 km/h | 14, **26**, 56 | 25.6 |
  | 2 Gravel | 7 m on tarmac | 5, 7, **9** | 8.9 |
  | 3 Electric car | 9 m in the four-wheel-drive car on gravel; 170 kg heavier | 6, **9**, 12 | 8.2 |
  | 4 The Moon | 8 m, the electric car on Earth; a sixth of the gravity | 8, 16, **46** | 45.7 |
  | 5 Mars | 8 m on Earth; about two fifths | 8, **21**, 50 | 21.0 |
  | 6 Titan | 8 m on Earth; a seventh, and air four and a half times as dense | 8, **43**, 60 | 42.6 |
  | 7 LHS 1140 b | 8 m on Earth; nearly twice | **6**, 8, 16 | 5.6 |

  The other answers are what a reason gives that leaves something out: the same, twice; on Titan, 60 m is its gravity
  alone. Titan: with no air the car needs 54.8 m from 40 km/h (its reason says "some 55 m"), so the air is what brings
  it near the Moon's; Titan's air is 5.4 against Earth's 1.2 kg/m³. LHS 1140 b: 0.68 of Earth's distance where its
  gravity alone (1.87 times) would give 0.53; not its air (none with it or without), and the brakes and the tyres'
  rated load are scaled with the gravity (`setUpFor`), so the cause was not found, and its reason says only "less
  road". The result says the answer chosen and whether it was right, or the closest where it was skipped ("You chose
  9 m: right."), the stop asked of against the one given ("With the brake held the car needs 8.2 m from 40 km/h,
  against 8.9 m in the four-wheel-drive car."), and why.
- **The dialog** (`Screen.dialog`; the screen `quiz` in `menu.ts`; `src/ui/menu.ts`): Start lesson on a step whose
  question has no answer kept opens it over the step's screen, which stays as it was beneath it, dimmed, and cannot be
  reached: "Guess before you drive", the question, "Choose the closest. The result gives the answer.", the three
  distances as rows of the list's look, each on a ground of its own, and Skip the question, quiet. ↑ ↓ and the pointer
  move over its rows, Enter or a click drives the step with the answer (`MenuResult.guess`), Esc or a click beside it
  goes back to the step's screen. The run is made only then, so the world behind is the home's, as behind the step's
  screen. A question skipped is asked again at the next Start, and its run's result says the closest; Retry keeps what
  was chosen; a step opened by its address (`?lesson=`) has no question. The tip of a step tells its answer, so the
  step's card keeps it back until an answer is kept. `window.hairpin.menu()` gives the dialog, its rows and the one the
  keys are on. Seen at 1280 × 720 and 390 × 844, where the answers are as wide as the box. On a short screen the
  dialog scrolls, from its top as it opens and to the row the keys go to. As on every screen of the menu, Enter is the
  row the keys are on, not a button that Tab has reached (the page reads the keys itself).
- **The stops** (`Lesson.stops`, `stops.ts`): for each variation, the distance in which its car comes to rest with the
  brake held, from rest flat out on its strip to each of 20, 30, 40, 45, 50, 60, 70, 80, 100, 120, 140 and 160 km/h, as
  far as it reaches within 290 m (the box ends at 270). Measured by driving (`measure-stops.ts`), as a lesson's `par`
  is, kept as figures and written again with `node tools/stops.ts`; the page does not measure (measured at the start of
  a lesson they took about 0.2 s of the page's time each, and the notebook needs all seven). `stopAt` reads between them
  on a straight line in the mean deceleration, v² / 2d, which grows a little with the speed (on tarmac 7.8 m/s² from
  20 km/h, 10.0 from 100 and 10.6 from 140, the air and the anti-lock's settling). The mean deceleration from 40 km/h
  as a share of the world's gravity: on tarmac 0.89; on gravel 0.71 in the four-wheel-drive car and 0.77 in the
  electric car; the Moon 0.83, Mars 0.79, Titan 1.07 (its air), LHS 1140 b 0.60.
- **The guide on the road** (`createGuide`; `buildGuideBar` in `stage-mesh.ts`): two white bars across the road, as
  wide as the box, at the tail and the nose of where the car would stand at rest if the brake were held from now, with
  2.3 m more toward the car and 1 m past it (`GUIDE_MARGIN`). The page reads it before each tick with the brake that
  the tick applies; once the brake is held (0.9 of the pedal) it stays where it said until it is let go (under 0.5),
  as the figures are of stops from a speed, which take longer than the rest of a stop under way; at rest, none. Read
  after the tick it said one tick's travel too far (0.3 to 0.9 m short every time). The figures are of a pad's brake,
  which goes on in a thirtieth of a second; a key's goes on in a sixth (`BRAKE_ON` in `physics.ts`, named for this with
  its numbers as they were), and a brake that rises evenly to full loses half its time, so on the keys the guide says
  further by the speed times (1/6 − 1/30) / 2 s (`KEYS_LATE`): 2.5 m at 135 km/h, within 1.1 m of a stop driven on the
  keys from each speed of each table. Until the advisor drove it on the keys, it did not, and on the keys the car went
  past the box on tarmac, on gravel, in the electric car on Earth and on LHS 1140 b. Over six braking places and three
  throttles in each variation, with a pad and on the keys, the car came to rest at most 2.16 m short of the middle of
  where it said and 0.82 m past it (both the four-wheel-drive car on gravel, as the loose stuff heaps; at first 3.4 m
  on Titan past 40 km/h, until 45 km/h was measured): the margins are those, rounded up. Shown in the chapter's
  lessons, with a row Stopping guide (On as it comes) kept in the driver's settings (`Prefs.guide`). A run with it
  kept its best time until the user decided it should not (2026-12-21: Passes with the help on, below). Explained, as the user
  asked ("are they explained anywhere? I like them but should be explained"; until then only the note of the row
  said it, read only with the keys on that row): while it is on, the step's card says "White bars on the road ahead
  show where the car would stop if you braked fully now."; and while its bars are on the road, the HUD says what they
  are, and once the brake is held that the car stops between them if it is held fully (`hud.md`; `Guide.held`).
- **The notebook** (`notebook.ts`, a screen `notebook` from the chapter's screen and its result): for each variation,
  the driver's shortest stop from 40 km/h with the brake held (`meter.stopsFrom(40)`, measured as a stop from 100 km/h
  is), beside the car's from the stops as a bar; the answer to each question, right or not, with the speed it was of
  ("Your guess for 80 km/h: 26 m, right."), not a skip; the speeds along the strip every 5 m of the run
  that set the best time. Kept under `hairpin-theory/notebook/<BEST_VERSION>`, as the ghosts are, so it
  goes with the best times when the driving changes; not from the autopilot, nor a run altered, slowed, stepped or from
  `?at`. A car put back (R, or off the road) is no stop: the page starts the meter again before it reads that tick (it
  read it first, and a reset during a stop gave a stop of 1.3 m from 40 km/h, which the notebook would have kept as the
  shortest; the advisor found it). A run stepped a tick at a time is marked so before its tick, which may judge it.
  Enter on a step goes to its screen, in place of the one it was opened over. The answers are kept as `answer`: the
  `guess` that the first version kept, the place of an answer in words, is not read.
- **The result** of a step has no table (it had the lesson it repeats): the question's answer, the driver's stop from
  40 km/h against the car's, and a chart (`SpeedChart`, `src/ui/speeds.ts`): this run's speed along the strip in lime,
  and the best run in the step whose stop the question gives (or else in this step), quiet, with the box shaded.
- Tests: `test/school-chapter.test.ts` drives each variation's stops again (within 0.1 m), holds `stopAt` to v² / 2a
  written out, the figure each question gives to the stop measured (to the metre), each answer as the closest to the
  stop measured (within a tenth of it, the next at least twice as far), the reasons' "times" and the questions' facts
  (the mass, the gravities, Titan's air, Titan with none), the guide a tick at a time, and braking where the
  guide says in each variation at three throttles and three places, with a pad and on the keys (at rest within it, and
  the worst short and past near the margins: they are not much more than they need), and braking when its front is at
  the box's end passes;
  `test/notebook.test.ts` the store, the speeds every 5 m and the chart's points; `test/measure.test.ts` a stop from
  40 km/h as v² / 2a; `test/menu.test.ts` the row, the screen's rows and steps, the tip kept back, Start's dialog (its
  rows, keys, a click, the pointer, Skip, Esc, and none once answered), the guide's row, the notebook and its way back,
  and the result. With a table's own speed read as the one below it (as it
  first was: the result said 48.0 m on the Moon for 45.7), the Moon's answer another option, its stop from 40 km/h 5%
  long, the margin 1 m, or the distance read otherwise between the speeds, a test failed; and on the keys the guide
  without KEYS_LATE failed it. Since the dialog: with the Moon's answer 16 m, Earth's stop said as 9 m, the first
  step's asked of 40 km/h, Start driving with no question, or a skip kept as an answer, a test failed.
- Seen in headless Chrome on the graphics card: the chapter's screen on the Moon; the guide ahead of the car on the
  Moon at 19 km/h; the result after the autopilot missed the box on the Moon (its answer, its figures, the chart); the
  dialog on the Moon's step at 1280 × 720 and on the first step at 390 × 844; an answer chosen in the dialog on the
  electric car's step, driven by the autopilot, and its result ("You chose 9 m: right.", Next step "4 · The Moon"). Not driven by hand: whether the guide helps or makes the lesson too easy, whether the questions are fair,
  and the notebook's use.
- Not done: medals, a ghost of the run that is compared. (The lesson's own world behind its screen since 2026-12-21:
  Passes with the help on, below.) The other chapters: The school in chapters. LHS 1140 b's longer stop: The chapters' questions.

### The school in chapters (2026-12-21)

After the braking chapter the user asked: "continue with the redo of the driving school according to the plan", and of
the three lessons that the plan named as close to another (the electric car's box on tarmac, the corners on Mars and on
Titan) chose to drop them. The whole school is in chapters, each a lesson of the basics and then steps that change one
thing, where a car or a world differs most; the courses (Basics, The cars, Five worlds, Setup) are no more. The
chapters' names, notes and the steps' order and names are chosen without the user.

- **The chapters** (`CHAPTERS` in `school.ts`; every lesson's `chapter` and `variation`, its step's name): their ids are
  not lessons' ids (`ch-launch`…), as the menu's cards look a row's id up as either (the advisor found that a chapter
  named as its first lesson would take that lesson's card).

  | chapter | steps |
  | --- | --- |
  | LAUNCH | Four-wheel drive (THE QUARTER MILE), Rear-wheel drive |
  | BRAKING | Tarmac, Gravel, Electric car, The Moon, Mars, Titan, LHS 1140 b (The braking chapter) |
  | JUMPS | Four-wheel drive, Electric car, Mars, LHS 1140 b |
  | CORNERS | North Cut (CORNERS), Hairpins, Front-wheel drive (on the hairpins), Electric car (on North Cut), The Moon, LHS 1140 b |
  | SNOW | Four-wheel drive, Rear-wheel drive, Front-wheel drive, Electric car, Fan car |
  | SETUP | Gearing, The wing |

  26 lessons, where there were 29. The lessons are those they were, with their ids, tasks, bars and keys in the store, so
  a pass is kept; the three dropped are no longer lessons, their passes stay in the store and are not counted, and an
  address that names one (`?lesson=corners-mars`) starts the page as it would with none. A step repeats one before it
  (`versus`), but the corners' do not each change one thing from the step just before: the front-wheel-drive car is on
  the hairpins, the electric car on North Cut.
- **The list** has six rows, a chapter each with "2 of 7 passed", and no headings; Enter opens the chapter on its first
  step not passed, or its first. A step's screen has the rows Step (← →), the one setting of a step of the setup, the
  stopping guide of a step of braking, Start lesson, Notebook and All lessons; the Step row's note is the chapter's. A
  step to another, or Next, opens it with its own setting as it comes (the advisor found that the gearing set would go
  with the wing): a retry, and Change the gearing from its result, keep the one set.
- **The result**: Next step within a chapter ("2 · Rear-wheel drive"), Next chapter after its last (BRAKING), none after
  the wing (`lessonAfter` is the next in `LESSONS`); and the chapter's Notebook. A step of braking has its question's
  answer and the chart, another its task and its time beside the steps it repeats, as before.
- **The notebook** of a chapter whose stops are not measured: each step with the driver's best, and on the card the
  game's own time for each as a bar, the driver's best beside it ("1:40.0 · you 1:35.2"): its rule's (`par`), or on a
  stage the pace (the bar's share of the target, as the result's table has it). The guess, where a step has a question.
- Tests: `test/school.test.ts` holds the chapters' steps by id, 26 lessons, the three gone, the list in chapter order, a
  chapter's id no lesson's, each step's name its own, Next across chapters, and the keys of the lessons that were in
  each course; `test/menu.test.ts` the list's six rows and counts, a chapter's card and screen, Next step and Next
  chapter, the setting cleared on a step and kept on a retry, and a notebook with no stops (the pace's share, the par,
  no pace).
- Seen in headless Chrome on the graphics card: the list at 1280 × 720; CORNERS' screen and its notebook; the wing's
  step after the gearing's with its kit Off and the preview; the rear-wheel-drive launch driven by the autopilot and its
  result, Next chapter BRAKING.
- **The bar of a lesson on a stage** was made twice in the browser, since the school began (the advisor found it):
  the page gave `judgeFinish` the bar (`lessonBar`, the pace over 0.7, the target its card shows), and `judgeFinish`
  took it as the pace and made the bar of it again, so the corners, the hairpins and the snow passed within the pace
  over 0.49, some 43% slower than the target shown (CORNERS: the card 0:54.9, the browser 1:18.4), and the result said
  that bar. The tests gave it the pace, and held the bars as meant. `judgeFinish` now takes the bar, the one number the
  card shows. In headless Chrome on the graphics card CORNERS driven by the autopilot at 0.6 of the pace is "Not yet ·
  1:06.3, and the bar is 0:54.9" (it passed before), and at 0.8 "Passed · 0:50.6". A test judges every lesson that is
  judged at its finish within its bar and past it, and the bar its text names; with the bar made twice it failed. The
  passes kept from before, of a run between the two bars, are kept and counted, as the user decided on 2026-12-21.
- Not done (the plan's next steps): each chapter's questions, measured as braking's are (since done: The chapters'
  questions); each chapter's look at the
  physics (a traction circle with the front and rear axles' dots for corners and snow, the landing's speed for jumps,
  the wheelspin for launch, the wing's force against the weight for setup); medals, once the bars are driven by hand;
  new steps (the launch on LHS 1140 b and Titan, a long jump on the Moon); a ghost of the run compared; a last step
  through the portals.

### The chapters' questions (2026-12-21)

The user asked: "continue with the per-chapter questions next and then the chapters physics visuals". Every step of
every chapter now has a question before it, as braking's have: a dialog at Start, which says a figure to start from
(of the step or of one before it), three options of the figure asked, and after the run the answer, the two figures
and why. The questions, their options and the probes' rules are chosen without the user.

- **What is asked** (`Probe`, `Quiz.ask` and `Quiz.given.probe` in `school.ts`; measured by `measure-probes.ts`, the
  figures printed by `node tools/probes.ts` and kept in `Quiz.figures`): each a figure of a step's car on its world
  with the assists it fixes, driven as the school's tests drive (steered at the road 6 m and half a second ahead).
  `sprint`: from rest flat out to a speed, s, on the step's own course or a test strip of a surface (Infinity: not in
  60 s, "Never"). `jump`: held at a speed over the step's jumps, the flight off one, m, from where the car left the
  ground within the jump's half-length of its crest. `bend`: the highest speed, whole km/h, that the car holds through a
  bend of 180° of a radius on a level strip after 300 m of run-up, with its middle on the road and never more than
  1 km/h under it (the advisor asked that a speed the car does not reach not be taken as held). `press`: what the aero
  kit presses the car down with at a speed, as a share of its weight, ½ ρ v² times its lift area (preview.ts). A
  question of the setup names its setting (the shortest gearing, the kit at Medium), whatever the driver has set, and
  so does its answer after the run ("From rest to 200 km/h, flat out, in the shortest gearing: never."), so that a
  driver who set stock and reached 200 reads which it was (the advisor found it missing). Each reason says no more than
  a test holds (the advisor found three that did: the jump's square law is said of this jump; the front-wheel-drive
  car's running wide out of a bend became advice; the push on Titan is the air's and the weight's together); the wing's
  tip said Titan's air four times as dense, and says four and a half.
- **The questions** (answer in bold; the other options what a reason that leaves something out gives; the answers'
  places spread over the three, as the advisor found 15 of 19 in the middle first):

  | step | given | asked | options | measured |
  | --- | --- | --- | --- | --- |
  | LAUNCH 1 | 0–50 km/h 1.7 s | 0–100 | 3.5, **5**, 7 s | 5.03 (twice the speed, about three times as long) |
  | LAUNCH 2 rear-wheel drive, no TC | the four-wheel-drive car 0–100 5.0 s | flat out, steered straight | 4.5, 5, **7** s | 6.97 (200 kg lighter, more power per kg; with traction control 6.52) |
  | JUMPS 1 | third jump at 70 km/h 17 m | at 90 | 17, 21, **28** m | 27.6 ((90/70)² = 1.65) |
  | JUMPS 2 electric | the four-wheel-drive car at 90, 28 m | 170 kg heavier | **28**, 33, 40 m | 28.1 |
  | JUMPS 3 Mars | Earth at 70, 17 m | | 17, 27, **46** m | 46.1 (1/g) |
  | JUMPS 4 LHS 1140 b | Earth at 90, 28 m | | **15**, 20, 28 m | 14.6 |
  | CORNERS 1 | bend of 100 m on gravel 96 km/h | 25 m | 24, **48**, 96 km/h | 48 (√R) |
  | CORNERS 2 hairpins | 25 m on gravel 48 | on tarmac | 48, **55**, 63 | 55 (a third more grip) |
  | CORNERS 3 front-wheel drive | the four-wheel-drive car on tarmac 55 | | 40, **53**, 70 | 53 |
  | CORNERS 4 electric | the four-wheel-drive car 96 | 170 kg heavier | 70, 80, **93** | 93 |
  | CORNERS 5 Moon | Earth 93 | | 16, **37**, 93 | 37 (√g) |
  | CORNERS 6 LHS 1140 b | Earth 93; below freezing | | **112**, 128, 174 | 113 |
  | SNOW 1 | gravel 96 | on snow | 48, **83**, 96 | 83 (three quarters of the grip) |
  | SNOW 2 rear-wheel drive | the four-wheel-drive car 0–60 on snow 3.3 s | | 3.3, **6.4**, 13 s | 6.40 |
  | SNOW 3 front-wheel drive | the rear-wheel-drive car 6.4 s | | **6.7**, 9.5, 13 s | 6.67 |
  | SNOW 4 electric | the four-wheel-drive car 3.3 s | | **3.1**, 4, 5 s | 3.12 |
  | SNOW 5 fan car | the electric car on snow 82; the fans 1.4 times its weight | | 82, 100, **130** km/h | 132 |
  | SETUP 1 gearing | shortest 0–100 5.0 s (stock 5.03) | 0–200 | 10, 22 s, **Never** | never (top gear ends at 193) |
  | SETUP 2 wing | the kit at Medium at 40 km/h on Earth, 1% of the weight | on Titan | 1, 5, **40** % | 41.3 (4.5 × the air, a ninth of the weight) |

- **LHS 1140 b's gravel**, found for these questions: the electric car takes the bend there at 1.2 times Earth's speed,
  not √1.87 = 1.37 times, because its land's loose stuff is snow (`Land.looseSnow`; it is 267 K there), on which the
  tyre grips as on snow: with it as gravel, the bend is 128 km/h, √g times Earth's, and the stop from 40 km/h 4.5 m,
  Earth's 8.2 m over the gravity; on tarmac the bend is already 1.37 times. This is the braking chapter's longer stop
  there, and its question's reason now says so.
- **The words**: an option with its unit ("48 km/h", "Never", "40% of its weight"); after the run "You chose 48 km/h:
  right.", "A bend of 25 m on gravel: up to 48 km/h. A bend of 100 m: up to 96 km/h.", and why (braking's figures are
  said so too since: "The stop from 40 km/h, brake held: 45.7 m. On Earth: 8.2 m."); the notebook "Your guess for a bend
  of 25 m on tarmac: 48 km/h; the closest is 55 km/h.". A step's result has the answer in place of its task, over the
  table of the steps it repeats. Each chapter's note says "Before each, guess …". The rear-wheel-drive car's tip says
  that flat out the tail steps out and is to be caught with the wheel: steered, flat out passes (14.99 s within 15.5),
  where held straight (the test) it spins.
- Tests (`test/school-questions.test.ts`, 3.4 s): every step has a question that gives a figure of its step or one
  before it, three options from the least, the answers' places spread; the figure given in each question as measured,
  and each answer the closest by a clear margin (Never apart); the figures kept driven again (each bend: held at its
  figure and not at one more; a speed the car does not reach not held), the kit's push against ½ ρ v² C_L A / (m g)
  written out; and each law the reasons name against the figures (√R, √g, 1/g, (90/70)², about twice, the fans' 1.4
  times the weight, 128 km/h with LHS 1140 b's loose stuff as gravel, and the rest); the answer's lines of each kind;
  the dialog's options with their units, and that an answer or a skip drives the setup's step with its setting as set.
  With a bend's figure kept wrong, an answer in the wrong place, a bend held 30 km/h under its speed, the given figure
  said as the asked, or a flight off any jump, a test failed.
- Seen in headless Chrome on the graphics card: CORNERS' first question at 1280 × 720, the gearing's at 390 × 844
  ("Never"), and the first jumps step driven by the autopilot, its result with the answer, both figures and why.
- Not done: a question drawn from the driver's own run.

### The chapters' physics in the HUD (2026-12-21)

The second half of the same request ("… and then the chapters physics visuals"). Every step shows one thing of the
physics while it is driven, chosen for what its chapter teaches (`school.ts`: `lookOf`, `LOOKS`; drawn as data by
`src/ui/look.ts`, in the HUD by `readout.ts`), and the step's screen has its switch where braking's guide had its own:
"Grip circle", "Landing", "Wheelspin", "Gears" or "Downforce", On or Off, its note saying what it shows and that it is
one switch for all lessons ("This switch applies to all lessons.": `prefs.guide`, as the advisor asked; on a setup step after its setting). Braking keeps
its stopping guide on the road.

- **The grip circle** (CORNERS, SNOW): two dots, F and R, the forces that each end's tyres on the ground give, along
  the wheel (up: pulling, down: braking) and across it, over the most that they could there (each wheel's `fLong`,
  `fSide` and `fMax`, as the testing mode reads them), with a short trail; on the ring that end has no more to give.
  Two dots and not one for the car, as an end can slide while the other grips. No ring for Earth: the ring is the grip
  the tyres have now, whatever the world (the advisor's point, from the proposal). A dot turns hot when a tyre of that
  end slips past its peak (`Wheel.slip` over 1; past it the force falls, so a sliding dot may come in from the ring,
  as the advisor found), and the line under the circle says which, as the end does now while its dot is smoothed (the
  advisor found a quick change from the throttle to the brake said the other way): across, "Front past its grip: the nose runs wide",
  "Rear past its grip: the tail slides", or both; along, "Front wheels spinning: ease the throttle" or "… locking:
  ease the brake" (the advisor asked that a spin not be said as running wide). Wheels off the ground are left out.
- **The landing** (JUMPS): after each flight of a quarter of a second or more (`measure.ts`: `AIR`), how far and how
  long ("24.7 m in 1.0 s in the air"), the speed into the ground and the fall on Earth that reaches it, v² / 2g ("Down
  at 6.8 m/s: as fast as a fall of 2.3 m on Earth"), and the damage it added ("No damage", "Damage +3.1%"), both over
  the half second after it (one end may touch softly before the other comes down hard; a bounce ends it early, and a
  hit in it counts as the landing's, as the advisor found). The flight is measured from the last step on the ground.
  Said as a speed, so that on Mars it is no claim about the damage. The speed is the touching point's along the ground's normal,
  the car's spin with it, as the suspension's damper reads it: a new field of each wheel, `Wheel.into`, the most over
  a step's substeps, which the step does not read (the advisor found that the wheels' `nx`, `ny`, `nz` are not the
  contact's normal, and asked for this). The reference is unchanged.
- **Wheelspin** (LAUNCH): the driven wheels' slip along the road over the slip at which the tyre pushes hardest, as a
  bar to 2 with its line at 1: "Gripping", "Past best grip", "Spinning" (hot, past 1.3).
- **Gears** (SETUP, the gearing): "Gear 4 runs out at 156 km/h", the redline over the gear's and the final drive's
  ratios times the wheel's radius, and the speed as a bar against it.
- **Downforce** (SETUP, the wing): the body's, the wing's and the floor's push as a share of the weight, "4% of the
  weight".
- Where: bottom right, in the space a lesson leaves free; on a phone in the sky at the top right, under the calls, as
  at the bottom it covered the car and the split's message. Not in a replay, and none where the switch is off.
- Smoothed over 0.08 s; a point of the trail every 0.05 s, ten of them; a landing shown for 8 s or until the next;
  the hot spin at 1.3: chosen.
- Tests (`test/look.test.ts`, 0.2 s): a drop lands at √(2 g h) after √(2 h / g) in the air, on Earth and the Moon,
  said as the fall on Earth of h g / 9.81, and at the game's step of 1/60 s at g t, t within a step of the time in the
  air; a car that lands tail first said at its front's harder touch after its rear's; a throw at 8 m/s as long as 8 m/s times its time up; a nose-first landing
  as fast as the touching point's −(V + W × r)·n, more than the centre's by the nose's spin; a hop of 0.18 s is no
  landing; the dots as the sums over the wheels on the ground; a car braking with no anti-lock locks its front wheels
  (the dot down, "locking"), and the rear-wheel-drive car flat out on gravel spins its rear ones (up, "spinning", the
  bar hot), and a lock just after a spin said as a lock while the dot is still on the pull's side; the driven wheels of each car; the top gear's speed as `limitSpeed`; the push as the forces over the
  weight; the switch's row and note on the screen. With the said fall by a g of 9, a landing under a quarter of a
  second kept, the speed into the ground without the spin, the dots scaled, a spin said as a lock, or a slide along
  said as across, the advice by the smoothed dot, the first touch kept, or the flight measured from the first step in
  the air, a test failed. The advisor found the panel shown empty in every race (it was not hidden until something
  was to be shown); it is hidden from the start, and a race was seen without it.
- Seen in headless Chrome on the graphics card, each driven by the autopilot: the grip circle on CORNERS at
  1280 × 720 and 390 × 844, and on snow in the rear-wheel-drive car; the landing after the second jump at both sizes
  (24.7 m, 6.8 m/s, 2.3 m, no damage); the wheelspin at GO at both sizes; the gear (4, 156 km/h) and the downforce on
  Earth (4%). Not driven by hand.
- Not done: a look in a lesson's replay (a lesson has none); the flight's arc ahead of a jump; force arrows on the car.

### Passes with the help on, and the step's world behind its screen (2026-12-21)

(Since 2026-12-31 the switch is gone, the help always on and best times kept: the next section.)

The user decided three things left to them: "previous passes can be kept. runs with guide/visuals should not count as
best times. yes, lesson menu could show own world behind it".

- **No best time with the help on.** A lesson's run is helped where its switch (the stopping guide or the step's look
  at the physics, `prefs.guide`, On as it comes) was on at its start or was turned on in it (`helped` in `main.ts`,
  set as each run starts, as Retry does, and latched as the settings change). A pass that is helped keeps no best
  time, nor the speeds of a run that set one; it is kept as a pass, on the step's page in the notebook under the
  lesson's key (`Page.passed`, `lessonKey`: a lesson made another task later is not passed by it, as the advisor
  asked). The stops measured are kept either way: a distance, not a best (the advisor's reading of the user's words).
  The menu counts a step passed with a best figure or such a page (`MenuContext.passed`); where a step is passed with
  no best, its card says "Best: Passed · no best time yet", the notebook "Passed" and "Four-wheel drive: passed, no
  best time yet.". The result of a helped pass says so as the switch reads: "Wheelspin: On, so no best time is kept.";
  the switch's note: "With it on, a pass keeps no best time. This switch applies to all lessons.". A pass kept before
  as a best stays one.
- **The step's own world behind its screen.** On a step's screen, its question or its notebook, the picture behind
  the menu is the step's own: its stage, world and car, with the one setting it opens (the wing's kit is seen), built
  a moment after it changes as the picture follows the choice (`follow` in `main.ts`; `stepBehind` in `menu.ts`). On
  the school's list and a result it stays as it is (a result shows over its run, and its notebook is of the same step,
  so the verdict is kept); elsewhere it is the menu's choice. A lesson judged is no run to keep: the next step's
  screen builds its own (the advisor found it would not, as a judged run is still "behind" the menu); a run that is
  only paused is kept, and so is a judged one while its pause is open or under the screen open (a lesson judged in its
  run can be resumed: the advisor found the pause's keys would have lost it). The speeds of a helped run are said in
  its result and not kept, as the notebook's speeds are "your best" (the advisor's reading).
- Tests: the notebook keeps a pass by its key and reads it back; the menu counts a step passed with no figure, says
  so on its card and in its notebook, the result's line for a helped pass and none for one not passed or not helped,
  the switch's note, and the step behind each screen. Seen in headless Chrome on the graphics card: the Moon's step
  of braking with the Moon and its car behind it, the school's list keeping it and the home going back to Earth; the
  launch driven by the autopilot, its notebook and back with the verdict kept, and Next step building the
  rear-wheel-drive car behind it; the launch driven by a held key with the switch on (the pass in the notebook, no
  best, "Wheelspin: On, so no best time is kept.") and again with it Off (a best time of 13.3 s kept); the launch judged,
  its result put away and the pause opened, its keys moved: the lesson's run kept behind it, judged.

### The steps as a submenu, nothing to set, and the answer on the result (2026-12-31)

The user drove the school and asked for six things: the launch's question "is a bit unclear, if it mean time for 0-100 or
time for 50-100"; "remove choices affecting driving for lessons, should us predetermined value (wheelspin on), set for
that specific lesson"; "after completed lectures, I did not see any clear feedback on my initial quiz answer"; "a button
to start next lesson, directly skipping normal setup screen"; "maybe remove the steps chooser, instead having steps as a
submenu (?). Move notebook to main driving school menu"; and "\"All lessons\" button and back also seems to lead to the
same menu, which should mean we can remove the All lessons button". Asked, the user chose that lessons keep best times
again, and that the two lessons of the setup keep their one setting.

- **A chapter opens on its steps** (`chapterLines` in `menu.ts`, the screen `chapter`), a row each with "Passed · 13.3 s"
  once it is, at the first not passed. The card is the step's that the keys are on: its target, its best, what it asks,
  how it is judged, what it shows of the physics ("On screen: Wheelspin. …") and, once its question is answered, its
  tip. Enter starts it, after its question. A pointer that comes to a row reads its card; a finger's first tap does the
  same, and the card's button, Start lesson, or a second tap starts it. A step has no screen of its own any more, and
  the rows Step, Notebook and All lessons are gone with it.
- **Nothing is set in a lesson.** The look at the physics and the stopping guide are the step's (`lookOf`) and always on;
  the switch (`prefs.guide`) is no more, and one kept in the store is not read. As every run of a lesson now has the
  same help, **a pass keeps its best time again**, with the guide on too, and the speeds of a run that sets one: this
  takes the place of the rule of 2026-12-21 (Passes with the help on). A pass kept between the two dates with no best
  time stays a pass (`Page.passed`, read and no longer written) until a run sets one.
- **The setup's two lessons** keep their screen, with their one setting and Start lesson, as the setting is the task
  (THE GEARING cannot be passed as it comes). It opens on the setting; until now on Start.
- **The answer** (`quizAnswer` in `school.ts`: `Answer`; drawn by `ui/menu.ts`) is a part of its own at the top of the
  result's card: "Your guess: right" in lime, "Your guess: wrong" in orange or "You made no guess", the question again, its three
  options with "Your guess" and "The closest" (or "The answer", for Never) on theirs, the two figures and why. Before,
  it was the first of the card's small lines, "You chose 3.5 s. The closest: 5 s.", with no question beside it. A lesson
  driven again, whose question is not asked again, shows the guess kept in the notebook, where it said none. The
  card is wider, and of the lesson's facts it has the best alone: the target is under the title.
- **Next lesson** is the first row and the lit one after a pass, the second under Retry after a miss, by the name of the
  step ("2 · Rear-wheel drive") or of the next chapter and its first ("BRAKING · Tarmac"), where it was Next step or
  Next chapter and opened that step's screen. It starts the lesson from there: its question over the result, and it
  drives; at once where the question is answered. Before the setup's two it opens their screen. The dialog's title
  names the lesson, as it may come with no card of it. Under a question over a result the picture and the verdict stay
  (`stepBehind`), so that Esc is the result again.
- **The notebook** is a row of the school's list, after the chapters, and has all six chapters, each under its name; the
  card is that of the chapter of the row the keys are on, as before. Enter on a step goes to it among its chapter's
  steps. On the school's list its card has how much of each chapter is passed.
- **The words**: "How long does it take from rest to 100 km/h?", and so for the gearing's 200 km/h. Braking's seven ask
  "What is its total braking distance on gravel, from the same speed?", where they asked how much road the car needs: the
  user found it unclear "if it was total breaking distance or additional distance". The school's list
  says its keys as they are (Enter opens, Esc goes back), where it said "← → change" and "Enter/Esc done".
- Tests: `test/menu.test.ts` (the steps' rows, card and keys, the pointer, a click and a finger's taps; the answer right,
  wrong and with none; Next lesson from every lesson to the one after it, asked or at once, and before the setup's their
  screen; the notebook's 26 rows and its ways back; the picture kept under a question over a result; the random walk
  comes to the new screens), `test/school-chapter.test.ts` and `test/school-questions.test.ts` (the options marked; a
  time from rest asked as one), `test/notebook.test.ts`, `test/prefs.test.ts` and `test/preview.test.ts`. With each of
  six errors put in (Next past the question, or past the setup's screen, the picture not kept, the guess not marked, a
  setting carried to another lesson, the question's old words) a test failed.
- Seen in headless Chrome on the graphics card, at 1280 × 720 and 390 × 844: the list, the notebook, LAUNCH's steps, its
  question, the launch driven by a held key with a wrong guess, passed with its best time kept, its result, and Next
  lesson's question, Esc and the rear-wheel-drive car driving; at 1280 × 720 THE GEARING after the fan car's snow, and
  braking's first step by the autopilot with a right guess, the guide's words over the road, and Retry with the guess
  kept. Not seen: a finger on a phone, a gamepad.
