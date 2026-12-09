# The reference, determinism and accuracy

What holds the simulation: a record that is exact to the last bit, what was found about other engines, and the tests
against answers that physics gives without the simulation.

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
turned just short of the wrong way, a car stuck beside the road, both splits and the finish, with 15 s of penalties in
them. A race has its events (count, go, note, split, reset, hit, shift, finish, done, and the two warnings), its
standings, and a digest of the car and the race's numbers after every tick. The recording stops if a run or a race
does not do what it is there for (the post is not hit, the resets are not the three kinds, and so on).
`test/reference.test.ts` holds the simulation and the mesh builders (`src/render/mesh.ts`, `stage-mesh.ts`) to all of
it but the races; `test/race.test.ts` holds `src/game/race.ts` to the races. History: until commit `9186033` the file
was baked from Loose Gravel's own sources and race rules, run as they are, and this code reproduced it to the last
bit; the first recording from this code was the same file to the byte, but for its description. Do not edit the file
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
