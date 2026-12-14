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

- **Z.** A fence's post that gives way [driving]: of the things that give way, the user chose on 2026-12-14 the
  fences' posts alone, and no hay bales, rails, tape or small signs. Since V a fence's post stops a car as a tree does,
  where a real one would break: on NORTH CUT the driver with keys ran wide onto a field and hit one at 100 km/h. Since
  X the fields have fences all along, and they are what a wild driver meets most: on MILL RACE the electric car with
  keys struck 29 posts along the fields, 6 village walls and 34 other things. A post that breaks is an obstacle with a
  state, whole or broken, which is new physics, and the replay must record which broke. To find when it starts: how
  much a breaking post slows a car and what it does to it (looked up), and whether the rails go with it.

### For later (asked for on 2026-12-14)

The user asked for these to be put in the plan, to be done later. None is started. AQ to AU are from the user's
messages of 2026-12-14 about the driving school and the menu, and AV to BD are the user's answers that day to what
were the decisions.

- **AL.** Rally cars made for each world [driving]: for example rally rovers for Mars, the Moon and maybe Titan, and a
  special rally car for high gravity. The user wrote "high-gravity Titan" and said on 2026-12-14 that LHS 1140 b
  (1.87 g) was meant; Titan's gravity is 1.35 m/s², less than the Moon's. Titan's thick air is its own case, and the
  user chose on 2026-12-14 that it gets a rover. The Moon's rover is also the user's idea of 2026-12-09, a car light
  and with less power, as the user chose that day. With no air, neither a wing nor a fan gives it downforce. A lighter
  car does not corner faster: the most a tyre can turn a car is its grip times the gravity, whatever the mass. Less
  power makes a car easier to hold, not quicker in a corner. Reasoning, not measured. Each car is a `Vehicle` of its
  own (`cars-and-worlds.md`), with numbers looked up where a real rover or car has them. The fan car is AZ.
- **AM.** The lab as a game mode of its own [tool]: a track or a scenario where the driver drives and changes every
  setting while driving (the car, the world, the setup and the parts of the physics that the lab switches), and sees
  what each does at once; with tests such as 0 to 100 km/h and braking. A way to try cars, worlds and setups quickly.
  Today the lab is a screen of switches (`testing.md`, The lab) and the test tracks are apart from it (`testing.md`,
  The test tracks).
- **AP.** Anti-lag moved from Assists to Setup [look]: it is a strategy of the engine, not an aid to the driver. Today
  it is one of the page's settings (`prefs.antilag`), on the Assists screen under Turbo, and the driver switches it
  while driving with 4 or the d-pad (`driving.md`, Anti-lag; `menu.md`). It is on when the page starts since
  2026-12-14, as the user asked ("Antilag should be on by default"), and a store of the settings from before is read
  with it on (`game.md`, The driver's aids at their levels). In the setup it is part of the choice: a key of the
  address, and a row of the setup's screen for a car with a turbo; Stock has it on. The user's choices of 2026-12-14:
  one best time whatever the anti-lag, as now, whose card says what it was set with ("Anti-lag off" under Set with,
  C), and not a key of the best times as another setup is (`carKey` in `choice.ts`); and set in the setup only, so 4
  and the d-pad no longer switch it while driving. To decide when it starts: whether the recommended setup for a
  world turns it off. A real rally car's driver chooses a stage map or a road map for the engine from the cockpit,
  with no mechanic (the Peugeot 208 T16's user guide of 2015, pages 5, 8 and 13, read on ManualsLib on 2026-12-14).
  The guide does not say whether the stage map has the anti-lag.
- **AQ.** The driving school's lessons shorter, with the assists fixed [look]: the user's feedback of 2026-12-14 on the
  seven lessons. "I think assists settings should be locked here"; lesson 2, "make track shorter (maybe total time 15s
  max)"; lesson 3, "description looks wrong, should be same task as (2). also make track correspondingly shorter";
  lessons 4 and 5, "make track/test shorter"; and lessons 6 and 7 shorter as well, if AR is done too. The driving stays:
  the school's tracks are stage definitions in a list of their own, not in `COURSES` and not offered among the stages.
  - The assists: a lesson names its own, and one that names none has the three at Standard and no anti-lag, whatever
    the driver has set (the bars were measured at Standard, without it; since 2026-12-14 the page starts with it on,
    and a lesson drives with what the driver has set until this is built). In a lesson the pause has no Assists row, the keys that
    set an aid while driving (1 to 4, the d-pad) say that a lesson fixes them, and the lesson's card says "Assists ·
    Standard". THE QUARTER MILE's tip loses its sentence about traction control off. Lesson 1 is otherwise as it is.
  - The lessons, as planned against as they are:

    | lesson | now | planned |
    | --- | --- | --- |
    | 2 STOP IN THE BOX | the tarmac straight of 1.2 km, the box at 1160 to 1180 m, 33 s | a tarmac straight of 0.30 km, the box at 250 to 270 m, 13.7 s |
    | 3 the box on gravel | from 100 km/h to rest in 47 m, on 1.2 km of gravel | lesson 2's task on the same straight on gravel, 14.1 s; its tip says to brake sooner on loose ground |
    | 4 JUMPS | six jumps on 1.5 km, 75 s, damage 0.03 at most | three jumps of 0.8, 1.4 and 2.2 m, 180 m apart, on 0.7 km of gravel, 35 s, damage 0.03 at most |
    | 5 CORNERS | NORTH CUT's sprint, 2.14 km, 16 corners, 2:05 | NORTH CUT's first 0.96 km, 6 corners, 56 s |
    | 6 HAIRPINS | SWITCHBACKS' sprint, 2.64 km, 3:05 | a course of its own, 1.0 km of tarmac with a stack of four hairpins up a slope, 68 s |
    | 7 SNOW | FROST LINE's sprint, 1.85 km, 2:03 | FROST LINE's first 0.75 km, 6 corners, 45 s |

    SWITCHBACKS' stack of hairpins begins 1.6 km in, so its first kilometre has none: lesson 6 needs a course of its
    own (SWITCHBACKS' numbers with `lacets: { at: 0.2, hairpins: 4, leg: 55, grade: 0.09 }`, as measured) or a start
    along the stage. A stage's first part is its sprint with another share (`StageDef.sprint`), under an id of its own.
  - Passes: lessons 2 to 7 become other tasks, so their passes are not kept (a key of their own in the store of best
    times); lesson 1's is.
  - Where the numbers come from: Node on 2026-12-14, one run each, by rules, in scripts that were not kept. They are
    measured again as tests when this is built (`test/school.test.ts`: each bar by a rule that passes and one that
    fails). Flat out, then the brake held where v² / 2a is left to the box's middle (a of 10.5 m/s² on tarmac, 8.6 on
    gravel): at rest in the box after 12.6 s on tarmac and 13.0 s on gravel; at three quarters of the throttle 14.2 s
    and 14.4 s, which fail. The three jumps flat out: 22.2 s with 0.67 of damage, which fails; held to 97 km/h, 28.7 s
    with 0.01; held to 80 km/h, 33.7 s with none. The targets on stages are the pace's time divided by 0.7, as now
    (the pace: 39.0, 47.9 and 31.4 s).
- **AR.** The driving school extended to the cars, the worlds and the setup [look]: the user asked on 2026-12-14,
  "Could we add more variations in type of vehicles/worlds and setups, to teach the driver the differences?", and
  chose what was suggested. The school becomes courses of lessons. A new lesson repeats a task that the driver knows
  from the basics with one thing changed, and its result says the figure beside the driver's own from the basic
  lesson ("Mars 121 m · your stop on Earth 44 m"). Today every lesson is Earth, clear, by day, in the four-wheel-drive
  car as built (`resolveLesson`). In steps, each a commit; AQ comes first, as its short tracks are what these lessons
  are driven on.
  1. A lesson names its car, its world (with the weather and the hour) and its assists; the school's screen lists the
     lessons by course; the courses Basics (AQ's seven), Four cars and Five worlds, with each target measured as the
     basics' are. A target on a stage needs no measuring: the pace knows the car and the world.
     - Four cars, on Earth: rear-wheel drive, the start (the quarter mile on gravel with the traction control fixed
       at Off: flat out without it the car never passed 52 km/h, so the lesson is the throttle); front-wheel drive,
       the hairpins (lift to turn; the handbrake does not take its clutch); electric, the box (the quickest to speed,
       330 kg heavier, no gears); and one stage's part in each of the four, the four times side by side.
     - Five worlds, in the electric car, which runs on each: the box, the jumps and a stage's part. A stop from
       100 km/h cannot be asked on the Moon or Titan, where the car does not reach it on the straight.
  2. The comparison on the result: the lesson's figure beside the driver's own best in the basic lesson, or beside
     the game's where the driver has none.
  3. A course Setup: the car comes set up badly on purpose, the lesson's screen has a row for the one setting that
     is open, and the bar is passed only with a setting that suits. Ride height and springs over the jumps; the
     gearing by the speed at the end of the straight (the quarter mile does not show it).
  4. A track that turns (a circle, one long fast corner, or a slalom on the open ground, which has no marks today),
     and on it lessons for what no figure on a straight shows: the brakes' balance, the differentials and the wing.

  Measured on 2026-12-14 in Node, one run each, flat out with no steering, the assists at Standard unless said, in a
  script that was not kept:

  | on Earth | 400 m on tarmac | 400 m on snow | stop from 100 km/h, tarmac |
  | --- | --- | --- | --- |
  | four-wheel drive | 13.2 s | 14.2 s | 38.9 m |
  | rear-wheel drive | 14.4 s | 19.4 s | 42.6 m |
  | front-wheel drive | 15.0 s | 28.7 s | 43.1 m |
  | electric | 12.2 s | 14.6 s | 42.7 m |

  | electric, gravel | 0 to 100 km/h | stop from 100 km/h | the six jumps flat out |
  | --- | --- | --- | --- |
  | Earth | 4.4 s | 45.7 m | wrecked |
  | the Moon | not reached: 84 km/h in 1.2 km | | no damage, the longest flight 113 m |
  | Mars | 21.7 s | 121 m | damage 0.03 |
  | Titan | not reached: 53 km/h | | no damage |
  | LHS 1140 b | 2.9 s | 30.6 m | wrecked |

  The setup, the four-wheel-drive car on Earth: over the six jumps flat out the damage was 1.00 with the ride two
  steps low, 0.16 as built and 0.05 two steps high; 0.08 with the springs two steps soft and 0.30 two steps stiff.
  The gearing two steps long, as built and two steps short: 221, 217 and 193 km/h at the end of the tarmac straight,
  and the quarter mile in 13.20 to 13.22 s. The brakes' balance: a stop on gravel of 43.6 to 44.1 m at every step.
  The wing on the electric car: a stop on tarmac of 42.7 m with none and 42.2 m steep. The wing does shorten a stage
  for a driver who uses its grip, by 0.2% to 0.5% wherever the air is Earth's and about 1% on Titan
  (`menu-recommend.md`, With drivers that know the air), which is less than a driver's two runs differ by: hence the
  track of step 4. The differentials were not measured.

  To decide when it starts: the lessons' names and words. Every lesson is open from the start, as now, as the user
  chose on 2026-12-14.

  Seen while measuring, and not looked into: the front-wheel-drive car on snow took 28.7 s over 400 m with the assists
  at Standard and 22.6 s with none. The traction control may hold it back too much there.
- **AS.** Back goes one level up in the menu, always [look]: the user on 2026-12-14, "when pressing back, sometimes I
  dont get back to previous menu, instead get back to game screen (still paused), making quick navigation harder.
  'back' should work like going 'up' in the menu hierachy I think (?)". Today, on a screen with nothing under it and a
  run behind the menu, Back closes the menu onto the run, which stays paused (`pressMenu` in `menu.ts`: `opened` empty
  and `ctx.running` give `'back'`, and `backToRun(false)` in `main.ts`). That is the pause itself, and the home
  whenever a row went to it one way and emptied `opened`: the result's Main menu and Driving school rows (`toSchool`)
  and the first visit's Menu. So after a lesson, Back from the school's list goes to the home, and Back there leaves
  the menu for the lesson's run. The rule to build: every screen has one screen above it, Back goes there, and the
  top is the pause while a run is in progress and the home otherwise; the back button at the upper left does the
  same. At the top, as the user chose on 2026-12-14: Back does nothing on the home, and on the pause it is Resume, so
  that no key leaves the menu for a run that is still paused.
- **AU.** No spectators on the other worlds, and cameras in their place [driving], as the user asked on 2026-12-14:
  "Remove spectators, from non-earth worlds, instead just show cameras or similar, indicating it is viewed remotely
  only". Today the groups stand on Earth's land and under every dome, on whichever world the dome is (`spectators`
  in `world.ts`; `stages.md`, Spectators), so on the other worlds they are under the domes and nowhere else. To
  build: groups on Earth only, its domes with them; on the Moon, Mars, Titan and LHS 1140 b a camera on a stand where
  a group would be (the hairpins, the crests, past the start and before the finish), under their domes and in the
  open, where nothing stands today. The reference is Earth's and stays; `BEST_VERSION` goes up, as a car is no longer
  put back with 15 s for coming at a group on those courses. The menu's pictures of those courses are taken again
  (`tools/pictures.mjs`). A camera is no obstacle, as the people are none, as the user chose on 2026-12-14. To decide
  when it starts: what the page says of it, if anything.
- **AV.** An aero kit in place of the wing alone [driving]: the user's idea of 2026-12-14, "instead of only having a
  wing, we have an 'aero kit' based on real car aero, that improves aero throughout", so that the air does more;
  the user chose on 2026-12-14 to do it. The user's choices of 2026-12-14: the kit replaces the wing (the setup's Wing
  row becomes the kit's, with Off among its steps), and it is on as the car is built, so Stock (AT) has it on and
  `BEST_VERSION` goes up. Today the kit is one
  rear wing 1.55 m behind the centre of mass, behind the rear axle (`WING_KIT`): steepest, its lift area is 0.65 m²
  beside the body's own 0.3 m², about 620 N at 40 m/s on Earth, 5% of the car's weight. It loads the rear tyres and
  lifts the front a little (at half and 47 m/s the rear axle carries 8.8% more and the front 0.6% less), so the car
  runs wide in fast corners; with the same downforce on both axles alike the keys driver had 1 reset in 108 runs with
  it steep, against 115 (`menu-recommend.md`, With drivers that know the air). A kit of a splitter, a floor with a
  diffuser and the wing, with its centre of pressure near the car's centre of mass, is possible: `vehicle.aero`
  already says how the body's downforce is shared between the axles. Reasoning, not measured: a lift area of 2 m²
  would be 1960 N at 40 m/s on Earth, 16% of the weight, and that share times 4.5 on Titan; a rally stage's corners
  are slow, so the time gained is less than the share. To decide: the kit's numbers, looked up from real cars (none
  is looked up yet); its drag and mass; its steps in the setup; whether `RALLY_CAR` takes it, which records the
  reference again, or keeps none as it keeps no tyre heat; what the recommended setup gives each world (none where
  there is no air); and the pace, which knows no air, so the autopilot and the rivals would not use a grip that now
  matters (`tools/drive.ts --air-pace` has reference speeds with the air in them). It is what AR's step 4 would
  teach.
- **AW.** Obstacles with a height [driving], as the user chose on 2026-12-14: each tree, post and wall gets a top, so
  that a car thrown high enough clears a fence's post and jumps a stone wall 0.9 m high, where today each stops a car
  at any height (`driving.md`, Walls). To find when it starts: each kind's height (a wall's is 0.9 m), and what a car
  meets that strikes a top with its underside.
- **AX.** Zones on the three of `STAGES` [driving], as the user chose on 2026-12-14: NORTH CUT, FROST LINE and RIDGE
  ROAD get fields, villages and moor, as the other stages on Earth have (`stages.md`, Zones and villages). They are
  forest all along so that the reference holds; with zones it is recorded again, and `BEST_VERSION` goes up.
- **AY.** Damage as a setting [look], as the user chose on 2026-12-14: Realistic, as now, or Gentle. Now a hit adds
  (v − 2.5 m/s) × 3.5% to the body, at most 50%, and within 0.6 m of a wheel a hit above 6 m/s (22 km/h) flattens its
  tyre, so a hit at 55 km/h leaves a car as the user found it; that is about what a real car would take (6). The page
  starts with Realistic, so the reference and the best times hold. To decide when it starts: Gentle's numbers; whether
  it is the page's setting, as the assists are, or the choice's; and whether a best time with it is kept apart.
- **AZ.** A fan car [driving], a car of its own, as the user chose on 2026-12-14: a fan on the car draws the air from
  under its floor and presses the car to the ground (the fan is on the car, not in the domes; the user named a new
  Tesla prototype, not looked up). Fan cars that raced: the Brabham BT46B and the McMurtry Spéirling (from memory: look
  them up before numbers go into the code). A fan works wherever there is air: on Earth, under a dome (Earth's air at
  sea level under the world's gravity, `underDome`), most on Titan, whose air is about four times as dense as Earth's,
  hardly on Mars and not at all on the Moon (a fan pumps air). Its downforce does not fall with the speed, as a wing's
  does, so it holds in a rally stage's slow corners, where the wing gives little. Reasoning, not measured. To decide
  when it starts: the fan's numbers, looked up; the power it takes from the engine or the battery; whether it is one
  of AL's cars; and the pace, which knows no air, so the autopilot and the rivals would not use its grip.
- **BA.** Tyres made for each world [driving], as the user chose on 2026-12-14: a grip of their own on each world, wear,
  and a look that changes with their material, so that a tyre made for a world looks made of what it is. The
  temperature is done: the compound is made for the world's air (`car.tyreBase`), and `setUpFor` scales its window and
  the load it is rated for by the gravity (`driving.md`, Tyres and energy). Not done: a tyre grips a surface as much on
  every world (`vehicle.tyres`), and no tyre wears, on any world. The Apollo rover had wire-mesh wheels (from memory:
  look it up before it goes into the code). To find when it starts: each world's tyre or wheel and its grip, looked
  up where a rover has one; how fast a tread wears; and what a rally's service does with worn tyres.
- **BB.** What the chase camera hears [look], as the user chose on 2026-12-14: the sound at the camera on that world,
  as a microphone there would hear it, so nothing in vacuum, where today it hears what the driver hears (`voicesOf(car,
  env)` has no camera). To decide when it starts: whether a replay's cameras hear the same.
- **BC.** The sound of the ground and of grip [look] (H left it as it was), as the user chose on 2026-12-14: tyres and
  ground heard by the surface and the slip, a tyre's squeal on tarmac, gravel's spray, snow's crunch.
- **BD.** Light adaptation to the colour of a star, as a setting [look], as the user chose on 2026-12-14 ("As of now,
  fully, partly or adaptation over time (if easy to make a setting)"). The user asked for it on 2026-12-07: the
  exposure (`lightAt` in `light.ts`) adapts to the light's brightness and not to its colour, so snow under LHS 1140 b's
  star is tan and Titan's light is orange. An eye adapts to the colour too (von Kries). The light's numbers stay
  physical; the adaptation belongs in the last step, where the picture is made. The setting: None (as now), Full,
  Partial, and Over time if it is easy to make. To decide when it starts: how much Partial takes out.
- "Maybe change track", in the request of 2026-12-14: what to change was not said, and the user chose to leave it
  for now.

## Decisions for the user

- The decisions listed here until 2026-12-14 were answered by the user that day: Z and AV to BD are their steps, and
  AL, AP, AR, AS and AU say what was chosen within them. What each step leaves to decide is said in it.
- The driving school's lessons, words and bars: a first set was chosen without the user (2026-12-11). The user's
  feedback on it of 2026-12-14 is AQ, and the school's extension AR.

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

### The steps for later, built from 2026-12-14

The user asked on 2026-12-14 for the steps that can be built to be built. Where a step left something to decide, a
choice was made without the user and is listed under Decisions for the user.

- **AT.** "As built" is "Stock" in the car's setup [look], 2026-12-14: the preset, the middle step of each setting,
  the brakes' line and the recommendation's reasons; the code's names and the best times' keys as they were
  (`menu.md`, Stock).
- **AN.** Two of the lab's switches renamed [look], 2026-12-14: "Aerodynamics" and "Simulate boost pressure", where
  they were "Air on the body" and "Turbo lag"; the status line says "no aerodynamics" and "boost at once"
  (`testing.md`, The lab).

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
  The user on 2026-12-14: the fields of boulders are fine as they are (on the Moon 20 times the land's boulders, up to
  4.3 m across), and the other worlds stay without marker poles along the road.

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
