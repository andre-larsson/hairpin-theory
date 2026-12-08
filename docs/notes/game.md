# The game around the driving

The menu, a rally as an event, rivals with a character and the driver's setup. The cameras, replays and ghosts are
in cameras-replays-ghosts.md.

These are the notes that were in AGENTS.md until 2026-12-08, as they were written when each part was made: what it
does, where its numbers come from, what was measured and what is not done. Add to the part you change; AGENTS.md
has only the rules and where things are.

Where a note says "the plan's step" or "see", it means a section of these notes. The plan of 2026-12-08 had twelve
steps: 1 tyre lag and the heap, 2 reaction torque, 3 the centre of pressure and the wing, 4 damage by part, 5 grip
along the road, 6 the soils, 7 tyres and energy (all in `driving.md`, with Heat and Cold and the hours); 8
conditions (`picture-and-sound.md`, with Light, Land and Sound); 9 more in the road, and of 12 the stages the other
way, the stage of the day and the courses on a world's land (`stages.md`, with the domes and the mountain stage);
the menu, 10 a rally, 11 the rivals, and of 12 the driver's setup (`game.md`). Environment and vehicle, Vehicles,
Other worlds and cars, Super-Earth and Own are in `cars-and-worlds.md`; the Reference, Determinism and Accuracy in
`reference.md`.

## The menu

The menu as it is now is in `menu.md`. What this section says of the choice, its address and `begin` holds; what it
says of the panel's rows, the keys and the smoke is the menu as it was until 2026-12-08.

The menu (the plan puts it between steps 9 and 10, which need it): done, on 2026-12-08. A choice is pure data
(`src/game/choice.ts`): `choiceOf` reads it from the address's keys (`CHOICE_KEYS`: stage, world, car, wing,
weather, hour, setup; since then rally, day, land, reverse, the setup's five, ride, springs, brakes, diff and
gearing, and the fourteen of the driver's own things: see Own), `paramsOf` writes it back with the first choice's
values left out (so the first choice is the bare address), `resolve` says what it runs (the course and the course on
the world's land, the air under a dome or in the weather and the hour, the car that runs and the car set up for the
world with its wing, why a car or a weather is not offered, and the best time's key), and `rowsOf` and `stepRow`
make the menu's rows and step through them, passing over what is struck and round past the ends.
`test/choice.test.ts` holds that every address in this file, and some that name things wrongly, resolve as the page
resolved them before the menu (its code kept in the test word for word), that a choice goes to its address and back,
and the rows on the Moon and under a dome. The page (`src/main.ts`) builds a run with `begin(choice)` without
loading the page again: the stage, the picture (`view.show` frees the stage it replaces: after ten changes of stage
the graphics card holds 287 geometries and 4 textures, as before them), the panel, the best time and a race waiting
to start; Drive with the same choice starts it again. The menu (`src/ui/menu.ts`) is shown in the panel in place of
the race's numbers: a row for each thing to choose, the row the keys are on lit, what is struck with its reason
under the rows, a line with the stage, its length and ground and the best time there with this car, and Drive. It
holds a choice of its own until Drive, which writes it into the address (`history.replaceState`; the page's own
keys, auto, camera and gearbox, stay; at is dropped). Keys: Esc opens it at any time and pauses the race; in it ↑ ↓
pick a row, ← → choose, Enter drives, Esc goes back to the race as it was, paused; on a gamepad the d-pad, A and B
(Start goes back), and B opens it from a pause or after the finish. A bare address (or one with only the camera or
the gearbox) opens on the menu; one that names a choice, `auto` or `at` starts that run at once, so `tools/smoke.mjs
--query` runs as before. While it is open the race does not step and the picture holds. `npm run smoke` opens the
bare address on the menu, drives with Enter, then after the keys and the pad chooses the Moon with the keys (the
electric car current, the other three struck with the reason, the weather and the hours struck, the address
`?world=moon`), then CRATER RING (Earth's air, every car offered), goes back with Esc to the paused race, and
changes stage ten times; `--size 390x844` takes the picture at another size. Places for the rally (step 10) and the
driver's setup (step 12) are left in the code (a row is data in `rowsOf`), not on the screen.

## A rally as an event

(10) A rally as an event: done, on 2026-12-08, additive (the reference is unchanged, and Earth's courses drive as
before). `src/game/rally.ts`: a rally (`RALLIES`: FOREST AND HILLS, north-cut and mill-race then ridge-road and
switchbacks; SNOW AND ICE, frost-line and col-descent then north-cut and switchbacks; each loop needs other tyres
than the other) is driven in the world and the car chosen in the menu, its stages one after the other with one time
(`rallyTime`: the stages' times with their penalties, and the lateness at service). Before each loop the driver fits
a set of tyres for one surface (`Vehicle.fitted`: on another surface's road they grip as that surface's own tyre
does, less a tenth, `OTHER_SURFACE`, the same rule as past a change of surface, and warm as their own compound; the
pace knows; unset, the stage's own, so every number of the reference is as it was) and carries 0 to 2 spare wheels
(`withSpares`: 20 kg each, 1.9 m behind the centre of mass, in the mass and in the pitch and yaw inertia; both
chosen, the mass quoted from memory). What a stage leaves on the car stays for the next (`Carried`: the bodywork,
the steering's pull, the broken parts, the coolant and the battery's charge; the brakes and the tyres cool to the
air's temperature between stages); a new set of tyres has no flat. On a stage, with the car standing, F (X on a
gamepad) fits a spare in place of the worst flat tyre and puts 2 minutes on the clock (`SPARE_TIME`, chosen).
Between the loops, a service of 30 min (chosen): the driver chooses the repairs (a damper 8 min, a rear arm 12, the
radiator and its coolant 10, the gearbox 20, the bodywork and the steering 15, each chosen; the battery by a 50 kW
charger, from what it holds to its start's share), and each minute or part of one past the budget costs 10 s (as the
world championship's rules have it, quoted from memory). In a rally a stage is driven once: Enter after it goes on,
and Enter while paused does not start it again. The page (`src/main.ts`) shows a rally in the panel's screens
(`src/ui/menu.ts` is now any screen: rows, a line about it and lines under it, why, one action): the menu has a
rally row; a rally opens on its first loop's tyres and spares; after each stage, Enter goes to the next, to the
service or to the result, which lists each stage's time and keeps a best time for the rally, the world and the car
(none with `auto` or `at`). Esc from a rally's screen opens the menu, and Esc there goes back to it.
`?rally=forest-hills` names a rally in the address (the menu writes it); with `?at`, each of its stages starts
there. `test/rally.test.ts` holds a loop driven by the autopilot with the damage of its first stage still on the car
in its second, the service's repairs and lateness and the charger, the spare, and the fitted tyres' grip on tarmac
and on switchbacks' two surfaces; `npm run smoke` drives FOREST AND HILLS through its four stages from 10 m before
each finish (`?rally=forest-hills&auto=0.9&at=99999`), with two spares, the service and tarmac for the second loop,
to the result. The checks before it: the compound scaled by the gravity (above), so that a loop's set of cold tyres
is drivable on every world. A rally's best time is kept under one key for the whole rally (`rallyKeyOf`: the world
in the weather and at the hour that any of its courses offers), whichever stage is chosen. F works before GO too,
for a flat that the last stage left (the time goes on the clock). The smoke also drives a rally with the keys:
before GO a flat, which F mends; a damper broken on the first stage that the second still has, and that the service
repairs (`--service-shot` takes its picture); `window.hairpin.car()` hands the smoke the car. A limit: ice grips
every tyre alike (`MU_ICE` in `underfoot`), so a set of snow tyres gains nothing on col-descent's ice, where studded
tyres would.

## Rivals with a character

(11) Rivals with a character: done, on 2026-12-08; the races' standings recorded again (nothing else in the
reference changed, and every drive is as it was). `src/game/rivals.ts`: seven rivals (`RIVALS`), each with a speed
(`base`, a factor of the pace's time at `PAR`, 1.12, as before), a factor for each surface (on a road that changes
its surface, the two by length) and for some worlds (L. AKERVIK is quicker where the gravity is low, D. FORSMARK on
LHS 1140 b), and a `risk`, mistakes in a kilometre on the average (R. CASTELLAN is as quick as the next but makes
0.3 a kilometre, the rest 0.02 to 0.15). Their number on a stage is Poisson's for the risk times the length; each is
at a place along the stage drawn evenly, costs 2 to 12 s (`MISTAKE`) divided by the speed scale (longer where
everything is slower), and ends the rival's run with a chance of 0.08 (`RETIRE`); every number is chosen. The draws
come from a stream of the rival's own, seeded by the stage's seed, the world's id (in its weather and at its hour)
and the rival's name, so the same stage on the same world gives the same times, and a rival added or the list
reordered leaves the others as they were. A rival's time at each split and at the finish is the pace's time to that
place (`paceTime` in `pace.ts`, the same sum as `refTime`, which it equals at the finish to the last bit) times
their factors, with the mistakes before it; from a retirement on, Infinity (null in the reference). They are worked
out when the race is made (`race.rivals`), from the pace of the car the driver chose: in a rally, the car without
the tyres and spares the driver fitted (`createRace`'s `rivalCar`), so that gravel tyres on tarmac slow the driver
and not them. They stay times and not inputs, as the determinism findings ask. The standings at the finish read them
(`standings(rivals, time)`; a rival who retired is last); at each split the message says the place and the gap to
the rival just ahead, or in first place to the one just behind (`gapAt`; "Split 1 · 02:13.4 −0.6 · 3rd, 1.2 s behind
M. VIRTASALO"). A rally keeps each stage's rival times (`StageTime.rivals`) and adds them up (`rallyStandings`,
`totalStandings`: a rival who retired from a stage is out of the rally, and the driver's total has the lateness at
service in it); the service's and the tyres' screens say the place after each stage, and the result lists the
standings with the gap to the first (in minutes from a minute on). Over the eight courses on the five worlds, with
each world's car, 14 of 280 rivals' runs end in a retirement. E. HALLGREN, clean, is quicker than the autopilot at
0.9 on every surface (1.04 to 1.10 of the pace), so the autopilot is first only where he makes a mistake:
`test/worlds.test.ts`, `vehicles.test.ts` and `domes.test.ts` now take places 1 to 4 where they took 2 to 4.
Recorded again: the three races' standings (frost-line's has R. CASTELLAN out); the drives, the races' events and
digests and the scripted runs are as they were. `test/rivals.test.ts` holds `paceTime` against `refTime`, a rival
with no mistakes to the last bit (by surface, by world and past a change of surface), the mistakes' mean (to 15%
over 400 rivals) and the retirements' count, the cost under a low gravity, the draws' independence, the rivals
unchanged by the driver's tyres and spares, the gaps at a split, and a rally's totals; `npm run smoke` checks the
first split's message (`--split-shot` takes its picture) and the rally's standings on its result.

## The driver's setup

The driver's setup: done, on 2026-12-08, additive. `withTune(vehicle, tune)` in `vehicle.ts` (`Tune`: `ride`,
`springs`, `brakes`, `diff`, `gearing`, each a whole step from −2 to 2; as built, all 0, it gives the car itself):
the ride height 2 cm a step (each surface's `cgH`: the springs as long as they need to be, so the body and its
centre of mass rest higher); the springs and the anti-roll bars 15% stiffer a step and the dampers by its square
root, so that they damp the bounce as much as a share of critical (the ride height stays, as the springs' length is
made for it); the front's share of the braking torque 3 points a step, the total as it was; the differentials'
couplings and their limits 60% stiffer a step (the centre one too); the final drive, or each motor's reduction, 6%
shorter a step. Every step is chosen. It applies after `setUpFor`, so on another world it moves the car set up for
that world. The pace knows none of it (it knows neither the springs, the brakes' balance, the couplings nor the
gears), and the rivals drive the car as built (`Run.rivalCar`). The choice has a key for each in the address
(`?ride=1&springs=-2&brakes=2&diff=-1&gearing=1`), and a best time with a setup is kept apart (`+ride1+springs-2…`
after the car in the key; as built, the key is as it was). The menu has a setup row: As built, or Change (Own once
changed), which opens a screen of its own (`tuneRows`, `tuneWhy`: a row for each, its five steps named, the brakes
by the front's share; Enter or Esc goes back to the menu, on the setup row). `test/tune.test.ts` holds that as built
is the car itself and its key and address are as before, the address and the key with a setup, that the ride height
raises the car at rest by its steps and the springs leave it where it was (to 0.1 mm), the dampers' share of
critical, the brakes' total and share, the couplings and the gearing, that each setting changes a short run on the
pad, and that the autopilot drives crater-ring at each extreme of each with no reset in 1.05 to 1.25 of the pace; on
the Moon's north-cut the electric car at each extreme drove it in 1.135 to 1.136 of the pace with no reset. `npm run
smoke` opens the setup from the menu, makes the springs stiffer, goes back and drives (`--setup-shot` takes its
picture).
