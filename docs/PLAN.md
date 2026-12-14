# Plan

What to do next, from the user's playtest of 2026-12-09. The user gave the feedback to set priorities, not as
requests for changes: each step starts when the user says so. "The plan's step" in the code and the notes is the older
plan of 2026-12-08 (see AGENTS.md).

Each step has a tag for what it touches:

- [look]: the picture, the menu or the sound. The reference and the best times stay as they are.
- [reference]: the driving stays, but the reference holds what changes (rival times, calls), so it is recorded
  again.
- [driving]: the reference is recorded again and `BEST_VERSION` goes up, so best times and ghosts start over.
- [tool]: a way to look at the driving, for testing. The reference and the best times stay as they are: a field that
  `physics.ts` writes for it leaves the arithmetic as it is (`npm run record -- --check`), and an option that changes
  how the car drives keeps no best time or ghost, as `?at` does.

## The playtest of 2026-12-09

The user drove with a gamepad on an RTX 4090, in Chrome and Firefox. The sound was judged by ear.

- Input: the gamepad is the main input. The keys work and are a fallback; a sim racing game is not played with keys.
  No steering wheel and pedals: the user has none to test with.
- Gamepad: the control feels fine and responds fast, maybe a little twitchy near the centre. In the cockpit camera
  the drawn steering wheel moves very fast near the centre.
- Frame rate: smooth on the RTX 4090.
- The Moon: out of control. That can be the point: a player finds out that racing on the Moon is hard. The user's
  ideas: a car made for the Moon, light and with less power; a course under a dome with air, where a wing or a fan
  gives downforce.
- Titan: somewhat dull, which is also the point. Idea: a dome with air.
- Mars: much less grip, and harder to turn. The dust is fine.
- Setup: maximum tyre grip looks always best, so why does the recommended setup not use it? The build (mass, power,
  grip) should be apart from the setup. The setup is for settings with trade-offs (gearing, springs, ride height);
  grip and power feel like a cheat menu. Ideally each world has its own tyres with their own properties, as rubber
  would not work on the Moon or Mars.
- Rivals: hard, but a good driver could beat them. The user finished about three sections against them and was
  about 20 s behind (the car, the stage and the rival are not remembered). The user wants more rivals, some of them
  easy to beat for an average player.
- Domes: the user found the dome courses only after being told of them. The choice of course needs to be clearer,
  with a picture of each course.
- Cameras: the next bend can be seen in time in each camera.
- Co-driver: a volume for the co-driver and one for the other sounds, or the other sounds lower while the co-driver
  speaks; a choice of when the calls come (early, normal, late).
- Sound: maybe silence in the chase camera (but for the co-driver), or what would be heard at the camera on that
  world. The electric car's sound is fine.
- HUD: the panel looks like a menu and hides part of the picture. In the user's screenshot it covers the top left,
  almost half the width, with the title and the keys' help shown while driving.
- World picker: needs a clear button to choose and confirm.
- Cockpit camera: the textures flash in brightness and look glitchy: a little in dry weather, more in rain.
- The land beside the road: a small step, like a cliff, where the road's edge meets the rest of the land. Seen about
  100 m into COL DESCENT, on the right. A second screenshot, from the bonnet camera off the road in a forest of
  spruce and birch, shows a long, straight step about a metre high, some metres from the road and along it, with
  the ground's texture stretched down its face.
- Earth in rain: some ground is much brighter and whiter than the rest (COL DESCENT).
- Damage: on COL DESCENT, in rain, with the electric car, one or two hits in the first 100 m gave body 100%, two
  flat front tyres, the steering and both front dampers.

## What the code says

- The drawn steering wheel turns 9 times the front wheels' angle (`STEERING_RATIO`, `src/render/car-view.ts`). That
  angle has the steering aid's correction in it (`src/sim/physics.ts`, `AID_PAD` 0.4), so the wheel moves when the
  aid corrects, also with the stick held still.
- The cabin is drawn with the land's material (`worldMaterial(world)` in `car-view.ts`). In rain that material makes
  what faces up wet and glossy, by how far it faces up in the world (`gl.ts`, `smoothstep(0.3, 0.8, n.y)`). The
  dashboard gets wetter or drier as the car pitches and rolls. A likely cause of the flashing in rain, and wrong in
  any case: a cabin is dry. The cabin flashes a little in dry weather too, so there is another cause, not yet found.
- Grip: maximum grip is always faster. But the pace knows the build, so the rivals drive with the same grip, and a
  best time with a build is kept apart. The menu shows the build on the setup's screen (`setupLines` in
  `src/game/menu.ts`), so it reads as a setting.
- Domes exist: crater-ring (2.6 km) and basalt-yard (2.2 km), with Earth's air at sea level under the world's
  gravity (`underDome`), where the wing works.
- Titan's air is about four times as dense as Earth's. A wing's downforce over the car's weight is 4.5 times Earth's
  there (`docs/notes/driving.md`). A dome would put thinner air in its place. The pace does not know the wing, so the
  autopilot and the rivals do not use its grip.
- The Moon: with no air, neither a wing nor a fan gives downforce (a fan pumps air). A lighter car does not corner
  faster: the most a tyre can turn a car is its grip times the gravity, whatever the mass. Less power makes a car
  easier to hold, not quicker in a corner. Reasoning, not measured.
- Rivals: seven, from 1.06 to 1.52 times the pace's time (`base` 0.95 to 1.36, times `PAR` 1.12, in
  `src/game/rivals.ts`). The user was about 20 s behind after about three sections, so the field has no one an
  average player beats.
- Calls: the race calls a note when it is speed × 3.3 s + 28 m ahead, from 45 to 175 m (`lead` in
  `src/game/race.ts`). The reference holds the notes, so an option must keep this as its default. The browser's
  speech does not go through the WebAudio graph, so a compressor cannot hear it; the other sounds can be lowered
  between the utterance's start and end.
- Sound: what is heard is what the driver hears (`voicesOf(car, env)` has no camera). Silence or the sound at the
  camera is new work.
- The road's edge: the road is a ribbon 9 m to each side of its centre line (`RIB` in `src/sim/stage.ts`), whose
  height comes to the land's at its edge. The land's mesh is drawn 1 m lower where it is less than `RIB` + 1 m from
  the road (`src/render/stage-mesh.ts`, `y - 1`), so that it stays under the ribbon. The sim's ground off the ribbon
  is the land's height without that metre (`gridH`). So the step is likely in the picture only, and its face takes
  the ground's texture from above (`x / 4, z / 4`), which stretches it. Read from the code; not looked at yet.
- Wet ground: in rain, what faces up is a third darker and has water's gloss. At a low angle the gloss reflects the
  bright overcast sky, and how wet a surface is depends on its slope. That may give the patches. Not looked at yet.

## Next steps, in order

1. A HUD for driving [look]. Done on 2026-12-10: the minimal mockup, with the clock, the split, the car's state and
   a warning in its style; the help before GO and while paused, with the gamepad's buttons once a gamepad drives
   (`docs/notes/hud.md`). To judge in play.
2. The cockpit's flashing [look]. First keep the cabin dry in rain; then find what flashes in dry weather.
3. The co-driver [look]. A volume for the co-driver and one for the rest; the rest lower while the co-driver speaks;
   the calls early, normal or late, with normal as now.
4. The menu [look]. The build (mass, power, grip) moves from the setup to the car, as a car of the driver's own. A
   clear button to choose a world. A clearer choice of course, with a picture of each, so that the domes are found.
   The game can take the pictures itself (`tools/shot.mjs` with `?at=`); `out/mockups` has world-picker cards.
   Done on 2026-12-11 with the menu around the racing (`docs/notes/menu.md`): the build is a screen under the cars,
   the world's card has a button, and a stage's card has a picture that `tools/pictures.mjs` takes.
5. The road's edge and the wet ground [look]. Look at both at COL DESCENT, then decide. If the sim's ground has the
   step too, it is [driving].
6. Damage [driving, if changed]. Find how fast the hits at the start of COL DESCENT were and what each did, and
   decide whether damage is too harsh.
7. Rivals [reference]. More of them, some easy to beat for an average player.
8. The steering wheel [look]. Draw it from the stick, not from the front wheels.

## Tools for testing the handling, in order

Added on 2026-12-10, at the user's request, from options suggested for debugging the handling and the physics. 9 and
10 are for the gamepad's twitch near the centre and for step 8; 11 is for step 6; 13 is for the grip on Mars, the Moon
and Titan; 14 is for step 7. What each would read was read from the code on 2026-12-10.

9. The steering chain [tool]. Four bars on the HUD, in a mode for testing: the stick as it is held; after the dead
   zone and the curve (`DEAD_ZONE` 0.1 and `CURVE` 1.6 in `src/input/pad.ts`); the steering after its smoothing
   (`car.steer`); and the front wheels' angle (`car.steerAngle`), which has the steering aid's correction in it
   (`AID_PAD` 0.4, `AID_KEYS` 0.85 in `physics.ts`). The aid's own correction is a local of the step (`ang +=` where
   `opt.aids` is read): to show it, the step writes it to a field of the car. Done on 2026-12-10: the testing mode
   (`?debug`, or T), with the aid and the drawn wheel as bars too (`docs/notes/testing.md`). To judge with a gamepad.
10. Options to switch things off [tool]. Keys of the address: `?aids=0`, `?aid=0.2` (the aid's share in place of
   `AID_PAD`), `?curve=1` (no curve after the dead zone). The page always drives with the aids (`{ aids: true }` in
   `src/main.ts`), and so does `tools/drive.ts`; only the reference has a race without them (`keys-no-aids`). A number
   that becomes an option is read in the same place of the same expression, so that the reference holds. Done on
   2026-12-10, and `--aids 0`, `--aid` in `tools/drive.ts` (`docs/notes/testing.md`).
11. A log of the hits [tool]. A hit (`CarEvent` in `physics.ts`) holds only its speed (`v`). Add what each hit broke
   and where it was, and list them after the stage ("12 m/s at 84 m: body +31%, flat FL, steering"). It answers step
   6's question of what the hits at the start of COL DESCENT did. Done on 2026-12-10: in the testing mode, in
   `window.hairpin.hits()` and in `tools/drive.ts --hits`. Found while trying it, in the drive tool's own columns of
   the top speed and the hottest tyre: the electric car on COL DESCENT in rain, by the keys' driver at 1.15 of the
   pace, reached 782.5 m/s and a tyre at 12,611 °C, on the commit before these tools too: the simulation blows up
   there (`docs/notes/testing.md`). Fixed on 2026-12-10, a [driving] change of its own: a wheel was taken to meet
   the ground 25 m into it (`docs/notes/driving.md`, "A wheel that met the ground far off"); and since the same day
   (v8) a wheel meets the ground where its line first comes into it, everywhere ("Where a wheel meets the ground").
12. A telemetry mode of the HUD [tool], behind a key or `?debug`. For each wheel: its load, its slip as a friction
   circle (`slipX` along and `slipY` across, each over the slip at the tyre's peak; `slip`, their length, is 1 at the
   peak, where the force is greatest), its suspension's travel
   (`comp`) and its tyre's temperature. For the car: the speed, the yaw rate, the rpm and the gear. The record of a run
   keeps each wheel's `comp`, `angle`, `load`, `slip`, `slipX` and `slipY` (`src/game/replay.ts`), so a replay can
   show the same and be scrubbed to the moment a spin starts. Done on 2026-12-10, in the testing mode of step 9; the
   record keeps the yaw rate too, and not the tyres' heat (`docs/notes/testing.md`).
13. The forces inside the step [tool]. The tyres' forces (`Fl`, `Fs`), the grip's limit (`fmax`), the downforce and
   the drag (`down`, `kd`) and the wing's lift are locals of the step in `physics.ts`. Written to fields of the car,
   the telemetry can show the grip's limit against the weight on each wheel, which makes "less grip on Mars" a number.
   Done on 2026-12-10 (`docs/notes/testing.md`). Not measured yet: the same car on Earth and on Mars over a stage.
14. The speed against the reference speeds [tool]. The car's speed beside `race.pace.vref` at the same place along the
   stage, as a line on the HUD or a chart after the stage: where a driver loses time to the pace, and so to the
   rivals. The page gives the car to the tools (`window.hairpin.car()`) but not the race. Done on 2026-12-10: the
   pace's speed beside the car's, and after the stage and in a replay a chart with the time lost
   (`docs/notes/testing.md`); the page gives the race too.
15. Slow motion while driving [tool]. `?slow=0.25`, and a key that goes on one tick (1/60 s, `STEP`) while paused. A
   replay can already run at a quarter of the speed. Done on 2026-12-10: the key is the full stop
   (`docs/notes/testing.md`).
16. A trace of a run as a file [tool]. In Node, `tools/drive.ts --trace out/run.csv`: chosen fields of one race at each
   tick (it keeps only the most, the least and the totals now). In the page, the record of a run as a file. Both hold
   the car's states, never its inputs: inputs replayed on another engine end kilometres away (AGENTS.md:
   Determinism). Two traces, from before and after a change, drawn together, show what the change did to the handling.
   Done on 2026-12-10: in the page, L in the testing mode (`docs/notes/testing.md`); nothing draws two traces yet.

## The playtest of 2026-12-11

Requests, not only priorities: each is done in turn, one commit each, in this order (the first is a bug).

A. Paused or in the background, the page kept a processor busy [look]. Done on 2026-12-11: the frame drew the whole
   scene at the display's rate while nothing moved. A picture that would come out as the last did is not drawn again
   (`draw` in `src/main.ts`: paused, behind a screen over a run, a replay that is stopped), and behind the menu the
   camera stops going round the car while the window is not the one in use. The smoke counts the pictures drawn while
   paused (`window.hairpin.draws()`): none in 0.6 s. Since the same day the parked car after the result stands
   still, and a replay that plays stops, while the window is not the one in use (`leave`, `away`). Measured in
   headless Chrome, which draws in software on every core, over 20 s (`tools/shot.mjs --busy`): driving, 979% of a
   processor; paused before the fix, 989%; paused now, 15%; the menu with the window in use, 989%, and not in use,
   15%. Not measured: the user's Chrome with a graphics card, and the page hidden after the result (not reached in
   headless Chrome in the time given). The audio is suspended while paused, as before (`state` in
   `src/audio/sound.ts`).
B. The controller's rumble [look]. Done on 2026-12-11: a kick for a hit or a landing, a buzz for the ground under the
   tyres and for tyres past their peak; a setting on the hub (`docs/notes/picture-and-sound.md`, The controller's
   rumble). Not felt on a real gamepad yet: to judge in play.
C. Assists in more detail: the strength of each (the brakes' anti-lock, the wheelspin's limit, the steering aid), set
   in a menu while driving, as a driver sets them in a real car. Done on 2026-12-11: Off, Low, Standard and High for
   each, on a screen of the hub that is there over a paused run; Standard drives as before, so the reference and the
   best times stay (`docs/notes/game.md`, The driver's aids at their levels). To judge in play.
D. Anti-lag for the turbo: to choose, with it or without. Done on 2026-12-11: a switch on the Assists screen for the
   car with a turbo, off as built; the boost is held through a lift, the engine brakes less, and it bangs
   (`docs/notes/driving.md`, Anti-lag). Off, the car drives as before. To judge in play and by ear.
E. Shorter versions of the stages, for the busy driver. Done on 2026-12-11: a sprint of each stage of 4 km or more,
   its first third on the same road, chosen with Length on the Stage screen, with best times of its own
   (`docs/notes/stages.md`, Sprints).
F. Test tracks (0 to 100 km/h on each surface, a jump, a place to roam) and a lab (a car's settings, and parts of the
   physics on and off, for testing). Done on 2026-12-11: a straight, jumps and open ground at the foot of the stages,
   each on tarmac, gravel or snow, where the page says what the car did as figures; and the hub's Lab, with damage,
   heat, the air on the body and the turbo's lag each on a switch (`docs/notes/testing.md`: The test tracks, The
   figures of a run, The lab). A run in the lab keeps no best time; the straight and the jumps keep theirs.
G. More varied rallies: some that make the most of the differences between stages, worlds and weathers, some with a
   theme. Done on 2026-12-11: a rally's stage can fix its world, weather, hour, direction and length, and six rallies
   are made of that: FIVE WORLDS, UNDER GLASS, ALL WEATHERS, SPRINT CUP, THERE AND BACK, TARMAC NIGHTS
   (`docs/notes/game.md`, Rallies whose stages fix their own world and weather).
H. (Done on 2026-12-11 for the picture: gravel drawn as loose stones with swept lanes, and the wheels' marks on the ground; the sound left as it is: `docs/notes/picture-and-sound.md`, The look of loose ground, and the wheels' marks.) The look and the sound of grip [look]: the gravel on Earth drives well but looks like a packed, flat road with
   good grip, when it is loose gravel and sand over a base; the physics is fine. The picture, the dust and the sound
   should say what the surface is and when the car's grip goes. Tyre tracks.
I. A driving school, on the stages that are there where it can be. Done on 2026-12-11 as a first set of seven
   lessons on the test tracks and three stages' sprints, each with a bar (`docs/notes/game.md`, The driving school).

## The playtest of 2026-12-12

Requests from the user's play of 2026-12-12, with two screenshots (a step a metre high beside a gravel road in the
forest, its face's texture stretched down it; a tarmac road with dark round patches down its middle and drawn
loops on it). Done in turn, one commit each.

J. "Loop" in a rally is not clear [look]. The user chose "section" on 2026-12-12: the page says "6 stages in 2
   sections", "Start section 1"; the code keeps `loops` (`docs/notes/game.md`). Done on 2026-12-12.
K. Tarmac: dark circles repeat down the middle of the road, and its drawn shapes (closed squiggles) could look more
   like a road [look]. Done on 2026-12-12: the discs were a "repair" in every 6.4 m tile and the loops the level line
   of a noise; now a road's cracks along the seam and the edges (`docs/notes/picture-and-sound.md`).
L. The step beside the road, with its texture stretched down its face (step 5 of the plan above) [look]. Done on
   2026-12-12: the land near the road is sunk less towards the ribbon's edge, and not past it; the step went from a
   median of 0.6 m to 0.06 m (`docs/notes/picture-and-sound.md`, The road's edge). The wet ground of step 5 is not done.
M. The chase camera springs too much on Titan, and is fine on the Moon and Mars [look]. The user said on 2026-12-12
   that it was the world of high gravity (LHS 1140 b), not Titan: on Titan it was measured to move no more than on the
   others, and mostly less. Done on 2026-12-12: the arm swung half as far again on LHS 1140 b as on Earth, moved by
   the car's harder accelerations there; above Earth's gravity it now takes them as a share of the world's g, and
   Earth, Mars and the Moon are as they were (`docs/notes/cameras-replays-ghosts.md`, The arm).
N. The HUD: a round rev counter; lamps that light while the anti-lock brakes or the traction control act; a boost
   gauge that shows the turbo's lag (real cars have one); the damage as warning lamps or a car drawn in lines with
   its parts coloured by their damage [look; the step writes fields for the lamps that it does not read]. Done on
   2026-12-12: all four, round the speed (`docs/notes/hud.md`); the reference holds and the races of the electric and
   the rear-wheel-drive cars in `tools/drive.ts` are the same to the last digit.
O. Anti-lag's bangs, seen and heard [look]. They were heard since 2026-12-11, with anti-lag on (off as built). Done on
   2026-12-12: the race says each bang as an event, which the sound strikes and the picture shows as a flame at the
   pipe (`docs/notes/picture-and-sound.md`, Anti-lag's flame).
P. Water splashes [look]. Done on 2026-12-12 as spray in the rain from every road (`picture-and-sound.md`, after the
   dust). Puddles and fords that slow the car are not done: a change to the driving, to be asked for.
Q. A practice mode: no goals, to drive and practise the stages with different setups. Done on 2026-12-12: a home
   tile and a mode of what is driven; no best, ghost, rivals or result; the setup changed from the pause, taken where
   the car is (`docs/notes/game.md`, Practice).
R. Off the road on Earth it is very hard to pick up speed. Measured on 2026-12-12 on the straight with its road
   made Earth's ground off the road (grass: grip 0.55, rolling resistance 0.07, and a drag of 45 N per m/s per
   wheel, `GROUND` in `src/sim/stage.ts`), full throttle with the aids: the rear-wheel-drive car tops out at 33 km/h,
   the front-wheel-drive at 43, the four-wheel-drive at 85 and the electric at 101 (on the gravel road: 0–100 km/h in
   7.9, 8.8, 5.5 and 4.4 s). The drag, which grows with the speed, holds a car with two driven wheels to a crawl,
   which real cars on grass are not (cars race on grass at well over 80 km/h). The user chose to fix it
   [driving]. Done on 2026-12-12: grass has no drag, only the rolling resistance (`docs/notes/driving.md`, Grass);
   `BEST_VERSION` v11.
S. Anti-lag too effective: off the throttle, bangs with no end and a boost that never moved. Done on 2026-12-12: it
   holds the boost for 3 s at most after a lift, armed by the throttle over a half, as real ECUs limit it
   (`docs/notes/driving.md`, Anti-lag); `BEST_VERSION` v12. A dip of the boost with each bang, which the user asked
   about, is not done: nothing found says that a real one dips.
T. The rumble too heavy and not specific: under the Moon's dome the controller buzzed all through the stage, coasting
   on tarmac. Done on 2026-12-12: the road gives no texture now, only the verge and the ground off it; a slide, a
   spin, a shift and a blow as before (`docs/notes/picture-and-sound.md`, The controller's rumble).
U. Off the road under the Moon's dome it is hard to pass 5 to 10 km/h. Found: the dome's floor looked like regolith
   and drove as Earth's grass, and on the Moon's gravity grip is a sixth of Earth's. Done on 2026-12-12, at the user's
   word: under a dome the ground off the road is the world's soil; Titan's soil a damp sandy loam within what Huygens
   met; the drag of deep ground goes with the gravity; on a soil the tyre's rolling resistance is not counted twice
   (`docs/notes/driving.md`, Off the road under a dome); `BEST_VERSION` v13. The wheels seen sinking: the wheels were
   drawn sunk as far as the physics sinks them, a few cm; the marks lay under the land on a soil, and now lie over
   the rut, as dark as it is deep (`docs/notes/picture-and-sound.md`, Ruts in a soil).

## More in the scenery (2026-12-14)

The user asked on 2026-12-14 for more varied stages and more objects: houses, fences, spectators and the other things
seen beside a rally stage. No refactor is needed. The game draws with three.js already. Its scenery is placed by
`buildScenery` (`src/sim/world.ts`, in Node, from the stage's seed), built as models in code (`src/render/models.ts`),
and drawn once per kind for each 80 m chunk with instancing (`src/render/stage-view.ts`), through the world's shader.
The user's choices on 2026-12-14:

- The other worlds (the Moon, Mars, Titan, LHS 1140 b) stay mostly barren for now: a few objects, and zones of their
  own land where that can be done.
- A car that is about to hit a spectator is put back on the road before it does, with a penalty.
- Models are written in code first. Blender is only for a model too fiddly for code. Such a model is converted to the
  game's mesh (`MeshData`) by a tool in `tools/` at build time, each material to a texture layer. It is not loaded as
  glTF, whose materials would miss each world's light, its fog and the sway.

What each step must keep:

- A new kind is an `InstanceKind` (`src/sim/stage.ts`), a `build…()` in `models.ts`, a placement in `world.ts`, and a
  distance to draw it to in `stage-view.ts`: a house to 2.5 km (`DRAW_DIST`), people to 150 m (`NEAR`), as the ferns
  are. Each kind costs one draw per chunk. Each new texture (wood, plaster, a roof, cloth) is one more layer of the
  array texture (`L` in `theme.ts`, drawn in `textures.ts`).
- Its own random numbers, as `partsScenery` has them. `buildScenery` draws all its numbers from one stream, so one more
  draw there moves every tree, rock and obstacle after it. With nothing placed where the reference's cars drive, the
  reference holds (`npm run record -- --check`).
- Facing the road. `put` turns every instance at random; fences, houses, signs and people take their turn from the
  road's direction.
- The car hits circles only (`collideObstacles` in `physics.ts`). A post or a pole is one circle, as a bridge's
  parapet is a stone every metre. A wall or a house needs a box or a segment, which is new physics.
- Whatever a car can hit alters the stage, so `BEST_VERSION` goes up with each step that adds such a thing.
- A clearing for a farm or a village dries the road through it (`shadeOf` counts the spruces and birches within 12 m
  of the road), so the grip there changes.

Done in turn, one commit each, when the user says so.

V. Things beside the road, on Earth and under the domes [driving: `BEST_VERSION` up; the reference should hold].
   Fences of posts and rails along fields, poles for wires along the road, signs (chevrons on the outside of a tight
   corner, posts for the kilometres), and a banner over the start and the finish. A post or a pole stops a car as a
   tree does; the rails between posts are not hit (the posts are). On snow, marker poles at the road's edges, as
   roads in the snow have them (from memory: look it up).
W. Spectators, on Earth and under the domes [driving: a new reason for a reset; `BEST_VERSION` up]. Groups where people
   stand at a rally: above hairpins and on their inside, at jumps, junctions and crests, at the start and the finish,
   behind tape on stakes. Figures of a few dozen triangles, standing or sitting, each with a tint for its clothes.
   They turn to watch the car, in the vertex shader as the trees sway (the car's place as a uniform). Round each
   group is a ring, a metre or two wider than the group, that the car may not enter. A car that would be inside it
   at the next tick is put back on the road as a reset puts it (`reset` in `src/game/race.ts`: on the road, 2 m
   behind where it is, at a standstill), with a penalty and a reason `'spectator'` that the page says. The people are
   never hit and never drawn hit. The ring is part of the stage (`world.ts`) and the check is in the race, so it runs
   in Node and `tools/drive.ts` counts the resets. A reset costs one penalty whatever its reason now
   (`RESET_PENALTY` in `race.ts`, which `main.ts` says), so the race and the page must take the penalty of each
   reason. No one stands outside on the other worlds: none has air to breathe.
X. Zones along a stage [driving: `BEST_VERSION` up; the reference recorded again if the three of `STAGES` change]. A
   stage as a run of zones along its road, each of which says what stands there and how thickly: forest, as the
   stages are now; farmland, with fields, fences, a farm (a house, a barn, sheds) and few trees; a village, with houses
   and stone walls near the road and a crowd; open moor. A house and a wall need an obstacle that is not a circle (a
   box or a segment in `collideObstacles`), which is new physics. The zones are in the stage's definition (a list along
   the road, as a surface's patches are), with a default from the seed. The stage of the day draws its own
   (`daily.ts`), and a stage of the driver's own gets a setting for them (`own.ts`, beside `trees`).
Y. The other worlds [look; driving where a thing can be hit]. Mostly barren, as the user chose. A few objects: marker
   poles at the road's edges, a lander, a habitat or a parked rover by the start, a mast, solar panels. Each is looked
   up in what real or planned bases have before it goes in. Zones of the land itself where the world has them, from
   what is known of each world: fields of boulders and smooth ground; on the Moon, ground with more craters and with
   fewer. Under a dome, a colony's buildings and people, as in V to X.
Z. Things that give way [driving]: hay bales on the outside of corners and in front of what a car would hit, as
   rallies place them; rails, tape and small signs. A car pushes them and slows, and they move or fall. That is an
   obstacle with a mass and a state, which is new physics, and the replay must record where each one went. Only if
   the user wants it once V to Y are seen.

## Decisions for the user

- The driving school's lessons, words and bars: a first set was chosen without the user (2026-12-11).
- The sound of the ground and of grip (H): left as it is; what should be heard is the user's to say.
- Best times with other assist levels than Standard: decided by the user on 2026-12-11: one best time whatever the
  aids, which says the aids it was set with (done: `docs/notes/game.md`).
- A car made for the Moon.
- Tyres made for each world, with their own grip, wear and temperature. The Apollo rover had wire-mesh wheels (from
  memory: look it up before it goes into the code).
- Fans under the domes.
- What the chase camera hears: the driver's sound as now, silence, or the sound at the camera on that world (none in
  vacuum).
- The penalty for a car about to hit a crowd (W). A reset costs 5 s now.
- Things that give way (Z): wanted or not, once V to Y are seen.

## Still to test

- A weak graphics card (the RTX 4090 is the easiest case).
- Night and fog.
- A new player's first minutes, from the page to the first stage.
- Getting stuck: R, flat tyres, damage.
- Safari.
- A phone: the menu has not been tried with a finger, and there are no touch controls to drive.
