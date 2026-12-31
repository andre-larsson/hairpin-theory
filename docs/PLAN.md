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

Every step of it is done since 2026-12-15, Z the last (Done, below); what is above is kept for what comes next.

### For later (asked for on 2026-12-14)

The user asked for these to be put in the plan, to be done later. AQ to AU are from the user's messages of
2026-12-14 about the driving school and the menu, and AV to BD are the user's answers that day to what were the
decisions. Every one of them is done (under Done): AV, AZ, AL, BA, AR and AM on 2026-12-15, the last. Nothing is open
until the user asks for more.

## Decisions for the user

- To decide, now that the user has driven CRATER RIM ("good overall", 2026-12-17; `stages.md`, CRATER RIM for the Moon): a dome as a setting over
  any track that fits under it, so that the combustion cars can drive a world's own road. A dome changes the air and not
  the gravity; a whole stage needs one of 1.2 to 3.4 km radius, a sprint 0.7 to 1.2.
- Chosen without the user on 2026-12-17, in CRATER RIM: five jumps of 25 to 40 m; a road of 10 m at most; the layout; calls
  that come earlier there; and WORLD LINE's Earth and Moon parts, longer, for a run of 11 min 38 s in place of 10:37.
- Chosen without the user on 2026-12-17, in DUNE CORRIDOR (`stages.md`): the road over the dune's flank; four jumps; 4.6 km in
  place of 6; the layout. To decide: whether the reference speeds should know the drag of a car's body, which on Titan
  ends its speed; the rivals are harder to beat there for it, most in the fan car.
- Chosen without the user on 2026-12-17, in NANEDI CANYON and ICE COAST (`stages.md`): the places, the layouts, five and four
  jumps, and calls about 1.5 s or more before the braking on the four roads laid for a world. The user answered the same day:
  the rallies and WORLD LINE use them, with "fewer rallies but ... more varied, themed and fun", and every road has those
  calls. Chosen without the user then: four rallies in place of eight, their stages, weather and hours (`game.md`, Four
  rallies), WORLD LINE's Mars and LHS 1140 b parts (`portals.md`), and a rally's revision in its best time's key.
- The decisions listed here until 2026-12-14 were answered by the user that day: Z and AV to BD are their steps, and
  AL, AP, AR, AS and AU say what was chosen within them. What each step leaves to decide is said in it.
- Chosen without the user on 2026-12-17, in the setup's preview (`menu.md`, The setup's preview); each can be changed:
  - The figures: mass, power, power to weight, the speed the gearing reaches, downforce and drag as shares of the
    weight, the front's share of the downforce, the fans, the centre of mass, springs, front dampers, the front brakes'
    share, brake torque, differentials, the tyres' load, an electric car's pack and how long it lasts, the anti-lag.
    No top speed, as the one the game has is a chosen pace.
  - The air's figures at 100 km/h on Earth, and elsewhere at the speed of the same corner (41 km/h on the Moon).
  - Against Stock, as a difference, and not against the setup as the screen opened or the recommendation.
  - Where it stands: between the rows and the card, over the middle of the car behind the menu; over the card at 4:3;
    under the rows on a phone. Beside the lab's panel, on the right under the clock; not there on a phone or a window
    under 520 px high, nor in the testing mode, whose panel stands there.
  - A lesson of the setup against its setting as built (Stock gearing, the kit at Medium), not against the lesson's
    start, so that its start is lit as it opens.
- Chosen without the user on 2026-12-17, in the motors and the battery (`cars-and-worlds.md`, The motors and the
  battery as a setting); each can be changed:
  - The steps (a quarter to four times the power), the pack with the power's square root, 2.3 kW/kg and 160 Wh/kg.
  - The recommendation is Stock everywhere, though the fan car on Titan is 9.8% and 16% quicker at twice and four
    times the power, with no more resets for the driver with keys (`menu-recommend.md`).
  - A fan car's fans press with the same share of a lighter or heavier car's weight: on Titan as built 2.1 kN where
    they pressed 2.7 (with 2.7, the fan car there was 6.1% quicker than before, with 2.1, 3.1%).
  - The cars made for one world keep their chosen masses: the Titan rover's 1350 kg is now 300 kg more than the
    electric car's there, and the two are within 0.2%. The high-gravity car keeps its 60 kWh (the rule would give 79).
  - The fan car's fans, their motors and the skirts (27.8 kg) and its stronger calipers, springs and anti-roll bars
    (38 kg) are in its mass since 2026-12-17, as the user asked (`driving.md`, The fan car's mass); where they move its
    centre of mass, 2.5 cm back, is left out, and so is their mass made for another fan force in the setup or another
    gravity.
- Chosen without the user on 2026-12-15, in the cars' look (`docs/notes/cars-and-worlds.md`): what kind of car each is
  drawn as, its second colours, the Moon rover open with its crew in suits, and the fan car's card from behind.
- Chosen without the user on 2026-12-15, in the portal track (`docs/notes/portals.md`): its name, WORLD LINE; the courses,
  their order and how much of each is driven; 10 s for a missed portal; the speed that the co-driver calls; the menu's
  picture of the next stage in the portal; the lime flash; the tile's place, last on the home.
- Chosen without the user on 2026-12-15, in BE: the panel is up from the start, in the lab alone; its keys (I K, U O,
  Tab; the d-pad and B); the weather, the hour and the aids are on it, and the track is not.
- Chosen without the user on 2026-12-14, while building the steps for later; each can be changed:
  - AS: Back on a time trial's result hides it, to show the car where it stopped, as it did; the result is not a
    level of the menu.
  - AP: the recommended setup has the anti-lag on, on every world.
  - AP: an anti-lag turned off on the Assists screen before is not carried into the setup; it is on again.
  - AY: Gentle is a hit hurting as one at half its speed; it is the page's setting, on the Assists screen, as the
    aids are; one best time whatever it is, which says "Damage gentle"; a lesson fixes it at Realistic.
  - BD: the page starts with None; Partial is half the way; Over time is a fifth at once and the rest with a
    half-life of 20 s, from the stage's first frame; at night the eye adapts to the lamps, so not at all; the white is
    exposed again after the adaptation, so Full makes it 1.0, Earth's daylight too.
  - BB: a replay's cameras beside the road hear as the chase camera does, from where they stand; the bonnet's camera
    hears the driver; the air's way at the chase camera is as loud as the driver hears it.
  - AU: the page says nothing of the cameras; a camera stands at a group's middle, and none where a tree or rock is.
  - AX: where the zones lie on each of the three, forest in each first fifth, for the school's lessons.
  - AW: the car's lowest point by its wheels hanging at full length and its body's points; a car coming down onto a
    top lands on it, struck as a hit with the way out up; a house is never cleared; the heights are the models'.
  - Z: a post holds below 3 m/s; one that breaks hurts the car as a hit at a quarter of the speed (POST_HURT); nothing
    lies where it stood; the posts broken stay broken over a reset and are whole in a run driven again. What follows
    from it, which the user may not expect: a driver who goes off by a field now breaks through the fence and ends up
    in the field, where before the first post stopped the car and threw it back; six posts in a row cost the body
    about what one did before. In `tools/drive.ts` four of the keys driver's five runs that changed came out worse.
  - AV: the kit's numbers are the GT3 RS's, the one whole kit whose figures were found (no rally car's); its mass
    is left out; the address keeps `?wing` (with none, the kit as built; `?wing=off`, none); `RALLY_CAR`, the
    reference's car, keeps none, as it keeps no tyre heat; as built its downforce is shared between the axles as the
    weight is, High moves it to the rear and Low to the front; the floor presses by the share of the wheels on the
    ground and not by its height over it; the pace knows the kit's air but not the body's own; the recommendation is
    the kit as built on every world. What follows from it, which the user may not expect: in the air the wing alone
    presses, so the car lifts its nose over a jump, and the school's jumps passed at 97 km/h before and at 90 now.
  - AL: a car made for one world is offered there alone, in its open air and under its domes, and not on a world of
    the driver's own nor in a rally with a stage elsewhere; each is the electric car made for its mass and its world,
    with its own size and power, its centre of mass as low as the electric car's (raised for the rovers' clearance,
    they left the road more often). The Moon rover is 650 kg (the Roving Vehicle full) with 0.7 (since 2026-12-17 1.3) of the power per
    tonne, carries no aero kit and has no exhaust. To decide: with all the power per tonne it was 1.2% slower than the
    electric car, not 3.5%, and no harder to hold; less power is kept, as the user chose it on 2026-12-09. The Mars
    rover is 900 kg with the electric car's pack (one kept warm did not make it quicker there, and the driver with
    keys left the road more often) and no kit; the Titan rover has 0.57 of the drag, a warm pack, wheels 1 m across
    and the kit, 1350 kg (lighter or with more power it left the road two to five times as often); the high-gravity
    car for LHS 1140 b has heavier discs and 60 kWh. Each one's look was the electric car's body in its colour until each car got a
    body of its own (2026-12-15, `docs/notes/cars-and-worlds.md`, The cars' look). The
    counts of resets behind these choices are one run of each stage, and one run can turn on a single hit.
  - BA: a tread wears by the work of its sliding (the energy law of rubber's abrasion) and loses grip as the square of
    its wear (a gravel tyre 15% at its bars, snow 25%, tarmac 5%, chosen); a set lasts about 110 km of stages driven
    hard on gravel, so a stage takes up to a tenth of a tread and a rally's loop little; the four-wheel-drive car does
    not wear, as it does not heat its tyres, so that the reference holds (the car could wear on the page alone, as it
    has its kit there); the pace counts on new tyres; a new set at each loop, and a new spare. A world's tyres are made
    for its coldest hour: rubber, rubber for the cold (Mars) and, below every rubber's glass transition, woven springs
    of an alloy (the Moon and Titan), which grip as well cold and wear a tenth as fast; under a dome rubber. To decide:
    a tyre grips a surface as much on every world, as NASA says its spring tyre grips at least as well as a pneumatic
    one and no figure was found; a spring tyre on a sealed road could grip less.
  - AM (2026-12-15): the lab is practice on a test track, a tile of the home's, with no key of the address of its own;
    the car and the world change on the pause (← → in place) and not by keys while driving, as every gamepad button
    is taken; a change goes on at speed on Resume and stays paused on Esc; the same car keeps its damage, parts,
    treads and charge, and on another world its heat starts as that world's; another car comes new; a car that does
    not run there is replaced by one that does, with a message; the figures are 0 to 100 km/h, 400 m, a stop from
    100 km/h and the longest jump, the last five ways, kept for the page only; practice's setup is taken at speed
    too (it started again from rest with a countdown), and practice has no test tracks and no switches since.
  - AZ: the fan car is the electric car with fans, not one of AL's cars; it keeps the electric car's power and mass
    (the fans' 30 kg left out); its fans' force is the Spéirling's, their power estimated from the air leaking under
    the skirts (25 kW); they press at the centre of mass; set up for a world, they press with the share of the weight
    they do on Earth, so on Titan no more than on Earth unless it is built for Earth; they run all the time, and stop
    when the battery is empty; they are not heard.
- The driving school's lessons, words and bars: a first set was chosen without the user (2026-12-11). The user's
  feedback on it of 2026-12-14 is AQ, and the school's extension AR. Chosen without the user in AR (2026-12-15): the
  courses' names, the lessons' names, words and order; the rear-wheel-drive start on tarmac (flat out is quickest on
  gravel); the worlds' box on gravel; no jumps on the Moon and Titan; the comparison's rows ("the game's" figure, the
  pace); two lessons in Setup, as the only settings with a gap: the gearing in the four-wheel-drive car, and the aero
  kit on Titan in the electric car; the track that turns as one bend of 180° at a radius of 100 m, its bar of 50 s
  about 2.5% each way from the best with no kit and with it, and its rule that the car's middle stays on the road.

- Chosen without the user on 2026-12-18, in the stages on shelves (`menu.md`): two levels (the shelves, then a shelf's
  stages) and not tabs; the shelves' names and order; every world's own stages offered on every world, on the shelf
  Other worlds, with a note on how wide their corners are against this world's; and a world chosen in the menu taking
  a stage made for the world it leaves to the new world's own (Earth → Moon now gives CRATER RIM, where NORTH CUT
  stayed). To decide: which of Earth's six to keep ("not sure if we need all of them? but maybe"); all six stay.

- The driving school in chapters (2026-12-21, `game.md`, The braking chapter and The school in chapters): decided,
  the whole school in six chapters, and the electric car's box on tarmac and the corners on Mars and Titan dropped. To
  decide: the questions' words. Decided on 2026-12-31: the guide and the looks always on, and a run with them keeps its
  best time; the setup's two lessons keep their one setting. Chosen without the user:
  the chapters' order, names and notes, the steps' order and names, the word Step, the questions and their distances,
  40 km/h, the dialog's look and that a question skipped is asked again, the guide's look and its margins (2.3 m
  toward the car, 1 m past it), the notebook's game's time (the pace, for a step on a stage), and the other chapters'
  questions, their options and how each figure is measured (`game.md`, The chapters' questions). To decide: whether
  passes of a lesson on a stage kept before 2026-12-21, when the browser judged it by a bar 43% longer than the target
  shown, should be dropped (they stand).

## Still to test

- The wind on the car by hand (`driving.md`, The wind on the car): whether it is felt on Titan, in rain and on FROST LINE, in
  a jump and in a long slide, and whether it is too little.
- The gusts by ear (`picture-and-sound.md`, The gusts, heard): whether the trees sound as trees do and not as a hiss, from
  the chase camera and in the cabin, whether they are too loud in rain or too quiet on a clear day, and FROST LINE's snow.
- The wind by hand (`picture-and-sound.md`, The wind in the picture): whether the trees bend too much in rain, whether
  the streaks on the snow stages hide the road, and a devil that crosses it.
- The dust by hand (`picture-and-sound.md`, Dust that is seen): whether there is too much of it from the chase camera
  in slow corners, a long slide, and a replay from beside the road.
- The braking chapter by hand: whether the guide helps or makes the box too easy, the questions and their dialog,
  the notebook (`game.md`, The braking chapter). The school in chapters by hand: whether the list of six and the steps
  read well, and the notebook of a chapter with no stops.

- The stages on shelves by hand, with the keys, a gamepad and a mouse, and whether the world's following is what a
  driver expects (`menu.md`, The stages on shelves); a stage of another world driven by hand.
- NANEDI CANYON on Mars and ICE COAST on LHS 1140 b by hand, in each car (`stages.md`).
- The four rallies and WORLD LINE's new parts by hand; the earlier calls on the courses made for Earth, most on the Moon
  and Titan, where they now come 5 to 7 s before the braking in the median (`stages.md`, The calls on every road).
- DUNE CORRIDOR by hand with the stronger motors now recommended there (`menu-recommend.md`); the motors' softer whine on Titan, by ear
  (`picture-and-sound.md`).
- The Moon rover with more power, and the first portal of WORLD LINE at its new place.
- To judge in play: the HUD (1), the steering chain with a gamepad (9), the rumble on a real gamepad (B), the aids'
  levels (C), anti-lag by ear (D).
- A weak graphics card (the RTX 4090 is the easiest case).
- Night and fog.
- A new player's first minutes, from the page to the first stage.
- Getting stuck: R, flat tyres, damage.
- Safari.
- A phone: the menu has not been tried with a finger, and there are no touch controls to drive.
- Built on 2026-12-14 and 2026-12-15 without the user's eye or ear: Gentle damage in play (AY), the colour of the
  light at Partial, Full and Over time on each world (BD), what the chase camera and a replay's cameras hear (BB),
  the ground's new sounds, soils and cold snow (BC), the cameras off Earth in a run, near (AU), and the
  fields, villages and moor of the reference's three driven at speed (AX), a car over a wall or resting on a top
  (AW), and a fence's post breaking, seen and heard, live and in a replay (Z); the aero kit's grip and its balance at
  Low, Medium and High in play, and its look (AV); the fan car in play (AZ); the four cars made for one world in
  play, and their look (AL); the spring tyres' look on the Moon and Titan, and a rally driven long enough to see the
  treads' wear on the HUD (BA); the school's new lessons driven by hand, whether their bars suit a person, and the
  gearing lesson's row with a gamepad (AR); a pass of THE GEARING and a run of THE WING in the page: the autopilot
  tops out at 166 km/h on the straight, so `?lesson=gearing&auto=1` cannot pass at any setting, and the bend has not
  been driven in the page (AR); the lab driven by hand with a gamepad, the hitch as the run is built again at a change
  on a weak graphics card, and the sound across a change of car or world, which was not heard (AM); the same
  three for a change on the lab's panel while driving, and whether its keys fall well under the hand (BE); the portal
  track by hand: whether the braking before the Moon is called early enough, the flash, the sound as the air changes, and
  the change of world on a real graphics card (`portals.md`), and the portals' pictures drawn by the page there; the fan car's fans by ear, the button by hand (whether R3
  is a good button for it), and a run with 400% of their force (`driving.md`, The fans' button).

## Done

What was found and measured in each is in the note named.

### The school's steps as a submenu, asked for on 2026-12-31 [look]

As the user asked after driving it: a chapter opens on its steps, and Enter starts one after its question; no switch in a
lesson, its look at the physics always on, and best times kept again; the answer to the question a part of its own on the
result; Next lesson starts the next one from the result; the notebook on the school's list; no All lessons (`game.md`,
The steps as a submenu). The driving, the reference and the best times kept are unchanged.

### The wind on the car, asked for on 2026-12-22 [driving]

As the user asked ("yes, add the wind's push on the car"): the air's forces go by its speed past the car, and the body has a
side, by measurements of 1934 (`driving.md`, The wind on the car). 1 to 5% of the car's weight. The reference is unchanged, as it
has no wind; `BEST_VERSION` is v49, so best times and ghosts start over.

### The gusts in the sound, asked for on 2026-12-22 [look]

As the user asked ("yes, add the gusts to the sound"): the picture's wind is heard, in the trees near the car or the camera,
in the snow and sand that stream over the ground, and on the car by the air's speed past it (`picture-and-sound.md`, The
gusts, heard). The driving, the reference and the best times are unchanged. Nobody has listened to it yet.

### The wind in the picture, asked for on 2026-12-22 [look]

As the user asked ("yes, start on the wind in the picture"): one wind for each stage, with gusts that travel. It carries
the dust, the sand, the smoke and the rain, bends the trees, streams snow and sand over the ground where it can lift
them, and Mars has dust devils on a clear day (`picture-and-sound.md`, The wind in the picture). The driving, the
reference and the best times are unchanged.

### Dust that is seen, asked for on 2026-12-22 [look]

As the user asked ("how could we add better dust and wind effects", then "yes, start with the visible dust"): more dust,
sand thrown the way the treads slide, puffs that are ragged, shaded and glow toward the sun, a haze round an eye that is
in the dust, and stones in their world's colour (`picture-and-sound.md`, Dust that is seen). The driving, the reference
and the best times are unchanged.

### Passes with the help on, and a step's world behind its screen, decided on 2026-12-21 [look]

The user decided: passes from before are kept; a lesson's run with its guide or look on keeps no best time, only the
pass; a step's screen shows its own world behind it (`game.md`, Passes with the help on). The driving, the reference
and the best times are unchanged.

### The chapters' physics in the HUD, asked for on 2026-12-21 [look]

As the user asked ("… and then the chapters physics visuals"): every step shows one thing of the physics while it is
driven, under one switch on its screen: a grip circle of the front and the rear (CORNERS, SNOW), the last landing's
flight and speed into the ground (JUMPS), the wheelspin (LAUNCH), the gear's top speed and the downforce (SETUP);
braking keeps its guide (`game.md`, The chapters' physics in the HUD). The driving, the reference and the best times
are unchanged.

### A question before every step of the school, asked for on 2026-12-21 [look]

As the user asked ("continue with the per-chapter questions"): every step of the six chapters has a question before
it, of a figure of its car measured by driving (the time to a speed, a jump's flight, the speed through a bend, the
kit's push), which says the figure it starts from; the answer, both figures and why after the run. Found on the way:
LHS 1140 b's loose stuff is snow, which is why it stops longer and corners slower than its gravity says (`game.md`,
The chapters' questions). The driving, the reference and the best times are unchanged.

### A lesson on a stage judged by the target its card shows, found on 2026-12-21 [fix]

The browser made the bar of a lesson on a stage twice, so the corners, the hairpins and the snow passed within some
43% more than the target shown; now within the target (`game.md`, The school in chapters). Passes kept from before
stand, as the user decided.

### The driving school in six chapters, asked for on 2026-12-21 [look]

As the user asked ("continue with the redo of the driving school according to the plan"): every lesson a step of one
of six chapters, LAUNCH, BRAKING, JUMPS, CORNERS, SNOW and SETUP, one row each on the school's list; Next step within
a chapter and Next chapter after its last; each chapter's notebook, with the game's own time beside the driver's best
where no stops are measured; and, as the user chose, the electric car's box on tarmac and the corners on Mars and Titan
dropped, 26 lessons where 29. The lessons keep their ids and passes (`game.md`, The school in chapters). The driving,
the reference and the best times are unchanged.

### The driving school's chapter on braking, asked for on 2026-12-21 [look]

A prototype of the school in chapters, as the user asked ("build the braking chapter prototype, including the quiz and
notebook ideas"): the box in seven variations, one row of the school's list and one screen that steps through them;
a guess before each but the first, whose answer the measured stops hold; a guide on the road where the car would stop
with the brake held, with a pad or the keys, within 2.2 m of where it stops; a notebook of the driver's stops from 40 km/h beside the car's;
the result's chart of the speeds along the strip (`game.md`, The braking chapter). The driving, the reference and the
best times are unchanged; the five boxes of the worlds keep their passes.
Then, as the user asked: the variations are steps ("Step 4 · The Moon", "Braking · step 4 of 7"); each question says
the stop it starts from and asks for the closest of three distances, so that a step can be taken with none before it;
the first step has one (from 80 km/h, where it stops in 7 m from 40); and the question is a dialog over the step's
screen at Start, with Skip, in place of a row of the screen.

### CRATER RIM for the Moon, asked for on 2026-12-17 [driving]

The user found the corners too tight for worlds with a low gravity. CRATER RIM has wide corners that turn less and five long
jumps: the electric car is below 40 km/h for 24% of it, where it was 94% (`stages.md`, CRATER RIM for the Moon).
After driving it the user asked for splits closer together (four, 82 s apart) and a quicker Moon rover (1.3 times the electric
car's power per tonne: 411 s on it, where it took 450 and the electric car takes 409).
Then DUNE CORRIDOR for Titan, as the user asked: over the dune's flank, 425 s where it was 702 (`stages.md`).
Then two new ones, as the user asked: NANEDI CANYON for Mars and ICE COAST for LHS 1140 b (`stages.md`).
After driving it the user asked for a stronger motor recommended there, and less of the electric cars' piercing whine on Titan: both done.
Then, as the user asked, the rallies and WORLD LINE on the new roads, four rallies in place of eight (`game.md`), and the
earlier calls on every road (`stages.md`).
Then, as the user asked on 2026-12-18, the stages on shelves: made for this world, under a dome, other worlds, your own and
the test tracks, each stage saying the world it is made for, and every world's own stage on every world (`menu.md`).

### The setup's preview, asked for on 2026-12-17 [look]

The setup's screen has a panel of the car's figures beside its rows, the same whatever row the keys are on: each
figure now and how far it is from Stock, lime where it differs, flashing as a step changes it (`menu.md`, The setup's
preview). As the user asked next, the lab's panel while driving has it beside it, and a lesson of the setup's screen
has it, against its setting as built. The driving, the reference and the best times are unchanged.

### The aero kit's mass, and the electric cars' motors and battery, asked for on 2026-12-17 [driving]

The kit weighs 18 kg, with the moments of its parts (`driving.md`, The kit's mass). An electric car's setup has its
motors and battery as one setting of five steps, each a share of the power for the world's gravity with a pack to
match, and as built (Stock) they are sized for the world, so the car is 300 kg lighter on the Moon, Mars and Titan and
360 kg heavier on LHS 1140 b; the setup's screen shows the car's mass (`cars-and-worlds.md`, The motors and the
battery as a setting). The school's lessons on the other worlds were measured again, and six bars moved
(`game.md`). The reference is unchanged; the best times go to v36. Still to judge in play: the steps by hand, above
all the larger ones, which the driver with keys could not hold.

### The tools on the graphics card, asked for on 2026-12-17 [tool]

The smoke and `tools/shot.mjs` draw on the graphics card by default, as the film did, and on the processor with `--cpu`
(`tools/chrome.mjs`; `testing.md`, The tools on the graphics card). The smoke takes about 3 minutes there.

### The choice drawn live in place of pictures, asked for on 2026-12-17 [look]

The menu's 154 stored pictures and `tools/pictures.mjs` are gone; the user chose the recommendation. The stage, the
world and the car chosen were already drawn behind the menu. A stage's tile has its route in place of its picture, the
cars' and the worlds' cards have none, and a portal's picture of the world past it is drawn by the view before the run
(`menu.md`, The choice drawn live in place of pictures; `portals.md`). The driving and the reference are unchanged.

### The fan car's fans, asked for on 2026-12-15 [driving]

A button for the fans (H, or R3): all of their force, off, half; their sound; and their force in the setup, from 50% to
400% of stock, the car built for it, held to what the air allows (`driving.md`, The fans' button). The user had felt no
strong difference under Titan's dome: measured there, stock takes 0.64 to 0.68 of the electric car's time, and 400% is
19 to 23% quicker again. The reference and the best times stay: with the fans at all of their stock force the car
drives as before.

### The portal track, asked for on 2026-12-15 [look]

WORLD LINE: five worlds in one run, through portals, at speed (`docs/notes/portals.md`). The user chose, from what was
proposed: open worlds, so cars that need no air; a best time for the whole, with a time on each world; no ghost or replay
across portals yet. The reference and the best times stay.

### The steps for later, built from 2026-12-14

The user asked on 2026-12-14 for the steps that can be built to be built. Where a step left something to decide, a
choice was made without the user and is listed under Decisions for the user.

- **AT.** "As built" is "Stock" in the car's setup [look], 2026-12-14: the preset, the middle step of each setting,
  the brakes' line and the recommendation's reasons; the code's names and the best times' keys as they were
  (`menu.md`, Stock).
- **AN.** Two of the lab's switches renamed [look], 2026-12-14: "Aerodynamics" and "Simulate boost pressure", where
  they were "Air on the body" and "Turbo lag"; the status line says "no aerodynamics" and "boost at once"
  (`testing.md`, The lab).
- **AS.** Back goes one level up in the menu, always [look], 2026-12-14: the top is the pause while a run is in
  progress and the home otherwise; Back is Resume on the pause and nothing on the home; a home reached one way goes up
  to the pause while a run is in progress; the result hides as before (`menu.md`, Back goes one level up).
- **AP.** Anti-lag moved from Assists to Setup [look], 2026-12-14: part of the choice (`antilag=0` in the address where
  it is off), a row of the setup for a car with a turbo, on in Stock and in the recommendation; one best time whatever
  it is, which says what it was set with; 4 and the d-pad no longer switch it (`game.md`, The anti-lag in the setup).
- **AQ.** The driving school's lessons shorter, with the assists fixed [look], 2026-12-14: the three at Standard and no
  anti-lag in every lesson; the school's own tracks (the box on 0.30 km of tarmac and of gravel, three jumps on 0.7 km,
  NORTH CUT's first 0.96 km, four hairpins on 1.0 km, FROST LINE's first 0.75 km); lessons 2 to 7 keep their passes
  apart (`game.md`, Shorter lessons, with the assists fixed).
- **AY.** Damage as a setting [look], 2026-12-14: Realistic, as before, or Gentle, a hit hurting the car as one at half
  its speed would; one of the page's settings on the Assists screen, one best time whatever it is, which says
  "Damage gentle"; Realistic the same to the last bit (`driving.md` and `game.md`, Damage as a setting).
- **BD.** Adaptation to the colour of the light, as a setting [look], 2026-12-15: Eye adaptation on the Options
  screen (first named Colour of the light), None (as before), Partial, Full or Over time (the default); von Kries in CAT02's cone space at the last step of each
  shader, the light's numbers as they were (`picture-and-sound.md`, The colour of the light).
- **BB.** What the chase camera hears [look], 2026-12-15: a camera outside the car hears as a microphone there would,
  nothing through the car and the air's way by 1 / r from 6 m, so nothing in vacuum; the cockpit and the bonnet hear
  the driver (`picture-and-sound.md`, What a camera outside the car hears).
- **BC.** The sound of the ground and of grip [look], 2026-12-15: the squeal, the spray and the crunch were there; soft
  ground is now heard by its soil (clods, mud, sand) and not as gravel or grass, and snow colder than −10 °C squeaks
  (`picture-and-sound.md`, The ground and the grip, heard). Not heard by ear.
- **AU.** No spectators on the other worlds, and cameras in their place [driving], 2026-12-15: groups on Earth only, in
  the open and under its domes; off Earth a camera on a stand where a group would be, which follows the car and is no
  obstacle; `BEST_VERSION` v25; the pictures off Earth taken again (`stages.md`, Cameras in their place off Earth).
- **AX.** Zones on the three of `STAGES` [driving], 2026-12-15: fields, villages and moor on NORTH CUT, FROST LINE and
  RIDGE ROAD, each forest in its first fifth; the reference recorded again (the autopilot the same to the last bit;
  the trouble race meets a fence's post); `BEST_VERSION` v26 (`stages.md`, Zones on the reference's three).
- **AW.** Obstacles with a height [driving], 2026-12-15: each tree, rock, post, pole, sign, gate and stone wall has a
  top as high as it is drawn, which a car whose lowest point is higher passes over; one that comes down onto a top lands
  there; a house's walls have none. The reference held, and every course on five worlds drove the same to the last
  figure; `BEST_VERSION` v27 (`driving.md`, Obstacles with a height).
- **Z.** A fence's post that gives way [driving], 2026-12-15: struck faster than 3 m/s it breaks, takes from the car the
  work to break it and its momentum (11 kJ and 14 kg, from a cedar post's crash test), hurts it as a hit at a quarter
  of the speed, and is gone with its rails for the rest of the run and in its replay; the reference recorded again
  (the trouble race breaks two posts); `BEST_VERSION` v28 (`driving.md`, Fences' posts that give way).
- **AV.** An aero kit in place of the wing alone [driving], 2026-12-15: every car is built with a splitter, a floor
  with a diffuser and the rear wing at half; the setup's row is "Aero kit", Off, Low, Medium (as built) and High; its
  numbers from the Porsche 911 GT3 RS's (2.1 m² of lift area at the steepest, 6.5 times its drag); as built its
  downforce is shared as the weight is; the floor presses only on the wheels; the pace knows the kit's air, so the
  autopilot and the rivals use it; recommended as built everywhere; the reference held (`RALLY_CAR` has no kit);
  `BEST_VERSION` v29 (`driving.md`, The aero kit; `menu-recommend.md`, The aero kit that is recommended). The menu's
  pictures of the cars, taken again with AL, show it.
- **AZ.** A fan car [driving], 2026-12-15: the fifth car, the electric car with two fans and skirts that press it down
  with the McMurtry Spéirling's 2,000 kg whatever its speed, by the share of its wheels on the ground; in other air as
  a fan's laws say (as the density in thinner air, held to its power in thicker), drawing 25 kW from the battery on
  Earth; set up for another gravity, the same share of its weight; its springs, brakes and tyres made for the load;
  the pace, the aids' speeds, the lock and the anti-lock know its force; on the Moon and Mars two cars run now
  (`driving.md`, The fan car). `BEST_VERSION` stays v29: no other car drives otherwise. Its brakes stopped it within
  the run-off after the finish, where a stopped car went into reverse and backed up the road: a car stopped there is
  held now (a commit of its own, which recorded the reference again: `reference.md`).
- **AL.** Rally cars made for each world [driving], 2026-12-15: a list of cars of their own (`WORLD_CARS`), each
  offered on its world alone, in its open air and under its domes; each the electric car made for its mass and its
  world, against what holds the electric car back there. The Moon rover, light and with less power, as the user
  chose (650 kg, 5 kW, the Roving Vehicle's size, no kit): the autopilot 3.5% slower, the driver with keys as quick
  and off the road once where the electric car was 6 times. The Mars rover (900 kg, no kit): as quick, off the road
  none of the times where it was 3 (since the wear, 27 times on RIDGE ROAD after one hit flattened both front tyres:
  `cars-and-worlds.md`). The Titan rover (0.57 of the drag, a warm pack, wheels 1 m across, the kit): 2.6%
  and 1.0% quicker, as often off the road. The high-gravity car for LHS 1140 b (discs 1.75 times as heavy, 60 kWh):
  as quick, its brakes at 544 °C on COL DESCENT where the electric car's reach 734 °C, past their fade. `BEST_VERSION`
  v30, as the Moon rover sits lower than it did (`cars-and-worlds.md`, Cars made for each world).

- **BA.** Tyres made for each world [driving], 2026-12-15: the treads wear by the work of their sliding, and grip less
  as the square of their wear; a set lasts about 110 km of gravel stages, so a stage takes up to a tenth of a tread; a
  rally carries the wear through a loop, and a new set and a spare are new; the HUD shows the most worn tread from a
  quarter worn. A world's tyres are made for its coldest hour: rubber, rubber for the cold on Mars, and on the Moon and
  Titan woven springs with titanium chevrons, as NASA's superelastic tyre after the Apollo rover's wheel, which grip as
  well cold and wear a tenth as fast, drawn with a tread of their own (`driving.md`, The tyres' wear). `BEST_VERSION`
  v32.

- **BE.** The lab's changes as a panel while driving [tool], 2026-12-15, as the user asked: the car, the world, the
  weather, the hour, the setup, the physics' switches and the aids on one list beside the picture, taken at once with
  no pause; I K and U O, or the d-pad, and Tab or B to put it away (`testing.md`, The lab's panel while driving).
- **AM.** The lab as a game mode of its own [tool], 2026-12-15: the home's tile Lab, practice on a test track (no new
  key of the address), where the pause's Car and World step in place, Setup and Physics open their screens, and
  Resume goes on at speed in the run built for the change (`carryRace` and `carryCar`, held bit for bit to the car not
  carried, and across every pair of cars and worlds to no hit and no jump); a car that does not run there is replaced
  by one that does, and the message says so; the pause's card has the figures of each way the car was (0 to 100 km/h,
  400 m, a stop from 100 km/h, the longest jump), side by side. Practice's setup is taken at speed too since. In
  practice the test tracks are the lab's (a time trial still has both, with best times), and the switches its row (`testing.md`, The lab as a game mode; `menu.md`, The lab's
  tile). As the plan had it: "a track or a scenario where the driver drives and changes every setting while driving
  (the car, the world, the setup and the parts of the physics that the lab switches), and sees what each does at
  once; with tests such as 0 to 100 km/h and braking."
- **AR.** The driving school extended to the cars, the worlds and the setup [look], 2026-12-15: the school in four
  courses. Basics, the seven lessons. The cars: the rear-wheel-drive car's quarter mile with no traction control,
  the front-wheel-drive car's hairpins, the electric car's box, and the snow in the four other cars. Five worlds, in
  the electric car: the box and NORTH CUT's first kilometre on each world, and the jumps on Earth, Mars and LHS 1140 b
  (on the Moon and Titan no speed the car reaches over them hurts it, so there was nothing to choose). Setup: THE
  GEARING, the car with its shortest gearing, which never reaches 200 km/h, and a row on the lesson's screen to set
  it; THE WING, the electric car on Titan with no aero kit on a bend of 180° (step 4's track that turns), where with no
  kit it must slow to 35 km/h to stay on the road and misses the bar, and with the kit it passes. A lesson names its
  car and its world; its result has its figure beside the lesson it repeats, the driver's
  best there or the game's own, and the snow in five cars side by side. Every bar was measured again, as the plan's
  table of 2026-12-14 predates the kit, the wear and the springs. The ride height, the springs, the brakes' balance
  and the differentials made no gap between their settings, measured on the tasks a lesson would use (a stop with no
  anti-lock at every pedal, the jumps, a circle on the open ground), nor the wing on Earth, so they have no lesson
  (`game.md`, Courses: the cars and the worlds; A lesson's result beside the one it repeats; The setup).
  As the plan had it:
  - **AR.** The driving school extended to the cars, the worlds and the setup [look]: the user asked on 2026-12-14,
    "Could we add more variations in type of vehicles/worlds and setups, to teach the driver the differences?", and
    chose what was suggested. The school becomes courses of lessons. A new lesson repeats a task that the driver knows
    from the basics with one thing changed, and its result says the figure beside the driver's own from the basic
    lesson ("Mars 121 m · your stop on Earth 44 m"). Today every lesson is Earth, clear, by day, in the four-wheel-drive
    car as built (`resolveLesson`). In steps, each a commit; AQ comes first, as its short tracks are what these lessons
    are driven on.
    Done on 2026-12-15 (`game.md`: Courses: the cars and the worlds; A lesson's result beside the one it repeats; The
    setup): steps 1 to 4. Step 3 has one lesson, THE GEARING: the ride height and the springs over the school's three
    jumps and the test track's six made no gap between the settings. Step 4 has one, THE WING on Titan, on one bend
    of 180°: on a circle of 40 and 60 m on the open ground the aero kit moved the speed held 0.7 to 3.2% on Earth and
    7 to 12% on Titan (none against the kit), the differentials 0 to 2.0%; the brakes' balance in a stop with no
    anti-lock at the best pedal 39.6 m at every step in the four-wheel-drive car and 43.2 to 46.3 m in the others on
    tarmac.
    Step 1 as below with these changes: the
    cars are four besides the four-wheel-drive car now that the fan car is one, and the snow is driven in all four; the
    rear-wheel-drive start is on tarmac, where flat out spins and the throttle is the lesson (on gravel flat out was
    quickest); the worlds' box is on gravel, and the jumps are not on the Moon nor on Titan, where no speed the car
    reaches hurts it.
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

    Measured on 2026-12-14 in Node (before the aero kit, the wear and the springs; step 1 measured again), one run each, flat out with no steering, the assists at Standard unless said, in a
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
  thing to choose, the pointer and the words; `menu-atlas.md`, What a world's card tells). The lab was a row of
  Practice until AM, which made it a tile of its own again on 2026-12-15.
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
