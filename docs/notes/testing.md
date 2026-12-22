# The tools for testing the handling

Steps 9 to 16 of `docs/PLAN.md`, added on 2026-12-10 at the user's request: ways to look at the driving, for
testing. None changes the arithmetic of the step: a field that `physics.ts` writes for them is written beside what the
step computes, and the reference holds (`npm run record -- --check`). An option that changes how the car drives keeps no
best time and no ghost, as `?at` does.

## The testing mode

`?debug` in the address, or T at any time (not on a screen), shows a panel on the right under the clock
(`#probe`): `src/ui/telemetry.ts` says what it shows as data (`Telemetry`), with no DOM, so the tests run it, and
`src/ui/telemetry-view.ts` draws it, building an element only when the shape of what it shows changes. It is a tool,
not the game's look: small type on a plate of ink. The page gives what it showed last in `window.hairpin.probe()`
(null while it is off or a screen is open). It changes nothing of the driving, so a best time is kept with it on.
`tools/smoke.mjs` loads `?auto=0.9&at=600&debug&aids=0`: the panel has the six bars of the steering and the car's lines
with the pace and the grip, T puts it away and brings it back, the record's table has its header, and the brief says
that the run keeps no best time.

## The frame meter

As the user asked on 2026-12-14 ("add an FPS meter for debugging"): a line in small type at the top left, over the
menu too (`#fps`), in the testing mode (T, `?debug`) or alone with `?fps`. `src/ui/frames.ts` takes the figures, with
no DOM, over windows of half a second (`FRAME_WINDOW`), and the page writes them when a window is whole: the frames a
second, a frame's length on average and at its longest, the page's own work in a frame (the time in the frame loop:
the step, the sound's numbers and the drawing as the processor hands it to the graphics card, which may go on drawing
after), and the frames drawn a second (none is drawn when nothing moves, so behind a still screen that is 0 while the
frames go on). A frame that comes a second or more after the last (a tab in the background) starts the window again.
The screen's refresh caps the frames a second. The work counts the processor only: few frames a second with little
work in each means the drawing on the graphics card holds the page back, and frames at the refresh with work near
their length mean the processor does. `?fps` stays in the address when START writes the choice into it. It reads
the frame's time that the browser gives, not the frame loop's step, which stops at 0.1 s. The page gives the last
window's figures in `window.hairpin.frames()`, with whether the meter is shown.

`test/frames.test.ts`: the figures against frames whose times are written out (60 a second; a frame of 50 ms among
16 ms ones; half of them drawn; the next window of its own frames only; a pause). Seen in headless Chrome at
1280×720 and 390×844: driving, in the testing mode beside the panel, and over the menu's home, where the menu's
camera goes round the car and every frame is drawn. Headless Chrome draws in software: 2 to 5 frames a second with
4 to 5 ms of work in frames of 200 to 500 ms: the drawing is what holds it back there. Not seen on a graphics card.

## The benchmark

As the user asked on 2026-12-16 ("a fixed benchmark run, that also shows game parameters needed to understand the
result when done"), after an RTX 3060 showed 88 FPS on the frame meter in NORTH CUT. That figure was not clean: the
meter's "drawn 68" says that the game had paused for part of that half second, as it does when its window loses focus,
here to the screenshot tool. `?bench` in the address runs one fixed run and measures it frame by frame
(`src/game/bench.ts`, as numbers with no DOM; `src/main.ts` drives it):

- The run: NORTH CUT on Earth, clear, by day, in the four-wheel-drive car as built, from 1.5 km along, driven by the
  autopilot at 0.9 of the pace for 75 s of the race's clock after GO. It is seen from the chase camera looking ahead, with the
  driver's settings as they come (field of view 60°, shake 100%, eye adaptation over time, the aids at Standard), no ghost, no sound and no
  reduced motion. The address is replaced by the run's own keys (`benchParams`), so nothing else in it changes the run
  (a car, the weather, `?debug`, `?slow`), and no best time, last drive or address is written. In Node the autopilot
  drives it through the end of the forest (about 20 s), the fields (about 35 s) and the village. Each frame is
  counted in its zone (`zoneOf`).
- It ends on the race's clock, so every machine draws the same road. Below 12 frames a second the step's five ticks
  a frame (`stepper.ts`) make the race slower than the page's clock: the result gives both.
- Before the countdown the picture is held still for a second and at least 30 frames (at most three seconds), and the
  screen's refresh is the mean of those frames within a quarter of their median: nothing is drawn in them, and a
  late one does not count. A median alone would be off where the browser rounds its timestamps to the millisecond
  (Firefox, by default as far as is known here, not checked): at 144 Hz the frames come 7, 7, 7 and 6 ms apart, and
  their median says 143 Hz, at 240 Hz 250. The countdown is not measured: a stage's first pictures compile its shaders.
- While it runs, the frame meter shows and the HUD says how far it is. The game takes no key but Esc, and leaves the
  rest to the browser (F5, F11). Esc, the window losing focus or the page hidden, or the window changing size stop
  it, and the result then says why, with no figures.
- The result opens over the car, in the menu's frame (the screen `bench`). Measured: frames a second, a frame on
  average, at the median, at 1% (the 99th percentile by nearest rank, and its frames a second as the "1% low") and
  at its longest; the frames over 1.5 times the median (hitches: at the refresh a frame that missed one is twice it); the page's own work in a frame, as the frame meter
  counts it; the share of frames drawn, and the draw calls and triangles of a drawn frame (`renderer.info` over all
  of a picture's passes: `view.drawn`). It also gives a guess of what held the frames back: the refresh (frames
  a second 95% of it or more), the processor (the page's work 80% or more of the median frame), or else the drawing. By
  zone: the seconds, frames a second and 1% low of each. Machine: the graphics card as the browser names it
  (Chrome through `WEBGL_debug_renderer_info`; a renderer in software is said to be one), the browser and system
  from the user agent, the processor's threads and the memory as the browser rounds it, the screen, its scale and
  the refresh measured. Picture: the drawing buffer in pixels, the window and the pixel ratio (the device's,
  capped at 2), the antialiasing's samples, the settings. Run: the run in words and the commit it was built from
  (`__COMMIT__`, which `vite.config.ts` defines). Copy the result puts it all on the clipboard as text;
  `window.hairpin.bench()` gives it as data and as text. Run again loads the page again; Menu goes to the bare
  address.
- `?bench=5` measures 5 s, for testing; its result says that it is not to be compared.

`test/bench.test.ts`: the figures against frames written out (nearest rank, 60 FPS, two and three long frames in 200,
hitches, the refresh from frames with a few late ones and from timestamps in whole milliseconds at 144, 165 and 240
Hz, the limit's bounds, a log of two zones), the run that the address makes and the
zones of its stretch, the browser from user agents, and the result in words. A rank by floor, a hitch at 1.5 times the
median exactly and the refresh from the median alone were each put in on purpose, and the tests failed. `tools/smoke.mjs` loads `?bench&car=classic&debug`:
the fixed car and stage, the meter shown and the testing panel not, Esc stops it, and the refresh was measured.

Seen in headless Chrome (SwiftShader) on 2026-12-16 with `tools/shot.mjs --query bench=2`: the run, the HUD's line,
the result screen at 1280×800 (its card scrolls with the wheel, as a rally's result does), and the stops by Esc and
by `--blur`. Headless Chrome draws about one frame a second there, so a run of 2 s takes about two minutes and its
figures say only that it runs; the still frames there come at 60 Hz, and the refresh measured is 60.0 Hz.

Measured by the user on 2026-12-16, build d2f7c45, the whole run of 75 s:

| Machine | Picture | FPS | 1% low | Worst | Work | Draw calls, triangles | Held back by |
| --- | --- | --- | --- | --- | --- | --- | --- |
| RTX 4090, Chrome 158 on Linux, 24 threads, 144 Hz measured | 3010 × 2322 px (7.0 Mpx), the window 1505 × 1161 at a pixel ratio of 2, 4× multisampling | 143.6 | 141 | 14.0 ms | 3.0 ms (worst 8.2) | 642, 0.47 M | the refresh |

The 4090 held the refresh in every zone (forest 144, fields 143, village 144 FPS, each 1% low 141), with 33 hitches in
10770 frames; its worst frame is one refresh missed. At the refresh the run says only that the machine keeps up, not by
how much. Chrome can be started without the refresh's cap (`--disable-gpu-vsync --disable-frame-rate-limit`, as far as
is known here; not tried) to see more. The RTX 3060 of the same day, which showed 88 FPS on the frame meter in NORTH CUT
(at the head of this section, a figure that was not clean), has not run it yet. Not seen: Firefox's or Safari's names for the card.

## The steering chain (step 9)

Six bars that grow from their middle, each on the scale of the lock at the car's speed (`steerLock`), so that with no
aid the steering and the wheels are the same bar:

- Stick: the gamepad's stick across as it is held, before the dead zone and the curve (`stick` of `pad.poll`). With
  the keys, or with the autopilot, what the driver asks for.
- Asked: what the driver asks for after the dead zone and the curve (`DEAD_ZONE` 0.1, `CURVE` 1.6 in
  `src/input/pad.ts`): the input's `steer`.
- Steer: the steering after its smoothing (`car.steer`), which goes 14 a second toward the stick (slower with keys).
- Aid: what the steering aid added to the front wheels' angle (`car.aid`, in degrees): `AID_PAD` 0.4 or `AID_KEYS`
  0.85 times the front's slip angle and a look ahead by the yaw rate. The step writes it to the car; before, it was a
  local of the step. 0 without the aids and below 4 m/s (times the speed scale).
- Wheels: the front wheels' angle (`car.steerAngle`): the steering times the lock, plus the aid, plus the pull of a
  bent arm, within the car's whole lock.
- Drawn: the drawn steering wheel in the cabin, on the scale of a half turn. Since 2026-12-14 (step 8 of the plan) it
  is drawn from the steering (`car.steer`), 149° either way with the steering full over (`STEERING_TURN` in
  `src/render/car-view.ts`). Before, it turned 9 times the wheels' angle, to 149° at most, so it moved with the aid
  while the stick was held still, and fast near the centre.

In a replay the record has the steering and the wheels' angle and not the rest, so Steer, Wheels and Drawn are shown,
the wheels on the scale of the car's whole lock.

`test/telemetry.test.ts`: on the first stage with the autopilot, at every tick the steering is the smoothing written
out again, and the wheels' angle is the steering times the lock plus the aid, exactly; without the aids the aid is 0.
With the aid's field written 1% too large, the test failed.

Seen in headless Chrome (`out/probe/`): the panel at 1280×720 on NORTH CUT with the autopilot, under the clock and
clear of the brief. Not seen: a real gamepad.

## Options that switch things off (step 10)

Keys of the address (the header of `src/main.ts`), for the page's whole visit, a run chosen in the menu included:

- `?aids=0`: the car with no aids: no steering aid, no brake aid (a locking wheel keeps its whole brake), no traction
  control. Until then only the reference had a race without them (`keys-no-aids`).
- `?aid=0.2`: the steering aid's share with a gamepad, 0 to 1, in place of `AID_PAD` 0.4 (`Options.aid`). It is read
  in the same place of the same expression as `AID_PAD`, so with no `?aid`, or with `?aid=0.4`, the run is the same to
  the last bit. The keys' share (`AID_KEYS` 0.85) stays.
- `?curve=1`: the stick's curve past its dead zone, 1 (none: a straight line) to 3, in place of `CURVE` 1.6
  (`createPad(curve)`).
- `?wind=0`: a car that no wind pushes (`Options.wind`; `driving.md`, The wind on the car), since 2026-12-22. The picture and the
  sound keep their wind.

A run with any of them keeps no best time and no ghost, as one from `?at` does (`untimed` in `src/main.ts`), and the
brief says which are on ("for testing: no aids, aid 0.2; no best time is kept"). `tools/drive.ts` takes `--aids 0`
and `--aid 0.2` alike; its autopilot steers as a gamepad does (`analog`), so `--aid` is its share.

`test/telemetry.test.ts`: a run with `aid` at 0.4 is the run with none, every byte of the car for 2400 ticks; from the
same inputs, at the first step in which the aid works, the aid at 0.08 is a fifth of the one as built, and at 0 is
none. `test/gamepad.test.ts`: with the curve 1 the steering past the dead zone is a straight line, with 2 its square.
With the share taken 1% too large and the curve left as built, the two tests failed. Seen in headless Chrome: the brief
of `?aids=0&aid=0.2&curve=1`. On NORTH CUT the autopilot's time was the same to the tenth with `--aid 0.4` as without,
and 296.4 s with `--aids 0` against 297.1 s with the aids: one run each.

## The hits (step 11)

A hit (`CarEvent` in `physics.ts`) held only how loud it is heard (`v`). Now each hit that the step makes also holds
what it did (`hurt`, a `Hurt`): where along the stage it was (the car's place at the start of the step), how fast
(into the obstacle, or down into the ground, which is `v` / 0.6), and what each part took: the bodywork, a flat tyre
and a damper at each wheel, the steering's pull, each rear arm's toe, the radiator, the gearbox and the gears that
went. The step keeps the parts as they were before the hit (`partsNow`) and takes them from the parts after it
(`hurtSince`); the event is pushed where it was before, so that the order of the events, and the reference, are as
they were. Nothing in the step reads it.

The record of a run keeps the race's events, so the hits are there for the testing mode without a list of their own:
`hitsOf` reads them up to a tick, and `hitText` tells one in words: "Hit 15.9 m/s at 601 m, 00:00.8: body +47% · flat
RR · damper RR +100% · arm RR +4.0°", the place from the start line and the race's clock. A landing that bottoms out
is "Landing". The panel lists the last four that broke something while the car is driven, and the last fourteen
after the finish, with how many broke nothing; in a replay, those up to the moment. Each hit is a line of its own,
none merged, also when two come a tick apart. `window.hairpin.hits()` gives them all. `tools/drive.ts --hits` lists
them after each race.

`test/telemetry.test.ts`: into the trees on half lock at full throttle, then dropped 4 m onto the road: what the hits
broke adds up to what the car has broken, part by part (the gears that went, bit by bit); the speed is `v` (a tree) or
`v` / 0.6 (the ground); the list is each hit that broke something, the latest last; and two hits in words. With a
damper's share taken as it was after the hit and not by how much it grew, the test failed.

Seen in headless Chrome (`out/probe/hits.png`): the car pushed sideways at 20 m/s into the trees 600 m along NORTH CUT,
with the autopilot: two hits a tenth of a second apart (15.9 and 9.4 m/s) took the body to 71% and flattened two
tyres, which may be how the playtest's car came to a body at 100% and two flat tyres (step 6); a third hit, which
broke nothing, was counted. `tools/drive.ts --cars electric --stages
col-descent --weather rain --drivers keys --keys 1.15 --hits`: the first hit, 144 m along, at 15.9 m/s, took the body
by 47% and the radiator by 80%; after the body reaches 100% a hit no longer shows "body". That run also showed a top
speed of 782.5 m/s and a tyre at 12,611 °C, the same on the commit before these tools (36d3a67): the simulation blows
up somewhere in that run. Found with the trace of step 16 and fixed on 2026-12-10: a wheel of the car, on its side in
the air over the mountainside, was taken to meet the ground 25 m into it (`docs/notes/driving.md`, "A wheel that met
the ground far off").

## The wheels and the car (step 12)

Under the steering, a cell for each wheel, laid out as the car's (FL FR over RL RR): its friction circle and its
numbers. The circle's ring is the slip at the tyre's peak, where it grips most: the dot is the slip along (up: the
tyre's surface faster than the ground, as under power; down: slower, as under the brake) and across (to the right: the
patch slides to the wheel's right, as in a turn to the left), each over the slip at the peak (`slipX` and `slipY` of
the step, which are over `kp` and `tanAp` already; `slip` is their length). The box reaches 1.6 times the peak, and a
slip past it is drawn at its edge; past the ring the dot is hot, and a wheel off the ground is faint. Beside it: the
load (kN), the slip's length, the travel (how far the spring is pressed in, mm) and the tyre's temperature, where the
car's tyres have heat (not on the reference's car). Under the wheels: the speed along the car, the yaw rate (to the
side the car turns), the revs and the gear.

In a replay the record has every wheel's travel, load and slips, so the circles are there to be scrubbed back and
forth to the moment a spin starts; not the tyres' heat. The record now keeps the yaw rate too (`vdot(w, up)`, one float
more a tick: a row of 55): the replay gives it as `replay.yaw`, beside the car it shows, since nothing that draws or
sounds a car reads it.

`test/telemetry.test.ts`: on the flat pad at 15 m/s on full lock to the left, the yaw rate is how fast the heading
turns, to 5%, and is told as "left" (and the other way as "right"); every tyre slips to the right; each wheel's dot is
its slips, whose length is its slip; a car without tyre heat shows none. `test/replay.test.ts`: the recorded yaw rate
is the turn about the car's up between the record's quaternions on either side of the tick, to 2% at each of 100
ticks and to 1% on the whole. Against the heading's turn about the world's up it was off by 18% where the car rolled on
a slope, which is why the test reads the quaternions. With the yaw rate recorded 5% too large, the test failed.

Seen in headless Chrome (`out/probe/wheels.png`, `out/probe/replay.png`): the electric car at 70 km/h into a 3 right
on NORTH CUT, every tyre slipping to the left at about 0.3 of the peak and the cold tyres at 19 °C; and the replay of
the last 50 m before the finish, with the wheels' angle, the circles and the yaw rate from the record. The circles
were first too small to read, and the wheels' lines wrapped: the box reaches 1.6 times the peak now, not 2.2, and the
words are shorter.

## The forces in the step (step 13)

The step writes to the car what were locals of it, beside the arithmetic (the reference holds):

- each wheel's `fLong` and `fSide`, the force of the tyre's grip along the wheel and across it, as the tyre's law
  gives it, before the heap, the rolling resistance and soft ground take from it; and `fMax`, the most the tyre could
  give there (its grip times its load, by its temperature, a flat tyre, the road's patches and the front's share). All
  three are 0 off the ground. The law never gives more than `fMax`: the force is `fMax` times 2ρ / (1 + ρ²) below the
  peak, and less than `fMax` past it.
- the car's `airDown` (the body's downforce, ½ ρ clA v²), `wingDown` (the wing's, where it has one) and `airDrag` (the
  drag of the body, battered or not, and of the wing); since 2026-12-22 `airSide`, the push from the side, and the panel's
  "Wind" and "Side" (`driving.md`, The wind on the car).

Each is the last substep's. In the panel each wheel adds the grip ("grip 5.1 kN") and how much of it the force uses
("used 78%"); the car adds its weight under the world's gravity, its grip (the most its tyres on the ground could give,
over the load on them: "×0.77"), the downforce and the wing's with the share of the weight each adds, and the drag.
Below 1 kN a force is in newtons. The record keeps none of them: a replay shows the wheels without them.

`test/telemetry.test.ts`: the keys' driver on the second stage at the pace: no tyre used more than its `fMax`, and some
used all of it; a tyre that touches with no load grips with nothing. On the flat pad, one substep at 30 m/s, with and
without the wing at 0.6: the downforce is ½ ρ clA v², the wing's ½ ρ A cl v², the drag ½ ρ (cdA + the wing's drag
area) v², each to 1e-9. With `fMax` written 5% short and the downforce 1% large, the test failed.

Seen in headless Chrome (`out/probe/forces-earth.png`, `forces-mars.png`), the autopilot 900 m into NORTH CUT with the
wing at 0.6: on Earth, the rally car at 75 km/h weighed 11.6 kN, its grip ×0.77 of the load on gravel, the body's and
the wing's downforce 1% of the weight each. On Mars the electric car (the only one that runs there) at 33 km/h weighed
5.0 kN and gripped ×0.74, its tyres at −22 °C; the air there gave next to nothing. Two cars on two surfaces at one
moment each: not a measurement of what Mars does to the grip, which wants the same car on both worlds over a stage.

## Against the pace (step 14)

The pace (`race.pace`, `src/sim/pace.ts`) is the reference speeds that the autopilot and the rivals go by: a rival's
time is the pace's time times `PAR` 1.12 and their own factors (`src/game/rivals.ts`). While the car is driven, the
panel's car lines have the pace's speed where the car is, against the car's ("Pace 71 km/h · −16").

Over the finish line, and in a replay, a chart (`paceChart`): along the whole stage, the pace's speed (quiet) and the
car's (lime) the first time it came to each place, a point every 10 m (fewer on a stage longer than 2.4 km); and under
them, in hot, the time lost to the pace by each place: the race's clock there, penalties and all, less the pace's
time from where the car was at GO (the start line, or the place of `?at`). Its head sums it ("pace 00:49.1 · 00:53.6
· +4.5 s"); in a replay an upright line is where the replay is. The finish line is a point of its own, so the last
point's time lost is the result less the pace's time to the last bit. Over the line the panel shows only the chart and
the hits: the car runs off and parks. The page gives the race to the tools now (`window.hairpin.race()`), and the
record keeps the car's place along the road and its speed, which the chart reads (`alongAt`, `speedAt`).

`test/telemetry.test.ts`: the autopilot at 0.9 round CRATER RING: a point every 10 m; at the line the time lost is the
result less the pace's time; the clock at each point, from the time lost and the pace's own time to there
(`paceTime`), goes on from the start line, a second after GO, to the result; the median of the car's speed over the
pace's is between 0.8 and 0.95. With the pace's time to each place 1% long, the test failed.

Seen in headless Chrome (`out/probe/pace.png`, `pace-replay.png`): CRATER RING from 1700 m with the autopilot, 4.5 s
lost to the pace over the last 900 m; and from 2000 m, its replay with the line where it was. The chart first counted
the pace's time from the start line, which put a run from `?at` 67 s ahead: it counts from where the car was at GO.

## Slow motion and a tick at a time (step 15)

`?slow=0.25` (0.05 to 1) hands the stepper that share of each frame's time (`stepper.advance(frameSeconds * slow)`),
and the picture's and the sound's time with it, so that the dust, the rain and the wiper go as slowly as the car. The
ticks stay 1/60 s (`STEP`): the simulation is the same, only seen slower. Nothing draws between two ticks, so at 0.25
on a 60 Hz screen the car moves on every fourth frame, at 15 Hz. The camera's look and the menu go by the page's time.

Paused, with the testing mode on or the game slowed, the full stop (`.`, `Period`) goes on by one tick, and the
paused line names it ("Paused · P: go on · .: one tick · …"); in any other run it does nothing. A gamepad has no button
for it. A slowed run, and a run that went on by a tick at a time (`stepped` in `src/main.ts`, until the run starts
again; in a rally, the whole rally), keep no best time and no ghost: the driver had more time to answer than the clock
says.

Seen in headless Chrome, which draws there at about 3 frames a second, so that every frame is held to 0.1 s: in the
countdown the race's clock went on by 0.025 s a frame with `?slow=0.25` against 0.083 s without (where five ticks a
frame is the most, `MAX_TICKS`), a quarter of the frame's 0.1 s; and paused, six presses of the full stop took the
countdown on by six ticks, exactly. The brief said "for testing: slow 0.25×; no best time is kept". `test/hud.test.ts`
holds the paused line with the full stop. Not seen: slow motion at a real frame rate.

## A run as a table (step 16)

`src/game/trace.ts` writes a run as CSV: a row a tick, a column a number, the car's states and never the driver's
inputs (AGENTS.md: Determinism). Two kinds, with the same names for the columns they share, in the same order, so
that two files can be drawn together (one from Node, one from the page, before and after a change):

- `tools/drive.ts --trace out/run.csv`: one race as it is driven (one car, one course, one driver; more is refused),
  with every number the testing mode shows: the tick and the race's clock (below zero before GO) and phase; the
  place, `s`, the speed and the speed along the car, the yaw rate, the wheels' angle, the pedals, the handbrake, the
  gear, the revs, the damage and the wheels on the ground; for each wheel (`fl_`, `fr_`, `rl_`, `rr_`) whether it
  touches, its travel, load and slips; and then what only a car that drives has: the steering before the aid and the
  aid, the air's forces, and for each wheel its spin, its tyre's forces and grip, and its tyre's and brake's heat.
  CRATER RING by the autopilot: 8,517 rows, 4.8 MB.
- In the page, with the testing mode on, L saves the record of the run, or of the replay that is shown, as a file
  (`hairpin-<course>-<car>-<world>-<time>.csv`), and `window.hairpin.record()` gives the same text: the columns that
  the record has, which are the first ones of a trace. The record keeps 32-bit floats, so its numbers are good to
  about seven digits (a place to a millimetre); the speed along the car is the tick's axes, the trace's the last
  substep's.

Numbers are written whole, or to seven digits. Drawing two traces together is left to whatever reads CSV.

`test/trace.test.ts`: 2400 ticks of the electric car round BASALT YARD, traced and recorded: a row a tick in both; the
record's columns are a trace's first; in every seventh row each shared column agrees to what a float holds; the aid is
not always 0, and the front left tyre's force is within its grip. With the record's yaw rate written the other way
round, the test failed. Seen in headless Chrome: L 600 m into NORTH CUT said "The record saved · 213 ticks", and the
panel's foot names T and L; with downloads let through, the file landed (`hairpin-north-cut-rally-car-earth-<UTC
time>.csv`, 176 rows). T, L and the full stop are named nowhere else: not in the brief's keys. Without the testing mode
and with no `?slow`, six presses of the full stop while paused moved the race by no tick, and the paused line does not
name it.

## The test tracks

Since 2026-12-11, at the user's request (`docs/PLAN.md`, F). `src/game/proving.ts` is the tracks as data; `StageDef.test`
in `src/sim/stage.ts` is what the builder does for them; the Stage screen lists them at its foot, on the ground that
its row Test ground steps through (`?test=strip|jumps|open`, `?ground=tarmac|gravel|snow`).

- Three tracks, each one straight road, level, with no ditch, bank or hills, and nothing to hit but the gates' posts
  (no tree, rock or boulder, on any world): STRAIGHT, 1.2 km; JUMPS, 1.5 km with six jumps 210 m apart, 0.5 to 2.2 m
  high and 12 m to each side, which throw a car at 24, 19, 16, 14, 13 and 11 m/s on Earth (`liftSpeed`); OPEN GROUND,
  a road of 0.8 km with ground of its own surface, level, 80 m to each side, and a rim of land beyond.
- Each on tarmac, gravel or snow, as the world has them (`landStage`: on the Moon "gravel" is regolith). Each track
  on each surface has an id of its own (`test-strip-gravel`), so the straight and the jumps keep a best time. They are
  not in `COURSES`: a choice names one in place of its stage, as it names a stage of the driver's own.
- The open ground has no finish, no split, no call and no wrong way (`roam` in `race.ts`): the clock runs until the
  driver leaves. A car is put back on the road 77 m from it, or 77 m past an end of it, or when it has rolled over.
  Its ground is the road's zone everywhere (`Road.open`, `groundAt`), drawn as the road (`stage-mesh.ts`).
- Measured in Node, flat out with no steering, the four-wheel-drive car on Earth: the straight in 27.6 s on tarmac
  (217 km/h at most, its gearing's limit), 43.4 s on gravel, 52.9 s on snow; over the jumps up to 2.3 s in the air
  and 0.07 of damage by the line.
- Seen in headless Chrome: the open ground on gravel from the chase camera (a plain of the road's surface, the rim
  beyond, no verge), the jumps' start on tarmac, and the Stage screen with the three tracks. Not driven by hand.
- Limits: the open ground is a strip, not a field without a road; there are no cones or marks on it; a car that the
  autopilot drives goes straight down the road.

## The figures of a run

`src/game/measure.ts`: a meter that is handed the car each tick and gives what was measured as typed events, which
the page says on a test track ("0–100 km/h in 5.0 s") and keeps for `window.hairpin.measures()`. From rest to 100 and
to 200 km/h, the time; from rest over 400 m, the time and the speed; from 100 km/h to rest with the brake held, the
distance and the time; a jump of a quarter of a second or more, how far along the ground and how long.

- A speed is crossed between two ticks and read off the line between them; the clock of a run from rest starts
  v / a before the car was first seen to move; a stop ends under 1.5 m/s, with what is left of it added at the rate
  so far (an automatic gearbox takes the brake for reverse near rest).
- Held to closed forms (`test/measure.test.ts`): 5 m/s² gives 100 km/h in v / a and 400 m in √(2d / a), 9 m/s² stops
  from 100 km/h in v² / 2a. And to the validation: the four-wheel-drive car on the tarmac straight, 5.00 s to
  100 km/h (5.013 s in `test/validation.test.ts`), and a stop from 100 km/h of 30 to 46 m. In headless Chrome the
  page said 4.996 s and 400 m in 13.2 s at 170 km/h.
- Only on a test track: on a stage the messages would come over the splits.

## The lab

`src/game/lab.ts`, the home's Lab (the hub's row until 2026-12-11): parts of the physics on a switch, to find out what each does. Part of the
choice (`?lab=damage.heat`), since it rebuilds the car; a run with any of it off keeps no best time and no ghost,
and the status line says "for testing: no damage, …".

- Damage off: the car is whole again after every step (`Options.whole`); it still hits and lands as hard.
- Heat off: the brakes and the motors never fade (their `hot` and `limit` are infinite), and the tyres' and the
  battery pack's heat is not followed (`withLab` in `vehicle.ts`).
- Aerodynamics off ("Air on the body" until 2026-12-14): no drag, no downforce, no wing; the engine still breathes the world's air, and the brakes
  still cool in it.
- Simulate boost pressure off ("Turbo lag" until 2026-12-14): the turbo's share of the torque is there at once (`turbo: 0`).
- None of them touches the step's arithmetic with everything on: three are another vehicle, and the fourth acts
  after the step. Measured on the tarmac straight: with no air the four-wheel-drive car is at the line more than
  0.3 s sooner, at the same top speed (its gearing's); with no lag, half a second after a lift gives over 0.15 m/s
  more; with damage off the jumps leave the car at 0 where they cost 0.07 (`test/lab.test.ts`).
- With them, T (or `?debug`) shows the testing mode, and the setup and the build are on the Setup screen.
- The two names are the user's of 2026-12-14 (`docs/PLAN.md`, AN); the status line says "no aerodynamics" and
  "boost at once".
- Not done: switches for the tyres' lag, the soils, the weather's grip or the suspension; a chart of two runs.


## The lab as a game mode (2026-12-15, AM of `docs/PLAN.md`)

The home's tile Lab: practice on a test track (`inLab` in `choice.ts`: `?practice=1&test=strip`, so no key of the
address is new), where the car, the world, the setup and the switches above change at speed, and what each does is
measured side by side.

- **What is driven.** Its screen is practice's: Start, the world, the stage (the three test tracks alone; practice's
  stage row has no test track since, and a time trial's has the stages and the test tracks, as before), the car, the setup, the assists, the weather and the hour where there are two,
  and Physics, the switches above (until AM a row of practice's; practice's tile now clears them, as a time trial's
  does). The address's `?lab=` is still the switches, in any mode, for testing.
- **The pause.** Car and World step in place with ← → (a change is Start, ← →, Start with a gamepad, whose buttons are
  all taken while driving), then Setup and Physics, which open their screens and are kept, as practice's setup is
  (`leave` in `menu.ts`). Resume takes the change at speed; Restart, or a run that had not begun or is over, from the
  start.
- **At speed.** The page builds the run for the new choice and carries the race into it (`retune` in `main.ts`;
  `carryRace` in `race.ts`, `carryCar` in `physics.ts`): the place and attitude, the velocities, the wheels turning at
  the same speed over the ground, each spring as far from where it rests, the tyres' slip and lag, the phase, the
  clock and the calls. The centre of mass rides at the new car's height. An engine keeps its gear and revs where the
  gearbox and the wheels are the same, else it is in the gear its automatic gearbox's rule gives at that speed
  (the lowest whose revs are under its shift up), at the revs the wheels give it. The same car keeps its damage, its
  broken parts, its treads and its charge; its heat too on the same world, and on another the heat starts as that
  world's. Another car comes new. A world changes the land and the light, not the road: each test track's road and
  its gates are the same on every world (`test/carry.test.ts`). The camera, the look and the sound go on; the
  meter and the record start again, so a figure measured across a change is not kept, and a replay shows the run
  since the last change: seen in headless Chrome at 640×360, the rear-wheel-drive car from 900 m on the straight, the
  next car on the pause, the finish, V: a replay of 419 ticks, the front-wheel-drive car at 140 km/h in fourth before
  the finish with the clock going on from 00:11, and no error. Practice's setup changed from the pause is taken the same way since (until AM the run
  started again where the car was, from rest, with a countdown).
- **A car that does not run there**: the choice puts the car that does in its place (`resolve`), and the message says
  so: "Rear-wheel drive does not run here. Its engine needs more oxygen than the air here has. The electric drives
  on." The Car row steps only through the cars that run on the world.
- **The figures** (`src/game/figures.ts`): for each way the car was, in words (the car, the world, what of the setup
  is not stock, what of the physics is off: "Rear-wheel drive · Earth · gearing longer, aero kit high"), the best of
  0 to 100 km/h, the 400 m, the stop from 100 km/h and the longest jump measured while it was so; the last five, the
  way driven now first and marked. The pause's card shows them as a table. They are the page's: a reload forgets
  them.
- **Tests.** `test/carry.test.ts`: a race carried into one of its own car and world is the same race, every field of
  the car, and 10 s later still, mid-shift and mid-corner on NORTH CUT with the keys driver, in the rear-wheel-drive
  and the electric car (a wheel's tyre lag left out, it failed); the test tracks' roads the same on every world; and
  every car carried at speed on the gravel straight into each other car on its world and into each other world it
  runs on, 90 or so carries: no hit, no jump in speed over a tick, no more than 1 m/s up or down, and an engine in the
  gear its rule gives, worked out in the test from the gears, under its redline (with the rule's shift up taken 30%
  higher, it failed); and the four-wheel-drive, rear-wheel-drive and electric cars carried mid-corner on NORTH CUT
  into each step of each setting of the setup and of the aero kit, driven on for 2 s beside the car not carried: no
  hit, no jump in speed, and up and down within 0.2 m/s of it (measured at most 0.08; with the change in ride height
  put in three times over, 0.33, and it failed). `test/figures.test.ts`: the words, the bests, the order and the table. `test/menu.test.ts`: the
  tile, the stage row, the pause's rows, the steps in place, the physics kept, and the card. The smoke drives the
  rear-wheel-drive car on the straight to over 60 km/h, steps the car and the world on the pause and goes on.
- Not done: the figures kept between visits; a chart of the figures.

## The lab's panel while driving (2026-12-15, BE of `docs/PLAN.md`)

The user asked for "the settings/changes that can be made in the lab mode as a live menu, that can be changed while
driving". In the lab a panel is up on the left from the count on, with everything that the lab changes without another
road; a change is taken at once, with no pause, at the speed and on the clock the run has.

- **The rows** (`liveRows` and `pressLive` in `menu.ts`): Drive (the car, the world, the weather, the hour), Setup (the
  preset and the Setup screen's rows), Physics (the four switches) and Assists (the three aids and the damage). They
  are the menu's own lines, so a row steps as on its screen, the recommended setup follows the car and the world, and
  a row with nothing to choose is not there. The track and its ground are not: they are another road, and the car
  cannot be carried onto it.
- **The keys.** I K go through the rows and U O change the one they are on: under the right hand while the left drives
  on WASD, and no other key of the page's (L saves the record in the testing mode, so not I J K L). On a gamepad the
  d-pad, which sets the aids elsewhere; they are rows here. Tab, or B, puts the panel away and brings it back; put
  away, the first key only brings it back, so that nothing changes unseen. 1 2 3 set the aids as elsewhere, and the
  panel goes to the one set.
- **The change** (`driveOn` in `main.ts`, which the pause's `retune` uses too): the race is carried as above. The keys
  held stay held. Where the road, the world, the weather and the hour are the same, only the car's picture is built
  again (`swapCar` in `view.ts`): the land, the dust, the wheels' marks and the eye's adaptation stay. The old car is
  freed after the next picture, as the shaders are kept while one car still uses them.
- **The car's figures** (since 2026-12-17, as the user asked): beside the panel on the right, the setup's preview of the
  car as it drives against Stock, its changed rows flashing (`menu.md`, The setup's preview). None on a phone, nor
  with the testing mode's panel, which stands there.
- **The figures' log** drops a way the car was as it is left with nothing measured (`logFigure`): stepping through a
  setting pushed the measured ways out of its five rows.
- **Measured** in headless Chrome, the key's own time on the processor, not what the graphics card does after it: a
  step of the setup 4 to 7 ms, another car 8 to 11 ms, another world 140 to 180 ms (the whole picture is built again).
- **Seen** in headless Chrome: the panel at 1280×720 (and with the testing mode beside it, before it had its plate of ink);
  at 640×360 and 390×844, its rows scrolled to the one the keys are on, and at 640×360 its corner over the word READY; with the throttle key held and no pause, the next car and the next world, the car gaining speed across
  the change of car; a made-up gamepad's d-pad, all four ways, and B, its throttle kept across a change of
  weather. `test/menu.test.ts` holds each row to the same row on its own
  screen; `test/carry.test.ts` the carries into rain, fog and night; the smoke changes the car and the gearing as the
  car drives.
- Not seen: a driver's hand on it, the hitch at a change of world on a real graphics card, the sound across a change
  (the mix reads the car's numbers each frame, so a change of the setup starts no voice again; not heard).
  A replay shows the run since the last change, and a figure measured across one is not kept, as from the pause.

## The tools on the graphics card (2026-12-17)

As the user asked ("switch to use GPU, but make it possible to run CPU as well. Default to GPU"): `tools/smoke.mjs`
and `tools/shot.mjs` draw on the graphics card, as `tools/film.mjs` already did, and with `--cpu` on the processor
(SwiftShader), as the first two did until then. The flags are in one place, `tools/chrome.mjs`; film's `--swiftshader`
is kept as another name for `--cpu`. Each tool prints a `gl` line with the renderer the page has as soon as the page is
there, says so where the card was asked for and Chrome drew on the processor all the same, and stops where the page has
no WebGL 2, with a word to try `--cpu` (seen with a Chrome started with `--disable-webgl`). What Chrome does on a
machine with no card when the card is asked for, the processor or no WebGL 2, was not seen.

What headless Chrome 159 drew WebGL 2 with on this machine (an RTX 3060 Ti, driver 580), by its flags:

| Flags | Renderer |
| --- | --- |
| `--use-angle=swiftshader --enable-unsafe-swiftshader` (`--cpu`) | SwiftShader, on Vulkan 1.3 |
| `--enable-gpu --ignore-gpu-blocklist` (the default, and film's before) | ANGLE on OpenGL 4.5, the RTX 3060 Ti |
| `--use-angle=gl` | the same |
| `--use-angle=vulkan --enable-features=Vulkan --disable-vulkan-surface` | ANGLE on Vulkan 1.4, the RTX 3060 Ti |
| `--use-gl=egl` | no WebGL 2 |

ANGLE on OpenGL was taken: it is how Chrome on Linux draws in a window, so it is the user's own case. The whole smoke
took 170 s on the card and 729 s on the processor. On the processor it timed out at the cockpit's run from 10 m before
CRATER RING's finish, twice, which waited 400 tries for the result: there the result comes 60 to 90 s after the first
frame, the same before this day's changes (build 6ec5039) and after them, so the wait was too short on this machine and
not made shorter by them. It waits 1200 tries now, and the whole smoke passed on the processor in 882 s (a film's preview
was made on the card during part of it), and on the card in 170 s. `tools/film.mjs --preview` drew on the card, and
with `--swiftshader` said it drew on the processor.
