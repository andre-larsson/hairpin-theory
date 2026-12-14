# Plan

What is left to do, the user's choices about it, and what was done. The steps come from the user's playtests of
2026-12-09, 2026-12-11 and 2026-12-12 and the request of 2026-12-14. Each step starts when the user says so and is a
commit of its own. The steps keep their labels (the numbers 1 to 16 and the letters A to Z), because the code and the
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

- **V.** Things beside the road, on Earth and under the domes [driving: `BEST_VERSION` up; the reference should hold].
  Fences of posts and rails along fields, poles for wires along the road, signs (chevrons on the outside of a tight
  corner, posts for the kilometres), and a banner over the start and the finish. A post or a pole stops a car as a
  tree does; the rails between posts are not hit (the posts are). On snow, marker poles at the road's edges, as roads
  in the snow have them (from memory: look it up).
- **W.** Spectators, on Earth and under the domes [driving: a new reason for a reset; `BEST_VERSION` up]. Groups where
  people stand at a rally: above hairpins and on their inside, at jumps, junctions and crests, at the start and the
  finish, behind tape on stakes. Figures of a few dozen triangles, standing or sitting, each with a tint for its
  clothes. They turn to watch the car, in the vertex shader as the trees sway (the car's place as a uniform). Round
  each group is a ring, a metre or two wider than the group, that the car may not enter. A car that would be inside it
  at the next tick is put back on the road as a reset puts it (`reset` in `src/game/race.ts`: on the road, 2 m behind
  where it is, at a standstill), with a penalty of 15 s (the user's choice, 2026-12-14) and a reason `'spectator'`
  that the page says. The people are never hit and never drawn hit. The ring is part of the stage (`world.ts`) and the
  check is in the race, so it runs in Node and `tools/drive.ts` counts the resets. A reset costs 5 s whatever its
  reason now (`RESET_PENALTY` in `race.ts`, which `main.ts` says), so the race and the page must take the penalty of
  each reason. No one stands outside on the other worlds: none has air to breathe.
- **X.** Zones along a stage [driving: `BEST_VERSION` up; the reference recorded again if the three of `STAGES`
  change]. A stage as a run of zones along its road, each of which says what stands there and how thickly: forest, as
  the stages are now; farmland, with fields, fences, a farm (a house, a barn, sheds) and few trees; a village, with
  houses and stone walls near the road and a crowd; open moor. A house and a wall need an obstacle that is not a
  circle (a box or a segment in `collideObstacles`), which is new physics. The zones are in the stage's definition (a
  list along the road, as a surface's patches are), with a default from the seed. The stage of the day draws its own
  (`daily.ts`), and a stage of the driver's own gets a setting for them (`own.ts`, beside `trees`).
- **Y.** The other worlds [look; driving where a thing can be hit]. Mostly barren, as the user chose. A few objects:
  marker poles at the road's edges, a lander, a habitat or a parked rover by the start, a mast, solar panels. Each is
  looked up in what real or planned bases have before it goes in. Zones of the land itself where the world has them,
  from what is known of each world: fields of boulders and smooth ground; on the Moon, ground with more craters and
  with fewer. Under a dome, a colony's buildings and people, as in V to X.
- **Z.** Things that give way [driving]: hay bales on the outside of corners and in front of what a car would hit, as
  rallies place them; rails, tape and small signs. A car pushes them and slows, and they move or fall. That is an
  obstacle with a mass and a state, which is new physics, and the replay must record where each one went. Only if the
  user wants it once V to Y are seen.

### Left from the playtest of 2026-12-09

What the code says in each was read for the plan on 2026-12-09; on 2026-12-14 its names and numbers were found in
the code as they were.

- **2.** The cockpit's flashing [look]. In the cockpit camera the textures flash in brightness: a little in dry
  weather, more in rain. The cabin is drawn with the land's material (`plain` in `src/render/car-view.ts`). In rain
  that material makes what faces up wet and glossy, by how far it faces up in the world (`uWet` in `gl.ts`,
  `smoothstep(0.3, 0.8, n.y)`), so the dashboard gets wetter or drier as the car pitches and rolls. That is wrong in
  any case, since a cabin is dry, and a likely cause in rain. First keep the cabin dry; then find what flashes in dry
  weather.
- **3.** The co-driver [look]. A volume for the co-driver and one for the rest; the rest lower while the co-driver
  speaks; the calls early, normal or late, with normal as now. The race calls a note when it is speed × 3.3 s + 28 m
  ahead, from 45 to 175 m (`lead` in `src/game/race.ts`); the reference holds the notes, so normal must stay that. The
  browser's speech does not go through the WebAudio graph, so a compressor cannot hear it; the other sounds can be
  lowered between the utterance's start and end.
- **5.** The wet ground [look]. On Earth in rain some ground is much brighter and whiter than the rest (COL DESCENT).
  In rain what faces up is a third darker and has water's gloss; at a low angle the gloss mirrors the bright overcast
  sky, and how wet a surface is depends on its slope. That may give the patches. Not looked at yet. (The road's edge,
  the other half of this step, was done as L.)
- **7.** Rivals [reference]. More of them, some easy to beat for an average player. There are seven, from 1.06 to 1.52
  times the pace's time (`base` 0.95 to 1.36, times `PAR` 1.12, in `src/game/rivals.ts`). The user was about 20 s
  behind after about three sections, so the field has no one an average player beats. The pace's speed against the
  car's (14) shows where a driver loses time to the rivals.

## Decisions for the user

- Things that give way (Z): wanted or not, once V to Y are seen.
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

### From the playtest of 2026-12-09

- **1.** A HUD for driving [look], 2026-12-10: the clock, the split, the car's state and a warning; the help before GO
  and while paused, with the gamepad's buttons once a gamepad drives (`hud.md`).
- **4.** The menu [look], 2026-12-11: the build is a screen under the cars, the world's card has a button, and each
  stage's card has a picture that `tools/pictures.mjs` takes (`menu.md`, The rest of the menu around the racing).
- **6.** Damage, measured on 2026-12-14 and not changed: the user's hits on COL DESCENT were hits of 9 to 18 m/s into
  trees, 130 to 270 m from the start, with the damage as it is; the blow-up fixed on 2026-12-10 was not the cause,
  as the same races on the code from before it showed (`driving.md`, Damage by part). Whether it is too harsh is
  among the decisions.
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
