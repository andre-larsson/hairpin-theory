# The HUD and the brief

Step 1 of the plan of the playtest of 2026-12-09 (`docs/PLAN.md`): the panel at the top left, which looked like a menu
and covered almost half the picture's width with the title and the keys while driving, gave way on 2026-12-10 to a
HUD after the minimal mockup in `out/mockups` (`hud-b-minimal.jpeg`), with what the baseline mockup had (the clock,
the split, the car's state, a warning) added in the same style.

## What it shows, and when

`src/ui/hud.ts` says what the HUD shows as data (`Hud`), with no DOM, so the tests run it; `src/ui/readout.ts` draws it
into `#hud`, writing an element only when what it shows changes. No panels: the text stands on the picture with a soft
halo of ink (four text shadows, `src/style.css` under "The HUD"); frost for values, lime the one accent, hot for a
warning, cold for what is too cold to give all it can.

- Top centre: the call the car is coming to with the words after it ("3 RIGHT · OPENS"), and under it the call after
  that ("→ HAIRPIN LEFT"), as `race.called` holds them; at the result, the place ("1st of 8"). A turn has a lime arrow
  beside it, bent by its severity (`BEND`: a hairpin turns back, 180°; a six bends 28°; chosen to read apart, not
  measured from the road), drawn as an SVG path and a head in a box of 100 that it is centred in (`arrowOf`). A crest,
  a finish and the like have none. The calls are put away while the brief is up.
- Top right: the clock; under it the last split (or at the finish the time) with its difference to the best run's at
  the same point, lime when ahead; and the best time.
- Middle: the count before GO ("ready", 3, 2, 1, and "go" for 0.9 s after it), large.
- Above the speed: the message, what the driver must know now (a reset, a split with the rivals, the finish, the keys
  after the result, the ghost), or a warning in hot: the heat (`heatWarning`), the wrong way, a car that is stuck.
- Bottom centre: the speed in km/h, large, with the gear beside it in lime (D in the electric car, N, R).
- Bottom left, each only while it matters (`statusOf`): the tyres while cold (blue) or too hot, a brake that fades, a
  motor that is held back, the battery always in the electric car (it runs down as fuel does), and the damage once
  there is any. The brakes' and the motors' heat in between are no longer shown.
- Along the bottom edge: the stage's progress as a lime hairline, with ticks at the splits (a third and two thirds);
  full from the result on.
- In a replay: the clock, the speed, the gear, the progress and the last split, as `replayHud` takes them from the
  record, and the replay's keys as its message.

Type: 5 (the count), 3.4 (the speed), 2.6 (the call, the gear), 2 (the clock), 1.35 (the call after, the message), 1
and 0.75rem. Below 700 px wide the call, the speed and the gear are a step smaller, and the clock with its split goes to
the bottom right: at 390×844 a call such as "SQUARE RIGHT" ran into it at the top.

## The brief, and the keys by the device

The brief is the old panel's card, top left: the game's name, the run (`#status`), the keys and the world. It is up
before GO and while paused (`main.brief`), and not while the car is driven, in a replay or after the result. The keys
are chips, as in the menu's foot. They are the keyboard's until a gamepad is touched (its stick past the dead zone, a
trigger or a button), and the gamepad's from then until a key goes down (`device` in `src/main.ts`): `drivingHelp`,
`pausedHelp`, `doneHelp` and `replayHelp` give both, and the messages that name keys (paused, after the result, stuck,
the replay) follow the device too. The autopilot's run names only the keys that do not drive. The page gives the HUD as
it was last shown as data in `window.hairpin.hud()` (a screen over it leaves it as it was), with the device and
whether the brief is up, and `tools/smoke.mjs` reads it there.

## Tests and what was seen

`test/hud.test.ts`: each turn's arrow points along its bend (the heading written out again, to 1%) to its side, its head
sits on the lead's end, it fits its box, and a left turn mirrors a right one; a race's HUD has the count, then the call
that `race.called` has first, the speed in km/h, the split against a best, and at the result the place; the car's state
shows nothing on the reference's car at rest, cold tyres and the battery on the electric car, and the damage's words;
the help's keys and buttons do not mix, and the result's line with the keys is the one the page said before. With the
arrow's heading bent 5% and the tyres shown always, the tests failed.

Seen in headless Chrome at 1280×720 (`tools/shot.mjs`, pictures in `out/hud/`): Earth on snow (the halo keeps the
frost text readable on white snow), Titan's orange sky with cold tyres and battery, the Moon from the cockpit (the speed
sits on the drawn steering wheel, under the dials), rain paused with the brief, the result under a dome, a hairpin's
call on COL DESCENT from the chase camera and from the bonnet in rain, 390×844 with and without a call, and the smoke's
pictures (`--shot`, `--split-shot`, `--replay-shot`, `--ghost-shot`): the brief paused from a gamepad with its
buttons, the longest message (a split with a rival's gap), a replay's keys, and the ghost run, whose result's line
names the gamepad's buttons. "go" stays up while paused within 0.9 s of GO, and a replay shows it at its start too. From the bonnet the gear and the
progress's fill stood on the lime car and nearly went: the gear has a heavier halo and the hairline an edge of ink. The
smoke drives with the keys and a made-up gamepad and reads the HUD as data: the brief is down while the car is driven,
and paused from the gamepad, the HUD names its buttons ("Paused · Start: go on"). Not seen: a real gamepad, Firefox, a
weak graphics card, Safari, a phone's own browser.

## Not done

- A HUD the driver can turn off or make fuller (the brakes' and the motors' heat always, as the old panel had them).
- The distance a call has to the next ("100") is not shown; the co-driver says it.
