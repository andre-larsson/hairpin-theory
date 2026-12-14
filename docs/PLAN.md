# Plan

What is left to do, the user's choices about it, and what was done. The steps come from the user's playtests of
2026-12-09, 2026-12-11 and 2026-12-12 and the request of 2026-12-14. Each step starts when the user says so and is a
commit of its own. The steps keep their labels (the numbers 1 to 16, the letters A to Z, and then AA, AB and on), because the code and the
notes name them ("step 9 of `docs/PLAN.md`", "`docs/PLAN.md`, D"). "The plan's step" in the code and the notes is
the older plan of 2026-12-08 (see AGENTS.md).

Each step has a tag for what it touches:

- [look]: the picture, the menu or the sound. The reference and the best times stay as they are.
- [reference]: the driving stays, but the reference holds what changes (rival times, calls), so it is recorded
  again.
- [driving]: the reference is recorded again and `BEST_VERSION` goes up, so best times and ghosts start over.
- [tool]: a way to look at the driving, for testing. The reference and the best times stay as they are: a field that
  `physics.ts` writes for it leaves the arithmetic as it is (`npm run record -- --check`), and an option that changes
  how the car drives keeps no best time or ghost, as `?at` does.

## Open

### More in the scenery (asked for on 2026-12-14)

The user asked for more varied stages and more objects: houses, fences, spectators and the other things seen beside
a rally stage. No refactor is needed. The game draws with three.js already. Its scenery is placed by `buildScenery`
(`src/sim/world.ts`, in Node, from the stage's seed), built as models in code (`src/render/models.ts`), and drawn
once per kind for each 80 m chunk with instancing (`src/render/stage-view.ts`), through the world's shader.

The user's choices on 2026-12-14:

- The other worlds (the Moon, Mars, Titan, LHS 1140 b) stay mostly barren for now: a few objects, and zones of their
  own land where that can be done.
- A car that is about to hit a spectator is put back on the road before it does, with a penalty of 15 s.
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

- **Z.** Things that give way [driving]: hay bales on the outside of corners and in front of what a car would hit, as
  rallies place them; rails, tape and small signs. A car pushes them and slows, and they move or fall. That is an
  obstacle with a mass and a state, which is new physics, and the replay must record where each one went. Only if the
  user wants it once V to Y are seen.

### For later (asked for on 2026-12-14)

The user asked for these to be put in the plan, to be done later. None is started.

- **AL.** Rally cars made for each world [driving]: for example rally rovers for Mars, the Moon and maybe Titan, and a
  special rally car for high gravity. The user wrote "high-gravity Titan" and said on 2026-12-14 that LHS 1140 b
  (1.87 g) was meant; Titan's gravity is 1.35 m/s², less than the Moon's. Titan's thick air is its own case, and
  whether it gets a rover is still open. Each car is a `Vehicle` of its own
  (`cars-and-worlds.md`), with numbers looked up where a real rover or car has them.
- **AM.** The lab as a game mode of its own [tool]: a track or a scenario where the driver drives and changes every
  setting while driving (the car, the world, the setup and the parts of the physics that the lab switches), and sees
  what each does at once; with tests such as 0 to 100 km/h and braking. A way to try cars, worlds and setups quickly.
  Today the lab is a screen of switches (`testing.md`, The lab) and the test tracks are apart from it (`testing.md`,
  The test tracks).
- **AN.** Two of the lab's switches renamed [look]: "Air on the body" to "Aerodynamics", on or off; "Turbo lag" to
  "Simulate boost pressure".
- **AP.** Anti-lag moved from Assists to Setup [look]: it is a strategy of the engine, not an aid to the driver. Today
  it is one of the page's settings (`prefs.antilag`), on the Assists screen under Turbo, and the driver switches it
  while driving with 4 or the d-pad (`driving.md`, Anti-lag; `menu.md`). In the setup it is part of the choice: a key
  of the address, and a row of the setup's screen for a car with a turbo. To decide when it starts: whether a best
  time with it on is kept apart, as one with another setup is (`carKey` in `choice.ts`), where today there is one
  whatever the aids and its card says "Anti-lag" under Set with (C); whether the recommended setup for a world turns it
  on; and whether the driver can still switch it while driving. A real rally car's driver chooses a stage map or a road
  map for the engine from the cockpit, with no mechanic (the Peugeot 208 T16's user guide of 2015, pages 5, 8 and 13,
  read on ManualsLib on 2026-12-14). The guide does not say whether the stage map has the anti-lag.
- "Maybe change track", in the request of 2026-12-14: what to change was not said, and the user chose to leave it
  for now.

## Decisions for the user

- Things that give way (Z): wanted or not, once V to Y are seen. Since V a fence's post stops a car as a tree does,
  where a real one would break: on NORTH CUT the driver with keys ran wide onto a field and hit one at 100 km/h. Since
  X the fields have fences all along, and they are what a wild driver meets most: on MILL RACE the electric car with
  keys struck 29 posts along the fields, 6 village walls and 34 other things.
- The fields of boulders on the other worlds (Y): how many and how big is chosen. On the Moon a field has 20 times the
  land's boulders, up to 4.3 m across, from 1.9 m and their radius beyond the road's edge. The autopilot never meets
  them; a driver who runs wide does: with keys, MILL RACE went from 1 hit to 4 on the Moon and from none to 3, with a
  flat tyre, on Mars. Fewer or smaller is a [driving] change.
- Marker poles along the road on the other worlds (Y): left out, as the user asked for little there; they would be in
  some ninety of the menu's pictures and the trailer.
- Obstacles with a height: no tree, post or wall has one, so a car thrown over a fence's post is stopped by it, and
  none jumps a stone wall 0.9 m high (`driving.md`, Walls). Giving each a top changes the driving.
- Zones on the three of `STAGES` (NORTH CUT, FROST LINE, RIDGE ROAD): they are forest all along so that the reference
  holds; with zones, it is recorded again.
- A car made for the Moon: the user's idea of 2026-12-09, light and with less power. With no air, neither a wing nor
  a fan gives downforce (a fan pumps air). A lighter car does not corner faster: the most a tyre can turn a car is its
  grip times the gravity, whatever the mass. Less power makes a car easier to hold, not quicker in a corner.
  Reasoning, not measured.
- Tyres made for each world, with their own grip, wear and temperature. The Apollo rover had wire-mesh wheels (from
  memory: look it up before it goes into the code).
- Fans under the domes. Under a dome the air is Earth's at sea level, under the world's gravity (`underDome`), where
  the wing works. The pace does not know the wing, so the autopilot and the rivals do not use its grip. On Titan,
  whose air is about four times as dense as Earth's, a wing's downforce over the car's weight is 4.5 times Earth's
  (`driving.md`); a dome there would put thinner air in its place.
- What the chase camera hears: the driver's sound as now, silence, or the sound at the camera on that world (none in
  vacuum). What is heard now is what the driver hears (`voicesOf(car, env)` has no camera).
- The sound of the ground and of grip (H): left as it is; what should be heard is the user's to say.
- The driving school's lessons, words and bars: a first set was chosen without the user (2026-12-11).
- Damage (6): a hit adds (v − 2.5 m/s) × 3.5% to the body, at most 50%, and within 0.6 m of a wheel a hit above
  6 m/s (22 km/h) flattens its tyre, so a hit at 55 km/h leaves a car as the user found it. That is about what a real
  car would take; gentler damage would be a choice for the game, a [driving] change.

## Still to test

- To judge in play: the HUD (1), the steering chain with a gamepad (9), the rumble on a real gamepad (B), the aids'
  levels (C), anti-lag by ear (D).
- A weak graphics card (the RTX 4090 is the easiest case).
- Night and fog.
- A new player's first minutes, from the page to the first stage.
- Getting stuck: R, flat tyres, damage.
- Safari.
- A phone: the menu has not been tried with a finger, and there are no touch controls to drive.

## Done

What was found and measured in each is in the note named.

### The second request of 2026-12-14

- **AA to AE.** A simpler menu [look], 2026-12-14: no car of the driver's own, the four as built (AA); Free drive is
  Time trial (AB); the back button at the upper left (AC); nothing that can be pressed moves as a value changes, and
  larger arrows (AD); the field of view as 40° to 80° (AE) (`menu.md`, A simpler menu).
- **AF.** A reset costs 10 s, where it cost 5 [driving], 2026-12-14: `RESET_PENALTY`; a spectator's 15 s as it was.
  The reference recorded again: only the trouble race's penalties, splits and result moved, by 5 s a reset, and the
  car drove as it did; v19.
- **AG.** Less shake on landings [look], 2026-12-14: a landing shakes by 0.6 × (1 − e^(−v / 1.5 m/s)) and its
  bottoming out is no hit, so the large ones turn the picture by a third of the angles at most, where they turned it
  fully (`cameras-replays-ghosts.md`, Less shake on landings).
- **AH.** Signs at the splits where there is no air [look], 2026-12-14: on the Moon (not under its domes) and on a
  world of the driver's own with no air, a small sign on a post on each side of the road in place of the arch, in the
  picture only (`stages.md`, The splits' arches).
- **AI.** The domes' glass clear [look], 2026-12-14: the world's light, sky and sun through it (the Moon's black sky,
  Titan's orange one), a footing, a frame of rings and ribs, and the land outside drawn; the ten dome pictures taken
  again (`stages.md`, Courses under a dome).
- **AJ.** LHS 1140 b's courses on snowy islands at the icy edge of its ocean [driving], 2026-12-14, as the user
  chose: the star 79.6° up, the air at 267 K and 1.26255 kg/m³ (NIST), the ground snow still; v20
  (`cars-and-worlds.md`, The islands at the ocean's edge).
- **AJ, the look.** LHS 1140 b's sea and life [look], 2026-12-14: the sea round the islands to the horizon, with
  floes and other islands, and dark mats, cushions and fronds by the road; the races as they were
  (`cars-and-worlds.md`, The sea and the life).
- **AO.** The menu's rows, pointer and words [look], 2026-12-14, after a review that the user asked for: a row only
  where there is something to choose (a rally fixes its worlds, weather and hours, and its screen is its briefing;
  nothing is struck); the pointer over a row shows its card and a click chooses, a finger's first tap goes to a row;
  a world's card tells what the world is, and no text tells of how the game was made (`menu.md`, A row for each
  thing to choose, the pointer and the words; `menu-atlas.md`, What a world's card tells). The lab is a row of
  Practice until AM.
- **AK.** The driving school [look], 2026-12-14: a screen with each lesson's instructions before it starts; the first
  lesson a quarter mile (0.40 km) in 14.5 s, the second a stop in a box before the finish within 33 s (`game.md`, A
  screen for each lesson, the quarter mile and the box).

### The scenery, asked for on 2026-12-14

- **V.** Things beside the road [driving], 2026-12-14: posts for the kilometres and chevrons on tight corners, on
  Earth and under the domes; poles with wires and fences along fields on Earth; marker poles on snow. Each post and
  pole stops a car as a tree does (the poles in snow bend); the reference's races held, its obstacles grew; v14
  (`stages.md`, Things beside the road). A fence's post stops a car that runs wide onto a field, where a real one
  would break: that waits on Z. The banner over the start and the finish was there already (the gates).
- **W.** Spectators [driving], 2026-12-14: groups on the inside of every hairpin, by crests, junctions, the start and the
  finish, on Earth and under the domes, figures that turn to watch the car, in colours of their own. A ring 1.5 m
  wider than each group, 3 m clear of the road, that a car is put back from with 15 s, the reason said on the page;
  the reference held; v15 (`stages.md`, Spectators).
- **X, farms** [look], 2026-12-14: a house, a barn and a shed or two round a yard, in the forest's clearings, 70 to
  110 m from the road and none nearer than 45 m, so that no car reaches them and they are no obstacle; painted by
  their tint; on Earth's land where things grow, 1 to 4 farms a course. The spectators' shadows now turn with them
  (`stages.md`, Farms).
- **X, walls** [physics, no race changed], 2026-12-14: an obstacle that is not a circle, a segment with a thickness
  that the car meets with its three circles, the blow the obstacles' own; the reference held (`driving.md`, Walls).
- **X, zones** [driving], 2026-12-14: a stage as a run of zones along its road, forest, fields, a village and open
  moor, listed in its definition or drawn from its seed. Fewer trees out of the forest (the forest's own, where they
  were); fences along the fields and farms in them; villages of houses facing the road and stone walls with gates,
  both walls that stop a car, and a crowd on each village's square. On COL DESCENT, MILL RACE and SWITCHBACKS, the
  stages of the day, and a stage of the driver's own with its new Villages step; the three of `STAGES` stay forest,
  so the reference held; v17 (`stages.md`, Zones and villages).
- **Y, camps** [look], 2026-12-14: by the start of every course on the Moon, Mars, Titan and LHS 1140 b a camp of
  what such a world has or is planned to have, at its size (looked up: a lander of the lunar module's class, a
  habitat of the Foundation Surface Habitat's size, rovers of the Apollo rover's and Perseverance's, a lander that
  flies of Dragonfly's; arrays and a mast chosen), and under each dome a colony's habitats; 45 m and more from the
  road, so no race changed (`stages.md`, Camps and colonies).
- **Y, the land's zones** [driving], 2026-12-14: a stage on the Moon, Mars, Titan or LHS 1140 b as a run of zones of
  its land, plain, strewn and smooth: fields of boulders that stop a car (on the Moon 20 times the land's), smooth
  ground with a tenth of them and, on the Moon and Mars, fewer craters. The autopilot's races were as they were; the
  driver with keys met the fields on MILL RACE and NORTH CUT. v18 (`stages.md`, The land's zones on other worlds).

### From the playtest of 2026-12-09

- **1.** A HUD for driving [look], 2026-12-10: the clock, the split, the car's state and a warning; the help before GO
  and while paused, with the gamepad's buttons once a gamepad drives (`hud.md`).
- **2.** The cockpit's flashing [look], 2026-12-14: in rain, spray beside the driver's head was drawn in front of the
  cabin (now pushed out past the glass) and the cabin got wet as the car pitched (now dry); in dry weather, the
  body's sun shadow came and went on the cabin by a texel (now lit by the sky alone). Measured on pictures one after
  another in headless Chrome (`cameras-replays-ghosts.md`, The cabin's flashing). Not seen on the user's card yet.
- **3.** The co-driver [look], 2026-12-14: in the options, a level for the co-driver and one for the other sounds,
  how far the other sounds go down while a call is said (by half as the page starts), and the calls late, normal or
  early (0.7, 1 and 1.4 of the lead; normal as before, so the reference holds) (`picture-and-sound.md`, The
  co-driver's level, the rest's, and when the calls come). Not heard by the user yet.
- **4.** The menu [look], 2026-12-11: the build is a screen under the cars, the world's card has a button, and each
  stage's card has a picture that `tools/pictures.mjs` takes (`menu.md`, The rest of the menu around the racing).
- **5.** The wet ground [look], 2026-12-14: in rain the grass and the trees mirrored the overcast's horizon as a
  smooth film of water would, and as much where they were barely wet: the gloss now goes with how wet a surface is,
  and is rough on all but the road (`picture-and-sound.md`, Wet ground). The road's edge, the other half of this
  step, was done as L.
- **6.** Damage, measured on 2026-12-14 and not changed: the user's hits on COL DESCENT were hits of 9 to 18 m/s into
  trees, 130 to 270 m from the start, with the damage as it is; the blow-up fixed on 2026-12-10 was not the cause,
  as the same races on the code from before it showed (`driving.md`, Damage by part). Whether it is too harsh is
  among the decisions.
- **7.** Rivals [reference], 2026-12-14: twelve, the five added slower than the autopilot and a clean driver with keys,
  at 1.60 to 2.11 of the pace's time, for an average driver to beat (`game.md`, Rivals with a character).
- **8.** The steering wheel [look], 2026-12-14: drawn from the steering the driver asks for, not from the front wheels,
  so the aid's correction no longer turns it; the record of a run keeps the steering for a replay (`testing.md`, the
  steering chain; `cameras-replays-ghosts.md`, The cabin).

Tools for testing the handling [tool], asked for by the user on 2026-12-10 for debugging the handling and the physics,
all done that day (`testing.md`, each in a section of its own):

- **9.** The steering chain: the testing mode (`?debug`, or T), with bars for the stick, the steering, the aid, the
  front wheels and the drawn wheel.
- **10.** Options that switch things off: `?aids=0`, `?aid`, `?curve`; `--aids 0` and `--aid` in `tools/drive.ts`.
- **11.** A log of the hits: in the testing mode, `window.hairpin.hits()` and `tools/drive.ts --hits`. It found the
  simulation blowing up on COL DESCENT in rain (782.5 m/s), fixed as a [driving] change of its own (`driving.md`, A
  wheel that met the ground far off, and Where a wheel meets the ground).
- **12.** The wheels and the car, in the testing mode; the record of a run keeps them, so a replay shows them too.
- **13.** The forces inside the step, as fields of the car. Not measured yet: the same car on Earth and on Mars over a
  stage.
- **14.** The car's speed against the pace's, and a chart of the time lost after a stage and in a replay.
- **15.** Slow motion (`?slow`), and the full stop to go on one tick while paused.
- **16.** A run as a table: `tools/drive.ts --trace`, and L in the testing mode. Nothing draws two traces together
  yet.

### The playtest of 2026-12-11

Requests, done in turn on 2026-12-11.

- **A.** Paused or in the background, the page kept a processor busy [look]: now no picture is drawn when nothing
  moves (`picture-and-sound.md`, No picture when nothing moves).
- **B.** The controller's rumble [look] (`picture-and-sound.md`, The controller's rumble).
- **C.** The aids at four levels each, set while driving; Standard drives as before (`game.md`, The driver's aids at
  their levels). Best times: one whatever the aids, which says the aids it was set with, as the user decided.
- **D.** Anti-lag for the turbo, on a switch, off as built (`driving.md`, Anti-lag).
- **E.** Sprints, the first third of a stage, with best times of their own (`stages.md`, Sprints).
- **F.** Test tracks and the lab (`testing.md`: The test tracks, The figures of a run, The lab).
- **G.** More varied rallies, whose stages fix their own world and weather (`game.md`).
- **H.** The look of loose gravel and the wheels' marks [look]; the sound left as it is (`picture-and-sound.md`, The
  look of loose ground, and the wheels' marks).
- **I.** A driving school of seven lessons (`game.md`, The driving school).

### The playtest of 2026-12-12

Requests from the play of 2026-12-12, with two screenshots, done in turn on 2026-12-12.

- **J.** "Loop" in a rally is "section" on the page, as the user chose; the code keeps `loops` (`game.md`).
- **K.** Tarmac's repeated dark discs and loops are cracks along the seam and the edges now [look]
  (`picture-and-sound.md`).
- **L.** The step beside the road, with its texture stretched down its face (step 5's road's edge) [look]: from a
  median of 0.6 m to 0.06 m (`picture-and-sound.md`, The road's edge).
- **M.** The chase camera sprang too much on the world of high gravity, LHS 1140 b (first reported as Titan) [look]
  (`cameras-replays-ghosts.md`, The arm, the neck and the shake).
- **N.** The HUD's round rev counter, boost gauge, aid lamps and the car's damage [look] (`hud.md`).
- **O.** Anti-lag's bangs seen as a flame at the pipe [look] (`picture-and-sound.md`, Anti-lag's flame).
- **P.** Spray in the rain [look] (`picture-and-sound.md`, Conditions). Puddles and fords that slow the car are not
  done: a change to the driving, to be asked for.
- **Q.** Practice: no best, ghost, rivals or result; the setup changed from the pause (`game.md`, Practice).
- **R.** Off the road on Earth, grass held a car with two driven wheels to a crawl; it has no drag now [driving,
  `BEST_VERSION` v11] (`driving.md`, Grass).
- **S.** Anti-lag holds the boost for 3 s at most after a lift [driving, v12] (`driving.md`, Anti-lag). A dip of the
  boost with each bang is not done: nothing found says that a real one dips.
- **T.** The rumble comes from the verge and the ground off the road, not from the road's texture [look]
  (`picture-and-sound.md`, The controller's rumble).
- **U.** Off the road under a dome is the world's soil [driving, v13] (`driving.md`, The ground of each world, as
  physics); the ruts are seen (`picture-and-sound.md`, Ruts in a soil).

## What the user said on 2026-12-09

The user drove with a gamepad on an RTX 4090, in Chrome and Firefox, and judged the sound by ear. The user gave the
feedback to set priorities, not as requests for changes.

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
