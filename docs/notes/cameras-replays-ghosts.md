# Cameras, replays and ghosts

As the user asked on 2026-12-08 ("Cockpit view. Rotatable camera in chase/3rd person cam, looking at sides/back.
Replays and ghosts."). None of it changes the driving: the reference is unchanged, and the best times keep their
version. Every measure of the cabin and every rate of the cameras is chosen.

## The cameras and the look

`src/render/camera.ts` is numbers only: `createChaser().follow(car, mode, look, dt, snap)` gives a `Shot` (the eye,
the point it looks at, up, the field of view, where the picture begins), and `view.ts` puts it into its camera. C
goes through `CAMERAS` (chase, cockpit, bonnet); a replay has `REPLAY_CAMERAS`, with `trackside` first.

- Chase: behind the car, turning a little with its slide, on a sprung arm (below). The look turns it around the
  car: the eye stands on the circle around the car where the look puts it, and looks past the car. So a look to the
  right shows the car from its left, and a look behind shows the car from the front with what follows it. A look
  down lifts the eye over the car; a look up takes it down to 0.7 m over the ground. The wheel of the mouse takes it
  from half to three times as far off.
- Cockpit: the driver's eye, `SEAT` (the left seat, 1.1 m over the ground, 0.15 m behind the centre of mass), on
  the neck (below). The look turns the head, and the car's up is the picture's, so the cabin stands still around
  the eye but for the head's jolts. The picture begins 0.12 m from the eye; `test/camera.test.ts` holds that nothing
  of the cabin is nearer than 0.2 m to the seat's eye, nor nearer than where the picture begins with the head at
  its stop.
- Bonnet: as it was, and the look turns it too. It is bolted to the body: it pitches and rolls as the body does on
  its springs, and has no spring of its own.
- Trackside: a camera for every 170 m of road (`postOf`), 5 m outside the road's edge, on one side and the other in
  turn, at one of four heights (1.6 to 6 m), placed 0.62 of the way along its stretch so that the car comes toward
  it for longer than it leaves. It looks at the car through a lens that keeps about 14 m of road in the picture's
  height (7° to 55°). Nothing checks that trees or the land do not stand between it and the car.

The look (`Look`: yaw to the right, pitch up, zoom): Z and X look left and right while held, both together look
behind; the gamepad's right stick looks the way it is pushed (`padLook` in `input/pad.ts`: pulled back is behind);
the mouse, dragged over the picture, looks anywhere (`input/pointer.ts`, with the numbers in `input/look.ts`). A
look that the mouse left goes back to straight ahead when the button is let go, as a driver's does, but stays while
nothing is driven: paused, after the finish and in a replay. The page eases the look toward where it is asked
(`easeLook`: a fifth of a second, the short way round) by the frame's own time, so it turns while the race is
paused. `?look=90` holds a look, for a picture.

### The arm, the neck and the shake

As the user asked on 2026-12-10 ("sprung camera, and camera shake on jumps/landing"), and later the same day ("can you
make camera even springier, and add more camera shake when colliding with objects/after jumps"): the arm was made
less damped and a little softer, and the shake (below) was added. The chase camera hangs on an
arm, and the driver's head on the neck: each a mass on a spring and a damper at a point of the car (`Mount`, `sway`
in `camera.ts`). The mass keeps its velocity as the car's changes and the spring pulls it back, so under an
acceleration a it stands a/ω² from where it rests, and after a sudden change it swings. The input is how the car's
velocity (`Seen.vel`) changed since the last frame, taken as spread evenly over the frame: nothing new is read of the
car, a replay moves them as the race did (its velocity is recorded at every tick), and a landing, a hit, a hard stop
and the Moon's low gravity are all the same arithmetic. Where the car rests on its wheels, whatever the gravity,
both rest where they did before; in the air the car falls freely and they float up by g/ω². The spring is stepped
exactly (`spring`), so a frame of any length moves it as many short ones would and a frame of no seconds (paused)
not at all; a change of velocity in such a frame (ticks one at a time while paused, `.` in the testing mode) is let
go, as it would otherwise come out at once when the race went on. `snap` and a change of camera put both at rest.

- The arm (`ARM`, chosen), along the camera's heading, level: across it ω 4.5 rad/s, ζ 0.35 (a corner at 1 g swings
  the camera 0.48 m out, and as the corner ends it swings past by a third of that); along it ω 5 rad/s, ζ 0.55
  (braking at 1 g brings it 0.39 m nearer, and when the brake is let go it swings past by an eighth of that); up and
  down ω 7 rad/s, ζ 0.25, so that a landing dips it and it bounces back up by nearly half the dip
  (e^(−πζ/√(1−ζ²)) = 0.44), and down once more. Before the user's second ask it was ω 5 and 8, ζ 0.6 and 0.4, along
  the world's axes; after it, until 2026-12-14, the same ω 4.5 and ζ 0.35 across the ground every way. On 2026-12-14
  the user asked to "make camera a bit less springy in forward/backward direction": the arm's axes turn with the
  camera's heading (`swayAlong`: the offset is kept along the world's axes and taken along the arm's for each frame,
  so it stays where it is in the world as they turn, and only the spring's pull goes by them), and along the heading
  it is stiffer and damped more. Measured with a scratch script (the rally car, the autopilot at 0.9, NORTH CUT and
  RIDGE ROAD on Earth, the shot against a camera that has just snapped, at 60 frames a second): the arm's swing along
  the heading, rms, 0.162 to 0.126 m and 0.198 to 0.152 m, and at its most forward 0.50 to 0.36 m and 0.41 to
  0.26 m; across, 0.065 and 0.081 m before and after. Not looked at in motion: a picture holds no spring. It moves the eye and the point it
  looks at alike: it swings and does not turn, so the car moves in the picture. It stops 1.2 m from where it rests,
  inside the nearest that the chase camera stands off (2.65 m, at half the distance); the 0.7 m over the ground holds
  after it. The turning (yaw) is as it was, a lag of a seventh of a second, so a bend is seen as soon as before.
- Above Earth's gravity the arm takes Earth's over the world's share of the car's change of velocity (`armShare`; the
  view tells the chaser the world's gravity, `Chaser.world`), as the user asked on 2026-12-12: the camera sprang too
  much on the world of high gravity (LHS 1140 b, 1.87 g; first reported as Titan) and was right on the Moon and Mars.
  The arm is moved by the acceleration in m/s², and under a stronger pull the car brakes, turns and bounces harder.
  Measured with a scratch script (the electric car set up for each world, on North Cut, 120 s with the autopilot at
  0.9 and with the keys' driver; the arm's offset read from the shot), the arm's swing along the ground, rms, and up
  and down, 99th percentile: Moon 0.04 and 0.05 m, Mars 0.09 and 0.13, Earth 0.25 and 0.34, LHS 1140 b 0.35 and 0.53;
  with the share, LHS 1140 b 0.19 and 0.28 (0.18 and 0.27 with the keys), the others as they were. The eye still goes
  up and down with the car, which on LHS 1140 b bounces faster (1.08 m/s rms against Earth's 0.97). Below Earth's
  gravity nothing changes, as it was found right there; the neck feels the world's pull as it is. Chosen. Not seen
  in the page by eye.
- A fan car's fans press it onto its tyres as a stronger gravity would (`felt` in `physics.ts`), and it brakes and turns
  the harder: so since 2026-12-18 the arm takes `armShare` of the pull of the gravity and the fans together (`pullOn`:
  the world's gravity and the fans' press as they turn now, most spin² (ρ / air), over the car's mass, with every
  wheel on the ground), as the user asked: "camera for fan car is a bit to springy/back-and-forth". The view tells
  the chaser the world's air too (`Chaser.world(gravity, rho)`), and the fans' speed is the car's (`Seen.fanSpin`,
  which a replay keeps), so the arm follows the driver's button as the fans spin up or down, and in no air, where
  they stop, it is as before. On Earth the fans press with 1.41 times the car's weight: a pull of 2.41 g and a share
  of 0.41; on LHS 1140 b 3.31 g and 0.30 (0.53 before); on the Moon, Mars and Titan the pull stays under Earth's and
  nothing changes. Measured with a scratch script (autopilot 0.9, 120 s, 60 frames a second, the arm's offset read
  back from the shot, along and across the camera's look), Earth, fan car before and after, the electric car beside:
  NORTH CUT along rms 0.181 → 0.075 m (electric 0.135), most forward (1st percentile) 0.47 → 0.20 m (0.20), across
  rms 0.361 → 0.150 m (0.177), up and down 99th percentile 0.36 → 0.15 m (0.34); RIDGE ROAD along 0.201 → 0.083
  (0.163), most forward 0.59 → 0.25 (0.27), across 0.537 → 0.222 (0.263), up 0.26 → 0.11 (0.20). So the fan car's arm
  now swings as far forward as the other cars' at its most and somewhat less on the whole (the autopilot brakes and
  speeds up at 1.2 to 1.6 g at the 99th percentile, against the electric car's 0.7 to 0.8 g: less than the 2.4 times
  of the pull); the up and down goes by the same share, and a landing dips it less. Only how far it swings changes:
  how fast, and how much it swings past, are the arm's as before; if it still bounces, its damping is next. The advisor (gpt-6.3-astra) agreed with the load's share over a stiffer `ARM`,
  and said it might calm the fan car more than needed. Chosen. Not seen in the page by eye.
- The neck (`NECK`), along the car's right, up and back: up and down at 5 Hz, ζ 0.35, as a seated body shakes most
  at 4 to 6 Hz (from memory: Griffin, Handbook of Human Vibration, 1990; not looked up); across and along at 3 Hz,
  ζ 0.4 (chosen: braking at 1 g moves the eye 2.8 cm forward). It moves the eye and not the gaze: the head is not
  tipped, as a driver's reflexes hold the gaze on the road (but for the shake, below). So in the cockpit the road
  far off does not shake on the neck; the cabin does, by its nearness: with the eye 35 mm down the dashboard's panel, 0.62 m ahead, moves 33 px up a picture
  720 px high, and 57 px with the eye at its stop. It stops 6 cm from the seat (chosen), so the cabin stays
  beyond the near plane (0.2 m − 0.06 m > 0.12 m). The seat's velocity is taken as the centre of mass's: what the
  body's turning adds at 0.4 m from it is left out.
- The neck was left as it was at the second ask: its 5 Hz is a body's, and its stop is held by the near plane.
- The shake (`Shake`, `jolt`, `shakeAngles`, `turned` in `camera.ts`; `SHAKE`, every number chosen, to be tuned by
  eye): a hit or a hard landing turns the picture this way and that about the eye, for up to a second. It has a
  strength of 0 to 1 that a hit or a landing adds to and that dies down by 1 a second; the picture turns by its
  square times a smooth noise (`noise1`, a new value 16 times a second), at the most 2.5° to the side, 4° up and
  down and 3.5° about the way it looks (the noise is 0.31 of that on average, and comes near 1 at times). The
  square keeps a small shake from showing, and makes a big one fade fast and then slowly.
  - A hit is a change of the car's velocity beyond what 3 g (`SHAKE.hit`, 30 m/s²) gives in the frame, or in a tick
    where the frame is shorter (at 144 frames a second a tick's whole change falls in one frame); 6 m/s beyond it
    shakes fully. 3 g is over what driving gives on the ground: measured per tick in races at 0.9 of the pace, at
    most 1.9 g on NORTH CUT, 2.0 g on RIDGE ROAD, 2.5 g on COL DESCENT (2.6 g on FROST LINE at 1.0 of the pace),
    1.4 g on Mars and 1.1 g on the Moon; 3.6 g on LHS 1140 b's
    RIDGE ROAD, over 3 g in 10 ticks of 15 549, for a strength of 0.016 at the most (the picture turns by its
    square, nothing). Hits into trees are 10 to 120 g in a tick, and shake the camera fully from about 8 m/s.
  - A landing is the frame where the car has a wheel on the ground after more than 0.15 s in the air. It adds
    0.6 × (1 − e^(−v / 1.5 m/s)) for the speed v at which the car came down into the ground, across it
    (`landShake`, `SHAKE.land` and `SHAKE.landSpeed`; see Less shake on landings, below): across the ground
    because a car pitches nose down in the air and lands on a slope that falls away, so that its fall straight down
    says little (FROST LINE: down at 4.2 m/s and 0.0 m/s across the car's floor, 1.9 m/s across the ground). The
    way the ground faces is taken from its height a metre to each side of the car (`groundFacing`), at the landing
    only. The velocity is the one where the car had been in the air the longest, as a replay draws a frame partway
    between two ticks, and the frame before it lands may be partway into the landing. A hard landing that bottoms
    out is a change of 5 to 80 g along the ground's normal; for 0.4 s after a landing (`SHAKE.settle`) such a change
    is the landing's and not a hit, and only the change across the ground counts. Until 2026-12-14 it was a hit too
    and added to the landing's.
  - It is read from the same velocity as the arm, so a replay and the film shake as the race did: a landing as hard,
    and a hit less where the screen shows more frames than there are ticks, as a replay spreads a tick's change over
    the frames between two ticks and each frame is allowed its 3 g (at 144 frames a second, a hit of 4 m/s shakes at
    0.40 against 0.58 in the race, one of 6 m/s at 0.74 against 0.92; from 8 m/s, as most hits into trees are,
    fully in both). The noise is read at the chaser's own clock, which goes by the frames' seconds, so a replay does
    not shake along the same noise. A frame of no seconds moves nothing and lets go what happened in it, `snap` and a change of camera put
    it at rest, and a driver who asks for less motion is not shaken.
  - It turns the chase camera and the driver's eye. Not the bonnet: bolted to the body, it already shakes as the
    body does. Not the cameras beside the road: the car does not hit them.
  - The driver sets how far (Shake, under Camera on the Options screen, which was the hub's last row until 2026-12-11, `src/game/prefs.ts`): the three angles times Off,
    25%, 50% and so on to 150%, by default 100%; the shake's strength and its square are as they were, and the eye
    does not move with it. It is kept between visits under a key of its own (`hairpin-theory/prefs`), outside the
    choice, so it is in no address and no key of a best time, and changing it rebuilds nothing. Asked for by the
    user on 2026-12-10, who found it a bit too strong on an ultrawide screen at full width and right, maybe a bit
    weak, in half of it. Why the width counts, by arithmetic (the screen taken as 3440×1440; not asked): with the
    picture's height and its 60° view the same, the middle moves as far on both, but the roll moves a point at the
    side's edge by its distance from the middle, twice as far at full width, and a turn to the side moves a point at
    the angle φ from the middle by sec²φ of what it moves the middle, 2.9 at the edge of 3440 px against 1.5 at the
    edge of 1720 (2.0 on a 16:9 picture); and the edges of the wide one are further out in the side of the eye,
    where motion is felt most.
  - So the camera turns it down by itself on a picture wider for its height than 16:9 (`shakeForWidth`, `WIDE`; the
    picture's shape from `view.ts`), as the user asked next: by 16:9 over the width, which keeps the roll's
    movement at the side edges as on a 16:9 picture of the same height. That is 0.74 at 3440×1440 and 0.75 at
    2560×1080, 0.5 at 32:9; a narrower picture (the user's half of the ultrawide, a phone) keeps it all, as its
    middle moves as much as a 16:9 one's. All three angles go down together, so the shake keeps its shape. The turn
    to the side moves the edges by sec² of their angle from the middle, more on a wider picture, and it is held less
    well: 5 to 12% more than on 16:9 at 3440×1440 and 27 to 44% more at 32:9, over the cameras' 60° to 72° of
    height. The 16:9 is chosen, as most screens are. The film (`src/film.ts`) shoots 16:9 and is not turned down.
- A driver who asks for less motion (`prefers-reduced-motion`, as the menu's slow swing): the arm is damped
  critically and as stiff as it was before the second ask (`CALM_ARM`, ω 5 and 8 rad/s: 0.39 m at 1 g), so it lags
  no more than it did and does not swing past, the head stays still, and nothing shakes.

Measured (a scratch script that drives a race with the autopilot at 0.9 of the pace and moves the arm, the neck
and the shake at 144 and 60 frames a second, with the ticks at 60, as the page does), with the arm and the shake of
the second ask, before the arm was made stiffer along the heading on 2026-12-14: on NORTH CUT on Earth landings from 2.9, 3.4, 3.7, 5.3 and 6.5 m/s straight down (1.0, 2.3, 2.4,
3.9 and 6.2 m/s into the ground) dip the arm 38, 50, 61, 72 and 80 cm, it bounces back up 25 to 43 cm, and they
shake the camera at 0.32, 0.76, 0.80, 1 and 1 (the picture turned by 0.10, 0.58, 0.64, 1 and 1 of the most); the
eye moves 32, 35, 40, 57 and 60 mm (at its stop). On the ground the arm leans 25 cm as the car corners and brakes
(the median of the frames; 32 cm at the 95th percentile; it was 20 and 25 cm), RIDGE ROAD on tarmac 32 cm, and
nothing shakes away from a landing or a hit, on any of the courses below. FROST LINE (at 1.0 of the pace): landings
shake at 0.20 to 1.
On the Moon in the electric car (CRATER RING) a landing from 2.2 m/s dips the arm 19 cm and shakes at 0.42, the
lean is 5 cm; on Mars (DUNE CORRIDOR) landings shake at 0.08 to 1; on LHS 1140 b (1.8 g) landings from 4.9, 6.5 and
8.7 m/s dip the arm 89, 97 and 115 cm and shake fully, and the arm leans 36 cm on NORTH CUT and 61 cm on RIDGE ROAD
(81 cm at the 95th), where it was about 0.8 of that. A driver at 1.15 of the pace hits trees: nearly every hit
shakes fully, and the arm and the head go to their stops. At 60 and at 144 frames a second every landing gives the
same within 1 cm, 1 mm and 0.01 of the shake. The eye's lean on the ground is as it was (the neck did not change):
14 mm, 22 mm at the 99th percentile, and above 3 Hz 0.4 mm (2.5 mm at the 95th): no buzz.

Looked at in headless Chrome on 2026-12-10 (`tools/shot.mjs`, the autopilot on NORTH CUT, the car thrown up at
7 m/s by a script at 15 m/s): from the chase camera 0.17 s after it lands, the camera lower and less of the roof
seen than in steady driving; from the cabin 0.08 s after, the cabin a few pixels off where it was, nothing of it cut
by the near plane. The trailer (`node tools/film.mjs --preview 15`): its chase scene on LHS 1140 b (one car drives
the whole film, so no cut changes the velocity the arm reads) at 9.5 and 10.5 s, the car framed as before. Not looked
at: either in motion (a still cannot show a swing; the user had not driven it), a real tree hit in the browser.

The shake and the springier arm, looked at in headless Chrome on 2026-12-10 (`tools/shot.mjs --eval`, the autopilot
on NORTH CUT at 1200 m, the car's velocity cut to 0.35 of it at 10 m/s by a script, the picture 0.12 s after, against
one without): from the chase camera the arm swung in toward the car and the picture rolled a few degrees; from the
cabin the dashboard and the roof's bar rolled, nothing of the cabin cut by the near plane. The car thrown up at
6 m/s in the countdown and the picture 0.06 s after it landed: lower and rolled a little against the steady one, but
the car came down elsewhere, so it shows little. `npm run smoke` ran clean. The trailer (`node tools/film.mjs --preview 15`): its
chase scene on LHS 1140 b at 9.5 and 10.5 s, the car framed as before and the picture level. Not looked at: either in motion (a still cannot show a
shake or a swing), a real tree hit in the browser, the angles and the strengths by eye: they are to be tuned.

### Less shake on landings

As the user asked on 2026-12-14 ("reduce camera shakes for jumps, especially large jumps"). Until then a landing added
its speed into the ground over 3 m/s, so every landing from 3 m/s up shook fully, and its bottoming out (a change of
up to 80 g along the ground's normal) added a hit on top. Now a landing adds 0.6 × (1 − e^(−v / 1.5 m/s)): it nears
0.6 and never reaches it (chosen). For 0.4 s after a landing, a change along the ground's normal there is not a
hit (chosen: a car's springs take a landing up in a fifth of a second). A change across the ground in that time, such
as a tree or a rock, is a hit still. The picture turns by the square of the strength, so the large landings turn it by
a third of the angles at most, where they turned it fully.

Measured with a scratch script: the autopilot at 0.9 in the four-wheel-drive car on Earth and the electric car on the
Moon, the shake stepped at 60 frames a second, and the strongest shake within a second of each landing.

| Landing | speed into the ground | before | after |
|---|---|---|---|
| NORTH CUT, 47 s (0.88 s in the air) | 6.2 m/s | 1 | 0.59 |
| NORTH CUT, 95 s | 2.4 m/s | 0.80 | 0.48 |
| NORTH CUT, 211 s | 3.9 m/s | 1 | 0.55 |
| NORTH CUT, 270 s | 1.0 m/s | 0.32 | 0.28 |
| JUMPS (gravel), the six | 1.7 to 9.9 m/s | 0.55, then 1 five times | 0.40 to 0.60 |
| NORTH CUT on the Moon, six | 0.5 to 2.5 m/s | 0.16 to 0.82 | 0.17 to 0.48 |

Their squares, the share of the angles that the picture turns by: from 1 to 0.35 on the large ones, from 0.64 to 0.23
at 2.4 m/s, and from 0.10 to 0.08 at 1 m/s. On the test track's two last jumps (8.4 and 9.9 m/s) the bottoming out
alone had shaken fully. `test/camera.test.ts`: a landing shakes by the law written out again (on flat ground, onto a
slope, in a replay). A large landing (1.5 s in the air, 10 m/s, stopped in a tick) shakes by the law alone. A hit
across the ground 0.2 s after it shakes as a hit. A stop along the normal after 0.4 s is a hit again. Three errors put
in on purpose each failed a test: no settle, a settle that never ends, and `landSpeed` 1.6. Not looked at in motion:
a picture holds no shake. The arm's dip at a landing is as it was (The arm, the neck and the shake).

### The field of view

As the user asked on 2026-12-11 ("add a FOV slider"). A camera's field of view is the picture's height in degrees, as
three.js's camera takes it; the width follows from the window's shape, so a wider window sees more to the sides at
the same setting (the cockpit's 68° is 101° across at 16:9, 116° at 3440×1440, and 35° on a phone upright at
390×844). The cameras as built, all chosen: the chase camera 60°, and a fifth of a degree more for each m/s to 72°
at 60 m/s; the cockpit 68°; the bonnet 64°; the cameras beside the road a long lens that keeps about 14 m of road in
the picture's height (7° to 55°).

- The driver sets it (FOV, under Camera on the Options screen, on the hub until 2026-12-11, `src/game/prefs.ts`): 40°
  to 80° by the degree on a slider, the chase camera's at rest (`FOV_BASE` 60, which `test/camera.test.ts` holds to
  the camera's own). Until 2026-12-14 it was said as Standard and 1° to 20° more or fewer; the user asked then for "a
  number min-max as most other games seem to have it, where min and max are both positive numbers". It is kept as the
  degrees more or fewer, so a setting kept before reads as it was (by 5° until the user asked for a slider on
  2026-12-11; a field of view kept then reads back as it was too). The degrees are added to the chase camera's, the cockpit's and the bonnet's (`follow`'s `wider` in `camera.ts`), so the chase
  camera still widens with speed. In the cockpit that is 48° to 88° high (at 88°, 120° across at 16:9 and 133° at
  3440×1440). One number in degrees for the three rather than one field of view for all, as they differ; the steps
  and the range are chosen. The cameras beside the road keep their lens, which holds the car at one size, and the
  film (`src/film.ts`) keeps its own. It is kept with the shake, under the same key and outside the choice: in no
  address and no key of a best time, and changing it rebuilds nothing. A store from before it, with the shake
  only, keeps its shake.
- Nothing else moves: the eye, where it looks, the arm, the neck and the shake are as they were. The shake's angles
  are the camera's own, so with a narrower view a hit moves the middle of the picture further across the screen (by
  1/tan of half the view), as a longer lens does, and with a wider one less; the roll moves the edges as before. It
  was left so.

Looked at in headless Chrome on 2026-12-11 (`tools/shot.mjs`, `?camera=cockpit&at=1200&auto=0.9`, set on the hub
over the run): the cockpit at 1280×720 at 48°, 68° and 88°, and at 3440×1440 at 88°: the cabin's shell holds at the
edges at the widest, the roof and the cage across the top and the doors at the sides; at 3440×1440 the corner at
the lower right is the handbrake's red handle, about 70° to the right of the eye. The chase camera at 40° and 80°
and the bonnet at 44° and 84°, at 1280×720, the car standing at the start (so the chase camera's widening with the
speed was seen in the test only). The hub at −20° and +10°, the chase camera going round the car behind it.
`npm run smoke`: the picture behind the menu over a paused run from 60.68° to 70.68° high as the row stepped to
+10°. Not looked at: a replay's cameras at the ends of the range, and any of it by a driver on a real screen.

Not done: a field of view true to the screen (one that shows the road as large as the window over it would, for a
screen at arm's length: about 27° high for a 27-inch 16:9 or a 34-inch 21:9 screen 0.7 m from the eye, by
arithmetic, 2·atan(0.168 m / 0.7 m)) is narrower than the narrowest step, and is not offered; nor one setting for
each camera.

## The cabin

`buildCockpit` in `models.ts`. The body's panels are drawn from outside only, so from inside there is nothing of
them: the cabin is its own shell, the inner faces of the greenhouse with openings for its glass, the doors, the floor,
the dashboard with a hood over the instruments, a roll cage, two seats (the driver's own stays under the eye), the
tunnel with the gear lever and a tall handbrake, tubs over the rear wheels and a mirror. It is drawn only from the
seat, casts no shadow of its own, is lit by the sky alone and is never wet (see The cabin's flashing). Meshes of their
own, which `car-view.ts` moves: the steering wheel (with a mark at its top; since 2026-12-14 drawn from the steering
the driver asks for, 2.6 rad each way with it full over, and before that 9 times the front wheels' angle, to 2.6 rad,
which the steering aid turned while the stick was held still), a needle for the revs (to the redline over 0.9; for the electric car to the motors' most) and one
for the speed (to 252 km/h), and a seven-segment digit for the gear (1 to 8, r, n, d). The instruments are lit by
themselves, as the brake lamps are, so they read at night. One cabin for every car, as the body is one shape.

### The cabin's flashing

The user saw the cabin's textures flash in brightness, a little in dry weather and more in rain (the playtest of
2026-12-09; `docs/PLAN.md`, 2). Measured on 2026-12-14 in headless Chrome, on COL DESCENT 300 m in with the autopilot
at 0.9, `?slow=0.05`, thirty pictures one after the other (a copy of `tools/shot.mjs` that takes a picture after
another, each about a tick and a half of the game apart), at points on the dashboard, the floor, the left pillar and
the roof. Three causes, each found and taken out:

- Spray, in rain. In some pictures the dashboard, the floor and the pillar brightened all together by 5 to 13 levels
  of 255 (57 to 70) and the bright roof did not: a light grey laid over the whole cabin. A puff of spray or dust is a
  square that faces the eye at the depth of its middle (`DUST_VS` in `gl.ts`), so a puff beside the driver's head lay
  in front of everything in the cabin. Now, in the cockpit, a puff nearer the eye than `CABIN_DEPTH` (1.5 m, chosen:
  past the windscreen's foot, 1.0 to 1.4 m from the eye, and the side glass, 0.4 to 0.8 m) has its square moved out
  along the eye's rays to that depth, as large as it looked, where the cabin hides it and the glass shows it; one
  whose middle is behind the eye is not drawn. After it, the same 30 pictures in rain (at 11 m/s, where before the car
  was at 7.4) moved those points by 0 to 0.6 levels.
- The wet, in rain. The cabin was drawn with the land's material, and in rain that makes what faces up darker and
  glossy by how far it faces up in the world, which changed as the car pitched and rolled. The cabin's materials are
  dry now (`dry` in `worldMaterial`): the rain does not reach it.
- The sun, in dry weather. With the car moving, the left pillar's inner face showed stripes that came and went from one
  picture to the next. The cabin's faces lie a few cm inside the body's, and the sun's map has texels of 11 cm, so the
  body's shadow on them was found or missed by a texel as the car moved. The cabin is lit by the sky alone now, as
  this note had said it was (its `sunCol` is 0). After it, on COL DESCENT's tarmac at 16 m/s in dry weather, those
  points moved by 0, and on NORTH CUT's gravel by 0 to 1.

Not seen: the user's graphics card (the pictures are headless Chrome's software drawing), and the sun's light coming
through the glass onto the dashboard, which is gone with it.

### The cabin's glass

`src/render/glass.ts` holds the numbers; `buildGlass` (models.ts) makes a pane in each of the shell's six openings
(the screen, the hatch, two windows on each side), facing the seat, and `glassMaterial` (gl.ts) shades it. The body's
own panes stand 12 mm further out (`OUTER`, chosen) and are what is seen from outside; the cabin's are drawn only
from the seat, so from behind the car there is one pane and not two. They are drawn after everything else, in two
passes: the first multiplies what is behind by what the glass lets through, the second adds what it mirrors and the
light of the dust on it.

- What a pane mirrors: Fresnel by Schlick's approximation, with glass's index of 1.5 (as `brdf.ts` takes it; window
  glass is nearer 1.52, from memory), so 4% at a face square on. A pane has two faces and the light goes to and fro
  between them: it mirrors 2R / (1 + R) and lets (1 − R) / (1 + R) through. That is 7.7% mirrored square on, 8.8%
  where the driver's look meets the screen (51° from square on), 41% at 75° and 58% at 80°. The glass absorbs
  nothing (a clear pane takes under a hundredth). `test/glass.test.ts` holds the pane to Fresnel's equations
  for both polarisations, written out again, within 0.025 to 70° and 0.05 to 85°.
- A film of dust on the outside: optical depth 0.005 square on, scattering forward by Henyey-Greenstein with g 0.8
  (both chosen; grains coarser than Mars's airborne dust, which scatters with 0.67). It glows toward the sun where the
  sun reaches the glass (the shadow map says where), and with the sky's and the land's light elsewhere. Straight
  ahead the screen lets 0.905 of the light through: the faces take 8.8% and the film about 0.7%.
- A tinted band along the screen's top, from 0.8 of its height, whole at 0.88, lets 0.55, 0.68 and 0.72 of red,
  green and blue through (chosen).
- What the mirrored look meets: it is followed back across the cabin's shell. Where it leaves through another pane,
  the pane mirrors the world that way (the sky by its height, or the land), so a side window at a glancing look
  shows the bright view out of the screen. Elsewhere it mirrors the cabin's grey (0.3, 0.312, 0.33, the dashboard's
  top), lit by the sky as the cabin is. So by day the glass mostly darkens what is behind it a little: the cabin it
  mirrors is dark. The seats, the cage and the dashboard in the mirrored look's way, and a mirror in a mirror, are
  left out.
- The picture is kept in encoded values (a 2.2 power). A share is exact there; a sum is not, so what the glass adds
  is made right over what is likely behind the pane (the sky as the sky draws it). Over a background a quarter as
  bright it adds about half what it should, over one four times as bright about twice.
- The rain is kept out: a streak within 4 m of the car that has any of it in the cabin's shell (ten half-spaces,
  `SHELL`, cut by Cyrus-Beck) is not drawn, from any camera.
- Drops on the screen, in rain: 150 land on it a second (a rain of 3.5 mm an hour is about 230 drops a second on a
  square metre, and the screen is 0.7 m² seen from above), each 2 to 4.5 mm in radius (larger than one drop's bead,
  so that they show), standing 1 to 5 s and then running down at 8 cm/s; all chosen. The screen at any moment is a
  function of the time alone (`dropsAt`), so a replay and a pause show the same drops. A drop is drawn as a small
  lens: the land in its upper half and the sky in its lower, its rim dark, hiding 0.9 of what is behind it (chosen).
- The wiper: one, its pivot 0.12 m right of the middle on the frame under the screen, an arm of 0.62 m with the
  blade from 0.17 m, parked along the screen's foot toward the driver, sweeping 105° up and back in 1.3 s, slowest
  at each end as a crank moves it (all chosen: it clears the view ahead and leaves the top corners). It moves in rain
  only, by the frame's time, and is seen from outside too (the ghost's is parked). A drop is gone once the
  blade has passed over it anywhere on its path (`wiped`): where it stood, the last time the blade passed there
  (`lastWipe`, worked out from the angle), and as it ran down, each crossing of the blade's angle and the drop's while
  the drop is on the arc, looked for a sixty-fourth of a period at a time (in a whole half period the blade can pass
  a drop and the drop then leave the arc's end past the slowing blade, which hid both crossings). It was first asked at the place the drop has reached, and then drops that ran into
  the arc vanished with no blade near them, and wiped drops that ran out under the blade's inner end came back; a
  test now follows every drop for 30 s. In a replay the glass goes by the run's own clock (the clock at the record's
  first tick, kept as the run is recorded, and the replay's tick), so the wiper and the drops go back when the replay is taken back.

Not done: the driver's hands and arms, the co-driver, a mirror that shows anything, and the cabin's own light at
night (it is as dark as the land). Of the glass: drops on the side windows and the hatch; more drops with speed, and
the air that drives them up the glass; a wiper that goes faster in heavier rain; the sun's glint off the glass from
inside; the seats and the dashboard in what the glass mirrors; mist on the inside; and a film that is the same on
every world and stage.

## The record of a run

`src/game/replay.ts`. `record(rec, race)` keeps a row of 66 floats after every tick (60 a second): the place, the
quaternion, the velocity, the steering angle, the pedals, the revs, the boost, the gear, the damage, the coolant, the
radiator (since 2026-12-18, for the steam: `picture-and-sound.md`, Damage in the picture),
the battery's charge and temperatures, the rear wheels' toe, the time in the air, the hint and the place along the
road, the yaw rate (for the testing mode, `docs/notes/testing.md`: `replay.yaw`, not the car's), and for each wheel its compression, its angle, its load and its slips; and in one number
the bits: which wheels touch, which tyres are flat, the zone under each wheel, the hold, the handbrake, the race's
phase, and a cut. The race's clock is kept beside the row as the race has it, in 64 bits: as a float of half the
size, a result of 64.1 s is 64.09999, which the HUD shows as a tenth less than the split beside it. The page
calls it after `raceStep` and before it empties the race's events, which the record
keeps with their ticks; beside them the car's list of blows on the bodywork each time it changes, from the one it
began with (a rally's earlier stages), with the tick (`Recording.dents`): the car's own, so that a lab with damage off,
which mends the car after every step, is shown whole, as it was (it was first taken from the hits' events, which
showed such a car wrecked; Astra's review found it). A reset is a cut: the row of the tick in which the race said "reset" (the driver's own
comes between two ticks and is read in the next) is marked, and nothing joins it to the row before. A record holds
20 minutes (20 MB since the radiator joined the row, 2026-12-18) and then stops; it ends at the result, since the parked car after it is not kept.

Why places and not inputs: see Determinism in AGENTS.md. A record made from inputs would also be lost with every
change to the driving.

Since 2026-12-15 a row also keeps a fan car's fans' speed (`FAN`, `Seen.fanSpin`), which the sound and the rotors read:
a row is 65 numbers, and twenty minutes 19 MB.

## The replay

`createReplay(rec)` gives a car as the picture and the sound read one (`Seen` in `physics.ts`): what a run does not
change is the car's that drove (the stage, the vehicle, the tyres, the grounds, where the wheels hang), and every
other field comes from the record. Between two ticks the place is part of the way from one to the next (the
quaternion the short way round), and what is one thing or another is the earlier tick's. Not kept and worked out:
the car's axes from the quaternion (the driving car's own are those of the start of its last substep, up to 0.02
off), the forward speed, each wheel's turning speed from its angle over the next tick, and where each wheel meets
the ground, which is put under the hub by the radius (within 0.3 m of the simulation's point, for the dust).
`seek` and `play` give a `Moment`: the phase, the clock, the splits and the result so far, the events that the
replay came to (none after a jump), whether the car is somewhere else than a moment ago, and since 2026-12-15 the
fences' posts broken by then, from the events (`broke`, `driving.md`, Fences' posts that give way), which the picture
leaves out: so a post stands again when the replay goes back before it broke.

On the page: V after the result shows the run again from a second before GO, first from beside the road. Space
stops it and lets it go on (at its end, from the start), ← and → jump 10 s, ↑ and ↓ change the speed (¼ to 4), C
changes the camera, Enter drives again (in a rally, goes on), V or Esc goes back to the result. On a gamepad: X,
A or Start, the d-pad, Y, B. The dust is the picture's own and is thrown again. The sound follows the record; the
hits, the shifts and the co-driver's calls are heard at the run's own speed only. The HUD shows the clock, the
speed, the gear, the share of the stage and the last split as they were, and leaves out what the record does not
keep (the heat, the damage, the calls).

Not done: a replay of a run from an earlier visit (only the ghost's places are kept in the store), a replay while
the race is paused, slow motion with the sound slowed, the ghost in a replay.

## The ghost

`src/game/ghost.ts`. When a run sets a best time (never the autopilot, never with `?at`, never in a rally), its
ghost is kept under the best time's key: `ghostOf(rec)` takes a place for each tenth of a second of the
race's clock from GO to the result and the run-off after it. It goes by the race's clock, penalties and all
(`ghostClock`): a ghost that was put back on the road stands still for the 10 s that cost (5 s until 2026-12-14) and is then where it was
put, and a driver who is put back sees the ghost go on by 10 s. Between two places it is shown part of the way
(within 1.4 cm of the driven line on basalt-yard). It is drawn as the car's body and wheels seen through
(`createGhostView`, 0.42 of what is behind it hidden), with no shadow, and not at all within 4 m of the driver's
car, where it would stand in it. G turns it off and on.

Kept as text: 20 bytes a place (three floats and a quaternion in parts of 32767), fifteen bits to a character from
U+0020 up, so that no character is half of a pair: 32,000 characters for five minutes. `createGhosts(store,
budget)` keeps them in the best times' store under the best times' version, with a list of what is kept under a
name of its own: past 1.5 million characters (3 MB of the 10 MB a browser gives a site) the oldest go, and they go
too while the store refuses the new one. A ghost belongs to one time: `get(key, time)` gives it only for the time
it was made from, to the last bit, so a ghost of an older run is never shown beside a newer best; and a ghost that
the store does not take leaves none there (it stays in memory for the visit, as the ghosts of the last eight
courses do). A ghost larger than the whole budget takes nothing else out. Ghosts of an older version are freed when
the page starts.

Not done: a ghost for a rally's stages, a ghost of a rival or of another driver's run, a choice of which run is the
ghost.

## Tests and checks

`test/replay.test.ts` (a race by the autopilot in the electric car on crater-ring: the replay's car against the
driven car at 70 ticks, field by field; between two ticks; the clock, the phases and every event once and in order;
a reset as a cut), `test/ghost.test.ts` (the ghost against the driven car at every tick of its clock; the penalty;
no ghost with no finish; the text there and back and what is not a ghost; the store: the time it belongs to, the
budget, a store that refuses or is full, older versions), `test/camera.test.ts` (each camera, the look's inputs,
the cabin inside the body and clear of the eye, the dials and the gear's digit; the spring against its equation
solved by Runge and Kutta, in one long step as in forty short ones, and how far it swings past against
exp(−πζ/√(1−ζ²)); the arm nearer by a/ω² under braking, a landing's dip against the closed form at 60 and at 144
frames a second, the calm arm never past, the stop in a crash; the head forward by g/ω² under braking with the gaze
unchanged, up by g/ω² along each axis in the air, at its stop for one frame in a crash and back in the seat, still
through ticks taken while paused and after them, still when calm; the shot turned about its eye by each angle; the
way the ground faces, across the road as it climbs and falls; the shake: none for braking and a bend at 2.9 g at 30,
60 and 144 frames a second, a hit of 4 m/s in a tick by what is over 3 g against the formula and dying down
evenly, a landing by its fall at each frame rate and as a replay draws it between ticks, onto a slope by the speed
across it, none for a hop of 8 ticks, the picture turned by no more than the angles times the square; from the
cabin and the chase camera a hit turns the picture within that and still after it, a landing turns it, and none
when calm, after a snap or in a frame of no seconds; the calm arm as stiff as the arm or stiffer; the driver's
setting: at 0.5 and 1.5 the picture turned 0.5 and 1.5 times as far as at 1, to 2%, by the angle of the rotation
between the shots' axes, at Off not at all, and the eye the same at each; the picture's width: the roll's movement
at the side edges, half the width times the share, the same as 16:9's for 2560×1080, 3440×1440, 32:9 and 4:1, and
the whole share for a phone upright, 4:3, 16:10 and 1720×1440; through the camera, at 3440×1440 the picture turned
16:9 over its width of what it does at 16:9, at 1720×1440 the same, and at 50% half of that, to 2%; the driver's
field of view: each camera's field of view against its lens written out again, at 0, 20 and 80 m/s and from 20°
fewer to 20° more, with the cameras beside the road as they were, and the eye, where it looks, up and the near
plane the same; through a hit, from the cabin and the chase camera, the shot the same frame by frame but for its
field of view), `test/glass.test.ts` (each pane at
corners of the cabin's shell, the shell open over it, facing the driver, inside the body and 12 mm inside the
body's own pane, for every car; what a pane mirrors against Fresnel's equations; the driver's look through the
screen, under the band, with nine tenths or more let through; streaks in, across and out of the cabin; the wiper
within its arc, and each drop in the arc there until the blade passes it and gone just after). With an error put
in on purpose each of these failed: the spring's damping 2% off in either branch, the acceleration's offset 3%
off, a stop that keeps the speed going into it, the neck's axis along the car the wrong way; the hit read against
the frame's seconds and not the tick's, the shake not squared, the roll the wrong way, the landing read at the last
frame of the flight, or straight down and not across the ground, the ground's facing the wrong way, a shake when
calm, the driver's setting applied to the shake's strength and so turning the picture by its square; the share
for the width by its square root, a narrower picture shaken more, and the width left out in the camera; the
bonnet's field of view left as built, and the cameras beside the road widened too; a pane 1 cm off, one face of glass instead of two, the screen left out of the
shell, the wipe 10 ms late, a wiper that clears nothing, a film of depth 0.012.

`npm run smoke` shows a run again with V, goes through its cameras, stops it, takes it back, runs it to its end and
leaves it; with `--ghost-shot` a small driver in the page steers a made-up gamepad over a 1.5 km stage to a best
time, and the run after it, and the page loaded again, have its ghost. Looked at in headless Chrome on 2026-12-08:
the cabin ahead, to the left and behind, the chase camera looking right and behind, a replay from the cabin and
from beside the road, and the ghost on the road ahead. The cabin's glass, on North Cut 300 m in: by day ahead, to
the left and behind (the view clear through each pane, a little darker than without it, and the band a faint
blue-green strip along the screen's top); at night, in fog, under a low sun and on the Moon straight ahead (the road clear in
each, the Moon's black sky black); on the Moon looking back into a low sun (the dust on the hatch glows round it);
in the rain (no streaks in the cabin; drops on the screen; the wiper in two places), and the drops against the
wiper's arc drawn out in the screen's axes at 31.7 s; and from behind the car, where its own rear glass shows once.
Not looked at: the glass in a replay from the cabin (it is drawn by the same code, with the replay's clock, which
stops with the replay, and so do the drops and the wiper), a real mouse. The user drove with these cameras on
2026-12-09, with a gamepad on an RTX 4090, in Chrome and Firefox (`docs/PLAN.md`): the next bend can be seen in time
in each; in the cockpit
the textures flash in brightness, and the drawn steering wheel moves fast near the centre.
