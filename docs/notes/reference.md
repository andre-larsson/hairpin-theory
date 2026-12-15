# The reference, determinism and accuracy

What holds the simulation: a record that is exact to the last bit, what was found about other engines, and the tests
against answers that physics gives without the simulation and against measurements of real cars.

## The reference

`test/fixtures/reference-earth.json` is the regression record of this code: the three stages on Earth with
`RALLY_CAR`, as the simulation and the race rules drive them. `test/record.ts` has the functions that make each part
of it, and `tools/record.ts` (`npm run record`) writes the file with them; the tests run the same functions and
compare. For each stage it holds digests and samples of the road, every pacenote, digests of the land, the obstacles
and the scenery, a drive by the autopilot (the car each second, its shifts and hits, and the finish tick), a few short
scripted runs, digests of the three meshes, and races. The drive hits no obstacle, steers with a stick, shifts by
itself and stays on its wheels, so the scripted runs do the rest: `post` hits a gate post (it aims at the post as it
goes when it is recorded, and its inputs are kept); `keys` and `keys-no-aids` steer with keys and pull the handbrake
at speed; `manual` shifts by hand through neutral and reverse, and one shift is refused; `roof` lands on the roof. The
drive and every run also have a digest of the state of the car and its wheels after every tick (`fullState` in
`test/support.ts`), so the comparison is tick for tick and to the last bit; it leaves out the state that the
reference's car never changes on Earth's land: each wheel's sinkage into soft ground and its tyre's temperature, and
the battery's charge. `retry` is a road whose first layout crosses itself, so that it is built from a second try.
`autopilot` (every stage) is a whole race, from the countdown to the result. `trouble` (north-cut) has the keys held
through the countdown, shifts by hand, a reset by the driver, an off-road reset, a rolled reset, the wrong way, a car
turned just short of the wrong way, a car stuck beside the road, both splits and the finish, with three resets'
penalties in them (30 s since 2026-12-14, when a reset came to cost 10 s; 15 s before). A race has its events (count, go, note, split, reset, hit, broke, shift, finish, done, and the two warnings), its
standings, and a digest of the car and the race's numbers after every tick. The recording stops if a run or a race
does not do what it is there for (the post is not hit, the resets are not the three kinds, and so on).
`test/reference.test.ts` holds the simulation and the mesh builders (`src/render/mesh.ts`, `stage-mesh.ts`) to all of
it but the races; `test/race.test.ts` holds `src/game/race.ts` to the races. History: until commit `9186033` the file
was baked from Loose Gravel's own sources and race rules, run as they are, and this code reproduced it to the last
bit; the first recording from this code was the same file to the byte, but for its description. Recorded again
three times on 2026-12-15: for the fields, villages and moor on the three (`stages.md`, Zones on the reference's three:
the worlds' and meshes' digests, and the trouble race, which then ran into a fence's post), for the fences' posts that
give way (`driving.md`, Fences' posts that give way: the trouble race breaks two posts and reaches its splits as before
the fields), and for a car that stops within the run-off, which is held there as when parked (`src/game/race.ts`,
runOff: the trouble race crosses the line slowly and had stopped and crept by millimetres; its last three checkpoints,
after its finish, changed in their last digits, by 2e-14 m along the road); every other race of it was the same to
the last bit each time. Do not edit the file
by hand. Record it again on purpose when a change is meant to change the driving, look at what changed in it, and say
so in the commit.

## Determinism

The numbers hold on the Node that recorded them (v24.16.0, V8 13.6; the file records it), and the file baked from
Loose Gravel also held on the workflow's Node, v24.22.3, where all the tests passed on 2026-12-07; the reference as it
is recorded now holds there too (on 2026-12-09 the workflow ran all 383 tests on v24.22.3 and every one passed).
Measured: Node replays its own recorded inputs exactly. gjs 1.80.2 (SpiderMonkey), given the same recorded inputs,
ended 1.3 to 2.3 km from the recorded positions and did not finish. Chrome 157 (V8 15.7) is not the same to the last
bit either: `Math.sin`, `cos`, `tan`, `atan`, `atan2` and `exp` gave other last bits than Node 24 on some of 20,000
arguments (`sqrt`, `hypot` and `pow` agreed). With the autopilot steering in the browser itself, Chrome 158 (V8 15.8)
ran north-cut to the same ticks (on 2026-12-09: GO 283, finish 18106, result 18287), and at each sample, every tenth
second, the car's place along and across the road (`s`, `d`) was within 5.46e-12 m of the reference (`npm run smoke`
measures this). Firefox and Safari are not tested. So recorded inputs are a test fixture for one engine only, a driver
that reacts stays close across engines, and ghosts and rival cars that a player sees must be recorded positions, not
inputs.

## Accuracy

`test/accuracy.test.ts` holds the simulation to answers that physics gives without it, on a flat pad (`test/pad.ts`: a
stage whose ground is level, with no bumps, no drag and nothing to hit; a car stands on its height grid, far from its
road). A run is made with the game's substep (1/240 s) and with half of it, and the two must agree to 0.1% (the load
in a steady corner and what the pace asks for are measured with 1/240 s alone). What it holds, and how near the
simulation is: the flight of a thrown car (time, range and height; one step short, an error of the first order and
nothing else); spin in flight; the stopping distance with locked wheels, by the grip, the load on each axle and the
gravity (0.03%), and in air by the drag and the downforce (0.2%); the brake aid against locked wheels and against the
most the tyres hold; the cornering limit of a car with open differentials and stiff tyres whose grip does not change
with the load, by the balance of a steady corner (0.3%); the load that moves to the outer wheels, by the springs and
the anti-roll bars (0.1%); that the pace asks for no more in a corner than the car can do, on the three surfaces, for
every car on Earth and the electric car on the Moon, Mars and Titan (on tarmac on Earth by under 1%); the bounce on
the springs with and without dampers (the period 0.01%, an error of the second order); the time a car spun on locked
wheels takes to stop turning, by its yaw inertia (0.17% since the tyre's relaxation, see the plan's step 1); and the
top speed in a gear, by a balance of forces that knows the air, the limiter and the grip (0.15%; 1% where the grip
sets it). The laws of the tyre and of the driveline are written out again in the test, not imported: a change to the
model must change the test on purpose. 21 of 21 small errors put into `physics.ts` on purpose failed a test (gravity,
drag, downforce, front grip, the load factor, rolling resistance, the slide curve, the driveline, the limiter, the
order of the integration, springs, dampers, bars, inertia, the turning of the car), and so did 19 of 19 put into the
second car's driveline, `setUpFor`, the pace and what helps the driver, and 17 of 17 put into the oxygen rule, the
electric drive, the front-wheel drive's handbrake and the rolled reset, and 6 of 6 put into the gearbox's two rules,
its margin and traction control, and 25 of 25 put into the heat (see Heat). Below the grip, a car slows by its brakes'
torque over the wheel radius, against its mass and its wheels' inertia, to 0.3%: until `f3d7396` the brake was taken
off the wheel after the implicit tyre step, and in a steady stop the car slowed up to 4 times harder than its brakes
(31% harder at a third of the pedal on gravel). The times in Other worlds and cars and in Courses under a dome were
measured before it. What the tests showed: the car's axes (`fwd`, `right`, `up`) are those of the start of its last
substep; `rideH` does not know the bump stops, so under 2.5 g a car is put down 1.5 cm lower than it rests; with Loose
Gravel's couplings the differentials cost 5% of the cornering limit; in air as thick as Titan's under Titan's gravity
the top speed is set by the grip (the wheels spin at the limiter and the car does 30 m/s). A rolled car is put back
only once its body touches the ground (`car.bodyOnGround`): on the Moon a car can fly upside down for longer than the
2.2 s a rolled car waits.

## Validation (a draft, 2026-12-10)

`test/validation.test.ts` holds the simulation to measurements of real cars and to the literature, where Accuracy holds
it to its own model. Accuracy asks whether the code solves the model; this asks whether the model and the cars'
numbers are like the real thing. Each band names its source and how it was read. A result outside its band is a test
marked `todo` with what was measured, so `npm test` passes (Node counts a failing todo as no failure; checked) and the
gap stays in sight. A band is never widened so that a test passes. The sources were found by searches on 2026-12-10;
many pages (Car and Driver, MotorTrend, Autocar, NHTSA) refused the fetch, so a magazine that is not named here was not
read, not judged. A page "read through a web fetch" was read as a summary that quotes its tables; a PDF was read as its
text.

**A real car.** The Toyota GR Yaris of 2024, European, six-speed manual, on Michelin Pilot Sport 4 S 225/40 R18,
built from Toyota Motor Europe's and Toyota GB's specification sheets and press pack (PDFs): its gear ratios and two
final drives, 390 N m from 3250 to 4600 rpm, 206 kW at 6500 rpm, the red line at 7200, Cd 0.346, the wheelbase and
tracks, 60:40 to the front. Chosen, as nothing published gives them: 80 kg of driver and instruments on AutoBild's
1310 kg; a frontal area of 2.2 m²; the torque off the plateau from Toyota's chart of the Japanese engine (400 N m),
scaled to the European engine's published points; the body's other numbers from `RALLY_CAR`, scaled by the mass. The
tyre's grip, 1.28, is calibrated on AUTO ZEITUNG's stop from 100 km/h (33.8 m), so that stop is no test; the brake aid
stops some 6% longer than the tyre's peak grip would, so 1.28 is likely high. Against AutoBild's test of 9 February 2025
(read through a web fetch), ±5%, and for a step between two speeds ±0.1 s more (AutoBild gives tenths):

| | sim | AutoBild | |
|---|---|---|---|
| 0–50 km/h | 1.68 s | 1.8 s | 7% quick, todo |
| 50–100 km/h | 3.38 s | 3.2 s | |
| 100–130 km/h (3rd gear, 5200–6750 rpm) | 2.83 s | 2.5 s | 13% slow, todo |
| 130–160 km/h | 4.17 s | 3.8 s | 10% slow, todo |
| 160–200 km/h | 8.93 s | 8.0 s | 12% slow, todo |
| 60–100 km/h in 4th | 4.196 s | 4.0 s | in the band by 0.004 s |
| 80–120 km/h in 6th | 7.96 s | 7.8 s | |

From 50 and 150 km/h it stops in 0.266 and 2.20 times its stop from 100 (AUTO ZEITUNG: 0.263 and 2.25), and from 200
in 3.81 times (AutoBild's Supertest of the automatic: 4.06), todo. With the torque 20% more or less every time moves by
more than its band is wide (50–100 km/h 2.84 or 4.17 s; 60–100 in 4th 3.44 or 5.38 s); with 20% less grip the start
leaves its band (1.92 s). The
braking ratios change little with the grip: they test how the stop grows with the speed. Two hard tests sit at the
edge of their bands and gate the deploy: 60–100 km/h in 4th (by 0.004 s) and 50–100 km/h (3.38 s against 3.46).

What it shows. In 4th and 6th, from 2100 to 3900 rpm, the car is within 2 to 5% of the real one, with Toyota's
numbers and the game's model. From a standstill it is 7% quick to 50 km/h; the suspects are the grip (with 1.17 it
takes 1.76 s, in the band), the clutch that takes up at 4400 rpm with all the engine's torque, and a turbo with no lag.
Past 100 km/h it is 10 to 13% slow, worst from 100 to 130 km/h, which is all in 3rd gear between 5200 and 6750 rpm. No
one of the chosen numbers takes that away: a driveline that passes on 0.85 for the 0.81 brings the other steps within
3% (the car 80 kg lighter, within 5%) and leaves 100–130 7% slow; a drag area of 0.66 m² for 0.76 brings 160–200 within
3% and leaves 100–130 11% slow. So the torque above the plateau, where only the point at 6500 rpm is published, is a
suspect besides them (a European car of 2020, rated at 261 PS, made 279 PS on a chassis dynamometer). From 200 km/h
it stops 6% short; the suspects are the model's tyre, which grips as well at any speed, the body's lift, which is
none here (chosen), and the brakes' heat.

**The game's cars against real rally cars.** What rally cars do is seldom published: the searches found no
acceleration of one on gravel, snow or ice, and no braking distance or cornering figure on any surface. Against what
there is: the four-wheel-drive car takes 5.01 s to 100 km/h on tarmac, where Volkswagen claims 4.1 s for the Polo
GTI R5 (Rally2, 272 PS, 400 N m, 1230 kg; the surface not said), todo; Rally2 cars weigh at least 1230 kg (five
makers' sheets) and Škoda's have 420 to 432 N m, where the game's car has 1180 kg and 330 N m at its peak. The
rear-wheel-drive car takes 6.22 s to 60 mph on tarmac without aids, where Motor Sport timed Mäkinen's works Escort
RS1800 (about 245 bhp, 19 cwt) with a fifth wheel at "just over 6 1/2 sec." in January 1976, todo: it has less power
at about the same mass, and is the quicker; the suspects are the game's tarmac tyre (1.05) against the tyres of 1975,
and the start. Citroën Racing's base setups of a Rally2
car (PDFs) have springs 2.25 to 2.75 times as stiff on tarmac as on gravel, and the car 54 to 61 mm higher on gravel;
every game car had 1.6 times and 40 mm. Since 2026-12-10 the cars are set to the middle of these (2.5 times and
57.5 mm; `vehicle.ts`, above `RALLY_CAR`), so the checks, on every car, are tuned to: they hold that the cars keep
to them, not that they are right. Each check prints what it measured (`t.diagnostic`), so a figure quoted here can
be read again from `node --test --test-reporter=tap test/validation.test.ts`. No figure was found for a car with front-wheel drive or an electric rally car that
could be compared (the Opel Corsa-e Rally drives its front wheels with 100 kW).

What the retune of 2026-12-10 changed, each part alone (`node tools/drive.ts`, whole races, each car set up for the
world; the driver with keys crashes, so one race of it says little). The engines' braking, a half to two thirds of what it
was: on Earth the autopilot's 32 races 0 to 0.8% quicker (median 0.5%), in rain 0 to 1.1%; the hottest brake, on
col-descent, 395 to 439 °C, short of the 650 °C where the pads fade; the driver with keys at 0.85, resets 21 to 18 on
Earth and 36 to 25 in rain. The springs on gravel and snow 0.65 of what they were, with anti-roll bars that keep each
axle's stiffness in roll, the body 17.5 mm higher and the bump stops 0.2 m below it: the autopilot within 0.2% on
Earth and in rain, and on Mars and the Moon within 0.6% and 1.6%; the driver with keys on the five gravel and snow
stages, at 0.82, 0.85 and 0.88 (60 races), 0.7% slower at the median, with 91 resets against 61 (in 24 races against
20). With the stops only 17.5 mm further down (0.1475 m, where they would stay as far below the body as on tarmac) the
rear-wheel-drive car at the autopilot's speed bottomed in three of mill-race's four dips (its wheels carried up to
1.54 times m (g + v²κ), against 1.25 before), and the driver with keys reset 117 times; with 0.2 m the most is 1.297,
within the 1.3 that `test/road-parts.test.ts` allows, by 0.003. The other cars in those dips, with 0.2 m: the
front-wheel-drive car stays off its stops (1.29 at most, against 1.24 before); the four-wheel-drive car bottoms in
the first dip, at 1167 m, for 7 ticks (0.03 s; 1.60 times, against 1.17 before, when it stayed off them); the electric
car bottoms there for 26 ticks, against 49 before. With 0.22 m the four-wheel-drive car stays off its stops there but
still carries 1.48 times, and the electric car bottoms for 12 ticks; 0.2 m was kept. With the anti-roll bars 0.65 as
well as the springs (as `withTune` softens both), so that the car is softer in roll too, the autopilot went off twice
on mill-race in the four-wheel-drive car, and the driver with keys reset 81 times in the 60 races (against 91): the
bars were kept as the springs' stiffness in roll. Nothing measured gives a rally car's stiffness in roll or its
travel: those are chosen. In the reference, the autopilot's three times move by −1.4, −2.0 and −2.1 s with
the engines' braking, and by 0, −0.016 and 0 s with the springs.

**The coefficients.** Rolled down a slope in neutral at a walking pace, the four-wheel-drive car's resistance to
rolling is 0.0132 on tarmac and 0.0221 on gravel: within Wong's table 1.1 (Theory of Ground Vehicles, 4th ed., from
Bosch; read in Wiley's excerpt of the chapter), 0.0114 to 0.0173 on sealed roads (with DeRaad's spread, quoted there)
and 0.02 (rolled gravel) to 0.05 (an unpaved road). Its engine held back with 42, 52 and 61 N m at 2000, 3000 and
4000 rpm (measured in 3rd gear against neutral, at the crankshaft): 1.9 times what the EPA measured from a warm
Mazda 2.0 L with its throttle shut and its fuel cut (22.7, 27.5 and 32.2 N m; the test data package of 2018, read
from its spreadsheet). The game's engines have no displacement; this takes 2.0 L. Since 2026-12-10 every engine
holds back with a line through the EPA's points (`ENGINE_BRAKE`, `vehicle.ts`), and measures 22.8, 27.4 and 32.0 N m:
the check is tuned to, and holds only that the line reaches the wheels as drawn. Above 4000 rpm nothing measured
holds it; a friction correlation rises faster than the line (71 N m at 7000 rpm against 51, see `ENGINE_BRAKE`). The bands of the rolling
resistance catch 20% less of it and not 20% more (Wong's range is wide); the engine braking's ±25% and the bands of
the game's cars were not checked for what they catch.

**The game's tyres on loose ground.** Every measurement found is of road tyres; none of a rally car's tyres on gravel
or snow. Against road tyres the game's grip much more: braking from 50 km/h on a snow road the four-wheel-drive car
averages 0.70 g, where winter tyres in AutoBild's tests of 2019 and 2025 and AUTO ZEITUNG's of 2025 average 0.31 to
0.43 g (worked out from the distances); on gravel on locked wheels 0.91 g, where Wong's table 1.2 (from Taborek, 1957)
gives 0.6 at the peak and 0.55 sliding; up a hill on snow from a standstill the cars with two driven wheels start on
26 and 25% (rear and front; the same after the retune of 2026-12-10, below), where Lu, Junge and Esch (1995, as Scheibe, WSDOT WA-RD 551.1, 2002, reproduces it) worked out 15 to 18% for road
cars on winter tyres. The user decided on 2026-12-10 that the game's tyres are rally tyres: they are not held to these
figures, and the checks hold them only to grip at least as well as the best road tyre measured on the same ground
(0.43 g on snow, 0.55 sliding on gravel, 18% up a hill on snow), which they do.

**Found by the way.** At a standstill the traction control measures the wheels' slip against 3 m/s and the tyre
against 2.5 m/s, so the control lets the wheels slip past where the tyre grips best: up a hill on tarmac, the
front-wheel-drive car starts on 33% with the aids and on 41% without them.

Not found: a measured performance of a Rally2, Rally4 or electric rally car; a lateral acceleration logged on a stage
(Croft-White's thesis, Cranfield 2006, is the likeliest source and was refused); a torque curve of the European engine of 2024 (a chassis dynamometer's sweep of a European car of 2020
reads far less below 3000 rpm than Toyota's chart, 161 against 251 N m at 2000 rpm); the GR Yaris's frontal area,
the height of its centre of mass and a skidpad figure; a rally car's drag area; any measurement of a rally tyre's
grip; the accident reconstructionists' tables of friction on gravel and snow (Fricke); the full SAE 1999-01-1287 and
NHTSA's gravel paper of 1998 (refused).
