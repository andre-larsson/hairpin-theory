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
- Above the rev counter: the message, what the driver must know now (a reset, a split with the rivals, the finish, the keys
  after the result, the ghost), or a warning in hot: the heat (`heatWarning`), the wrong way, a car that is stuck
  (`warningOf`; since 2026-12-20 a car stuck on the road with its motors held back by their heat is told to wait for
  them to cool, not to reset: `driving.md`, Motors that cool standing).
- Bottom centre: the speed in km/h, large, with the gear beside it in lime (D in the electric car, N, R).
- Round the speed, since 2026-12-12 (the playtest's N), the rev counter (`revsOf`): an arc of 240° open at the foot,
  in lines with the HUD's halo of ink and no panel, so that the car behind it shows. The revs fill it in lime from
  low on the left, hot past the redline; the redline's stretch is hot; a tick each thousand revs. The dial ends at
  the first thousand past the redline and 500 more (8,000 in the four-wheel-drive car, whose redline is 7,400, so
  the line is at 0.925 of it), or in the electric car at its motors' top speed (16,000, a tick each 2,000) with no
  redline, as a motor gives nothing more there and needs no line.
- Inside it on the left, in a car with a turbo, the boost: an arc of 72° that fills with the turbo's boost of its
  full boost (`boost` in `physics.ts`: it follows the throttle with a time constant of about 0.3 s up and 0.13 s down,
  and is nothing below 2,000 rpm). So the lag shows: the throttle opens and the arc comes after it. Real cars with a
  turbo often have a boost gauge (from memory, not looked up). With anti-lag on it stays up off the throttle.
- At the dial's two ends, the lamps of the anti-lock brakes (left) and the traction control (right), `lampsOf`: dim
  frost while the aid is on, amber while it acts, none while it is off. The step sets `absOn` and `tcOn` when an aid
  let go of a locking wheel or held the drive back in any of its substeps (it does not read them, so the reference
  holds). A lamp stays lit for 250 ms after its aid last acted (chosen), as an aid acts in bursts of a few ticks.
  None in a replay.
- Right of the dial, once anything on the car is hurt (the body, the steering or a part: a service can mend the body
  and leave the rest): the car from above in lines (`wreckOf`), its nose up: the body's faces, the four tyres (red when flat)
  and dampers, the radiator, the gearbox (red once a gear is gone), the steering across the front axle and the arms at
  the back, by their angle (full at 3°, chosen). Each part is tinted by how broken it is, x of 1 (`wreckTint`, both
  numbers chosen): its whole colour, frost, mixed toward amber by x / 0.3 and that toward red by (x − 0.3) / 0.5, so
  2% of the body is a fifteenth of the amber and barely shows, a third is amber, and red is kept for what is nearly
  gone (0.8 and more, a flat tyre, a lost gear). Until 2026-12-18 any hurt was the whole amber and 0.3 and more red, so
  that the user saw 2% of the body as plainly as 29% ("2% body damage results in very visible yellow/orange color").
  Since later that day, as the user asked ("Split the HUD body into zones"), the body is its faces (`Parts.faces`,
  `driving.md`, Damage by face): the nose, the tail and the two sides are the four edges of its outline, parted at the
  middle of each corner, and the underside is the floor inside them, filled in the tint at most a quarter of the way
  (`FLOOR_FILL`, chosen: the other parts lie on it). A face is tinted by what it has lost of the parts on it
  (`faceLoss`: none under 5 cm of crush, all at 40 cm), and below that by its share of the bodywork, so that a small
  dent is as faint as it was (`faceOf`, the larger of the two). A blow from above ahead of the rear axle is on no face
  and shows only in the body's percentage in the words, which is still the whole bodywork and its drag. The words
  name what the faces have broken on a car that has it (`driving.md`, Damage by face): 'splitter', 'wing' (or
  'diffuser' with no wing) and 'floor' from 30% lost, as a damper is, and a fan car's 'skirt L' or 'skirt R' from a tenth torn,
  which on Earth takes more than half of the fans' force.
  The damage's words likewise name the parts that are still broken after the body is mended. On the wide picture the
  damage's words stay in the car's state as well.
- Bottom left, each only while it matters (`statusOf`): the tyres while cold (blue) or too hot, a brake that fades, a
  motor that is held back, the battery always in the electric car (it runs down as fuel does), and the damage once
  there is any. The brakes' and the motors' heat in between are no longer shown.
- In the lab, beside the stage's progress, its panel of what can be changed while driving (`Hud.live`; `testing.md`, The
  lab's panel while driving), on a plate of ink as the testing mode's: bare on the picture its words were lost over
  the start's arch. In a low or a narrow window its rows scroll to the one the keys are on. Away while paused. Since
  2026-12-17, right under the clock, the car's figures beside it (`Hud.live.preview`; `menu.md`, The setup's preview).
- Right, centred on the picture's height, from 400 m before a portal on a portal track (since 2026-12-16): its sign
  (`Hud.portal`, `portalSign`; `portals.md`, The sign before a portal): "PORTAL · 180 M", the world past it and its
  gravity, and the speed to be down to at the line in a ring, frost while the car is faster, lime once it is down to it,
  hot with BRAKE when it must brake now. Put away while the brief is up, as the calls are. None in a replay.
- Left, between the brief's place and the car's state, centred on the picture's height, from the count before GO on:
  the stage's progress, since
  2026-12-11, after a mockup the user gave (a vertical line from the start at the foot to the finish at the top,
  `START`, `CP 1`, `CP 2`, `YOU` and a heading on it), made smaller and without the labels so that it does not draw the
  eye from the road. It took the place of the lime hairline along the bottom edge. Above it the way driven, "0.7 /
  6.4 km" (`distanceText`: tenths of a kilometre cut down, so the whole shows only over the line); under it the road
  unrolled into a strip 20rem tall (`stripOf` in `src/game/route.ts`, made once for each stage, `stripFor`), the way
  driven in lime and the rest in frost at 70%, the splits as ticks across it, the finish as a chequered band across
  its top (two rows of six, after the user found a chequer of four too small at 2576×991),
  and the car as a lime dot edged in ink. Full from the result on. Put away while the brief is up (paused), as the
  calls are: on a narrow picture the brief, taller there, would run over its top.
- The strip: up it, the way along the road at one scale; across it, how far the road lies to the right or the left
  of the straight line from the start line to the finish (north where the two meet), at the same scale, or narrower
  where it would reach more than `STRIP_WANDER` (5 of the strip's 100) to a side, as most courses would. So a
  stage's wander and its hairpins show (switchbacks' lacets zigzag), and the dot goes up as the car goes along the
  road, never down, unlike a map's, through a hairpin.
- In a replay: the clock, the speed, the gear, the progress on the run's strip and the last split, as `replayHud`
  takes them from the record, and the replay's keys as its message.
- In the driving school's braking chapter, while the stopping guide's white bars are on the road (`Hud.guide`,
  `guideCaption`; since 2026-12-21, as the user asked: "are they explained anywhere? I like them but should be
  explained"): under the calls, at the top in the middle (a lesson's straight has no calls), a short white bar as the
  road has them and what they are, in a sentence's case at the message's size: "White bars: where you'd stop if you
  braked fully now", and once the brake is held, as they then stay, "White bars: where you'll stop if you keep braking
  fully" (they stay while the pedal is more than half down, so it says what holds only if it is held fully; "Keep
  braking fully: you'll stop between the white bars" was first, which the advisor found said more). Its words
  are a `div`: the HUD's spans are its small labels (0.75rem), and in a span they were. On two lines, at 390 × 844,
  they are set to the left beside the bar. None in a replay.
- In a step of the driving school (always, since 2026-12-31; on a switch before), the step's look at the physics (since 2026-12-21; `game.md`, The
  chapters' physics in the HUD): a panel on dark at the bottom right, 12rem wide, its title small, then the grip
  circle, a bar with its value, or the last landing's lines, and a line of what it is; below 700 px wide 9.5rem, at
  the top right under the calls. None in a replay.

Type: 5 (the count), 3.4 (the speed), 2.6 (the call, the gear), 2 (the clock), 1.35 (the call after, the message), 1
and 0.75rem. Below 700 px wide the call, the speed and the gear are a step smaller, and the clock with its split goes to
the bottom right: at 390×844 a call such as "SQUARE RIGHT" ran into it at the top. The rev counter is 13rem wide
(10rem when narrow); the car's state is kept clear of it (no wider than half the picture less 10rem), and when narrow
it goes above it on the left without the damage's words, the car from above goes over the clock, and the message
higher.

## The brief, and the keys by the device

(Since 2026-12-11 the brief's keys include the aids while driving: 1 2 3 (and 4, the anti-lag, until 2026-12-14, when it went to the setup) on the keys, the d-pad on a gamepad, with a panel of the aids up at the foot on the left while they are set (the HUD's `aids`; `menu.md`); and a
time trial's or a lesson's run ends on the menu's result screen, with the line of keys under it once Esc puts it away:
`menu.md`.)

The brief is the old panel's card, top left: the game's name, the run (`#status`), the keys and the world. It is up
while paused (`main.brief`), and not before GO, while the car is driven, in a replay or after the result. Until
2026-12-11 it was up before GO too; the user asked for the HUD, with the stage's progress, from the count on. So the
keys are first seen paused, and the run's line (its stage, its length, a run for testing) only there. The keys
are chips, as in the menu's foot. They are the keyboard's until a gamepad is touched (its stick past the dead zone, a
trigger or a button), and the gamepad's from then until a key goes down (`device` in `src/main.ts`): `drivingHelp`,
`pausedHelp`, `doneHelp` and `replayHelp` give both, and the messages that name keys (paused, after the result, stuck,
the replay) follow the device too. The autopilot's run names only the keys that do not drive. The page gives the HUD as
it was last shown as data in `window.hairpin.hud()` (a screen over it leaves it as it was), with the device and
whether the brief is up, and `tools/smoke.mjs` reads it there.

Since 2026-12-15 the fan car's brief has its fans' button (H, or R3 on a gamepad: `driving.md`, The fans' button), and
its HUD a line "Fans" always, with the setting (Max, 50%, Off) and what they press with while they press: seen in
headless Chrome on BASALT YARD under Titan's dome, "FANS OFF" over the car and "Fans · Off" in the status after H. Since
2026-12-18 what they press with is a gauge of the pressure under the floor, less where the skirts leak, behind it by
0.25 s (`driving.md`, The skirts).

## Tests and what was seen

`test/hud.test.ts`: each turn's arrow points along its bend (the heading written out again, to 1%) to its side, its head
sits on the lead's end, it fits its box, and a left turn mirrors a right one; a race's HUD has the count, then the call
that `race.called` has first, the speed in km/h, the split against a best, and at the result the place (none with no rivals, as in practice); the car's state
shows nothing on the reference's car at rest, cold tyres and the battery on the electric car, and the damage's words;
the help's keys and buttons do not mix, and the result's line with the keys is the one the page said before. With the
arrow's heading bent 5% and the tyres shown always, the tests failed. The progress: the race's HUD keeps one strip,
puts the car on it as high as it has come and says the way driven in cut-down tenths, the result at the top, "6.4 /
6.4 km"; a replay's HUD has the run's strip; `test/route.test.ts` holds the strip to the road's own samples (its
distance from the line between the ends, written out again, at one scale), to the other way turned end over end and
mirrored, and to roads made in the test (a bend to the east is to the right, one too wide is drawn at the wander's
edge, a ring goes by north). With the strip's side turned, its wander 5% wider and the way driven rounded, the tests
failed.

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

The progress on the left, seen on 2026-12-11 in headless Chrome (pictures in `out/strip/`): north-cut at 1280×720
and 1920×1080, frost-line on snow (the frost line reads on white snow by its halo), switchbacks on Mars with the
electric car's state under it, col-descent from the cockpit (over the side window), north-cut from the bonnet (clear
of the lime bonnet), ridge-road at 390×844, and the smoke's pictures: the first split (the dot on its tick), a replay
under a dome near its finish, and paused, where it is put away; the result at 2560×1080, the dot on the chequer;
and the count at 2576×991 ("ready", the brief no longer up, the strip there with its band of a finish). The smoke
passed with the brief put away before GO (paused from the gamepad, the brief is up and names its buttons).
At 1280×720 its line is about 3 px wide, 3.6 where driven; at first it was under 2 px and hard to see on dark ground.
Not seen: 3440×1440 (headless Chrome's software drawing did not give the picture in 60 s), a real graphics card,
Firefox.

The rev counter, the lamps and the car from above, seen on 2026-12-12 in headless Chrome at 1280×720 and 390×844 on
north-cut, with the revs, the boost and the lamps' flags held for the picture (a race there runs too slowly to get
going): the four-wheel-drive car at 7,200 rpm with 0.62 of boost, the anti-lock lit and the traction control dim, a
flat front right, a bent steering arm, a hurt radiator and two dampers; the electric car at 9,800 rpm with the
traction control lit, no boost and no redline. The car from above is hidden until there is damage (at first it showed
on a whole car). The tint, on 2026-12-18 (`tools/shot.mjs` with `hairpin.car()` set): at 2% of the body the outline
is frost to the eye; at 30% with a front damper at 0.3 the body is amber; at 100% with a flat front right tyre and the
radiator at 0.5 the body and the tyre are red and the radiator between the two. The faces, the same day: the nose at
0.2 (26 cm, 61% lost) orange with the floor at 0.02 a shade darker than the ground under it; the tail at 0.3 red, the
left side at 0.1 amber and the floor at 0.15 filled brown-amber (at 35%, which was heavy; at 25% it is lighter and
still plain); the right side alone at 0.02 not to be told from whole. Also seen: paused (the message above the dial), the aids' panel at 390×844 (top left), the cockpit
(the dial over the steering wheel, beside the car's own dials) and the bonnet. Not seen: the lamps and the boost
moving in a race, a gamepad's driver, a real graphics card. The smoke's step for the gamepad's trigger missed its
budget with the dial: at headless Chrome's frame or so a second the countdown took 57 s of its 60. No cost of the
dial was found (48 s drew 50 frames with it shown, with its halo off and with it hidden; before it, 52 in one run and
50 in another), so the step was on its edge; it now waits for GO first.

## Not done

- A HUD the driver can turn off or make fuller (the brakes' and the motors' heat always, as the old panel had them).
- The distance a call has to the next ("100") is not shown; the co-driver says it.
- The progress shows no rival and no ghost on the strip, and nothing of the road's height.
