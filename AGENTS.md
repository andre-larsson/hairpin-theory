# AGENTS.md instructions for hairpin-theory

<INSTRUCTIONS>
This file is the guide: the goal, the rules and where things are. Keep it under 20,000 characters. What a part does, where its numbers come from, what was measured and what is not done goes in `docs/notes/` (see Notes by topic): read the note of the part you change, and add to it there, not here.

- Goal: Hairpin Theory, a rally simulator for the browser in which gravity and air density are inputs to the simulation. TypeScript, Vite, and three.js as the only runtime dependency. Node 24 (`.nvmrc`).
- Its own game: it began as a port of a prototype, Loose Gravel, which is not in this repo. That is history. Nothing more is ported from it, it is not looked at and it decides nothing: a feature is designed for this game. Where a comment still names it, it says where a number was first chosen.
- State (2026-12-08): stages are driven against the clock on five worlds (Earth, Moon, Mars, Titan, LHS 1140 b) and under domes, in four cars (four-wheel, rear-wheel and front-wheel drive, and electric), with keys or a gamepad. There are a HUD while driving (since 2026-12-10), a menu over the whole page (a hub and its screens, a chart of the worlds with a world of the driver's own on it, a stage's route on its card, a setup recommended for the world), rallies with service and tyres, rivals, a setup and a build for the driver, stages the other way, a stage of the day, stages, worlds and cars of the driver's own, weather and hours, damage, heat, sound, best times, three cameras with a look that turns, glass in the cabin with a wiper and drops in rain, replays and ghosts. Not there: light adaptation to the colour of a star (see To do), a replay of a run from an earlier visit, a driver's hands in the cabin.
- Repository: GitHub Pages project site, published at `https://a403.space/hairpin-theory/` by `.github/workflows/pages.yml` on push to `main` (it runs the typecheck and the tests, then `npm run build`). After a push, check the Actions run and the live URL.
- Git: commit straight to `main`, and push after each significant change (a feature, a fix, a change to the driving, new findings in a note) once `npm run check` and `npm test` pass; a push deploys the site. A small change (a typo, a comment) can wait for the next push.

## Commands

- `npm run dev` serves `http://localhost:5173/hairpin-theory/`. `npm run check` runs three typechecks (Vite does not typecheck). `npm test` runs the `.ts` tests in Node as they are (about 40 s). `npm run build` writes `dist/`.
- `npm run smoke`, after a build, loads `dist/` in headless Chrome under `/hairpin-theory/` and fails on a script error, a console error, an error of the graphics card, a file that did not load or a request outside that path. It drives with the keys and a made-up gamepad, goes through the menu, a rally, the driver's own things, the cockpit, a replay and three frames of a short film, and compares a whole race (`?check`, `src/check.ts`) with the reference. It reads the open screen and the HUD as data from `window.hairpin.menu()` and `window.hairpin.hud()`. Its header lists its options: `--query`, `--wait`, `--size`, a `--…-shot` for each picture and `--menu-shots` for a folder of the menu's screens; `--ghost-shot` drives a short stage to a best time and takes some minutes. It needs `google-chrome` and is not in the workflow. Headless Chrome draws slowly, so a race there runs slower than the clock.
- `node tools/drive.ts` drives whole races in Node on every core and prints how each went: `--world`, `--gravity`, `--air`, `--cars`, `--stages`, `--drivers` (`auto`, `keys`), `--weather`, `--hour`, `--wing`, `--reverse`, `--setup earth`, `--pack none`; for testing, `--aids 0`, `--aid`, `--hits` and `--trace out/run.csv` (one race as a table). Use it before and after a change to the driving.
- `node tools/shot.mjs out/x.png [--query …] [--keys Escape,ArrowDown,Enter] [--size 390x844] [--eval …]`, after a build, takes one picture of the page after some keys: use it to look at a screen.
- `npm run record [-- --check]` records the reference again from this code, or compares it.
- `node tools/film.mjs`, after a build, makes a 15 s trailer with the game's own engine (`out/film.mp4`; `?film`, `src/film.ts`). `--preview 15` gives every 15th frame as pictures. It needs `google-chrome` and `ffmpeg`.
- For testing the handling: `?debug` (or T) shows the testing mode, a panel of the steering, the wheels, the forces, the speed against the pace and the hits; `?aids=0`, `?aid`, `?curve`, `?slow` change the driving and keep no best time (`docs/notes/testing.md`).
- For a picture of a place: `?at=1200` starts 1200 m along the stage, `?camera=cockpit`, `?look=90` (degrees to the right; 180 is behind), `?auto=0.9` lets the autopilot drive. The header of `src/main.ts` lists every key of the address.

## Layers

- `src/sim/` (stage, land, car, physics, pace) and `src/game/` (race rules, fixed step, best times, the driver's settings for the page, the choice, the menu's screens, the chart of the worlds, a stage's route and the recommended setup as data, rally, rivals, daily and own stages, the record of a run and its replay, the ghost) run in Node with no browser. They import nothing from outside themselves: no DOM, no Node API, no package. `tsconfig.headless.json` has neither DOM nor Node types, so `npm run check` fails on such a name there.
- `src/render/` (three.js), `src/audio/`, `src/input/` and `src/ui/` may import sim and game, and not each other. `src/main.ts` puts them together; `src/check.ts` is the smoke's race. `test/layers.test.ts` holds the import rules; a new folder under `src/` needs a line there.
- In render, only `gl.ts`, `stage-view.ts`, `car-view.ts` and `view.ts` are three.js, and `textures.ts` draws with a 2D canvas. The rest (meshes, models, the light, the camera, the dust, the rain, the glass) is numbers and typed arrays, so the tests run it. In audio, only `sound.ts` and `engine-worklet.ts` (the engine model on the audio thread) are WebAudio. In input, `keys.ts` and `pointer.ts` listen to the browser; `pad.ts` and `look.ts` are numbers. Keep a new part's arithmetic out of the file that touches the browser.
- The race says what happened as events (`race.events`) and never shows or sounds anything. Whoever shows the race reads the events and empties the list; the recorder reads them first and leaves them.
- What draws or sounds a car takes a `Seen` (`physics.ts`), not a `Car`: the fields that the picture and the sound read. A replay fills a `Seen` from its record. A field that a view starts to read must be named in `Seen`, and the replay (`game/replay.ts`) must then say where it gets it: from the record, or from the car that drove.

## Rules

- TypeScript: Node runs these files as they are. Only syntax that can be erased (no `enum`, no parameter properties, no namespaces), `import type` for types, relative imports written with `.ts`. `noUncheckedIndexedAccess` is on: a `!` after an indexed read says that the index is in range, and a lookup that can miss gets a guard, not a `!`. ESLint is not set up (typescript-eslint does not accept TypeScript 7 yet).
- The reference: `test/fixtures/reference-earth.json` is this code's own regression record, the three stages of `STAGES` on Earth with `RALLY_CAR`, exact to the last bit, tick for tick. A change that is not meant to change how the car drives must leave it as it is (`npm run record -- --check`): do not regroup arithmetic or change an array's type in sim, and read a number that moves into an argument in the same place of the same expression. A change that is meant to change the driving is a commit of its own that records the reference again, looks at what changed in it and says why. Never edit the file by hand. So that the reference holds, `RALLY_CAR` has no centre of pressure and no tyre heat, and new stages go in lists of their own (`STAGES` stays the three; `COURSES` is the page's order, which old addresses number).
- Determinism: the numbers hold on one engine. Chrome's `Math.sin`, `cos`, `tan`, `atan`, `atan2` and `exp` give other last bits than Node's, and recorded inputs replayed on another engine end kilometres away. A driver that reacts stays close across engines. So recorded inputs are a test fixture for Node only, and whatever a player sees of another run (a replay, a ghost, a rival) is recorded places or times, never inputs.
- Realism, as the user set it: the physics is meant to be real. Materials and ways of building that do not exist yet are allowed (tyres that grip at −180 °C, motors that keep cool in vacuum); what the laws of nature or chemistry forbid is not. So a combustion engine runs only where the air has the oxygen for it; a car that carries its own oxygen, as a submarine's engine does, is possible in nature but was not wanted. A number that is chosen and not measured says so where it is, and a fact about a world is looked up before it goes into the code; say how it was read (the paper, a summary, from memory).
- The car and the world are arguments: `makeCar(stage, vehicle, environment)`, `buildPace(road, vehicle, environment)`. No number in sim or game may assume Earth or one car. A number chosen for the driver on Earth is written as chosen and scaled so that on Earth the scale is exactly 1 (`docs/notes/cars-and-worlds.md` has the rules); `setUpFor(vehicle, gravity)` makes the car for another gravity.
- Best times: `src/game/best.ts` keeps them under a version (`BEST_VERSION`). Raise it when a change alters the driving anywhere, and say why in the comment there. Ghosts are kept under the same version and go with it.
- Tests hold a part to an answer that does not come from the part: a closed form, a law written out again in the test, a count. After a change to the driving, put a small error in on purpose and see that a test fails.
- Checked means seen: say what was looked at in headless Chrome and what was not. The user played on 2026-12-09 with a gamepad on an RTX 4090, in Chrome and Firefox, and judged the sound by ear (`docs/PLAN.md`); a weak graphics card, Safari and a phone have not been checked.

## Where things are

- The page's keys and the address: the header of `src/main.ts`. The choice and its address: `src/game/choice.ts`. The menu: `src/game/menu.ts` (a state, the keys, and each screen as data), drawn by `src/ui/menu.ts`; the chart of the worlds: `src/game/atlas.ts` and `src/ui/atlas.ts`; a stage's route: `src/game/route.ts` and `src/ui/route.ts`; the recommended setup: `src/game/recommend.ts`; a rally's screens: `src/main.ts`; the HUD and the brief: `src/ui/hud.ts` (as data, with the keys by the device that drives), drawn by `src/ui/readout.ts`.
- Stages: `src/sim/stage.ts` (the lists, the road, its parts, the surface map, the ground), `src/sim/world.ts` (the land and the scenery), `src/sim/land.ts`, `src/game/daily.ts`, `src/game/own.ts`.
- The car: `src/sim/vehicle.ts` (the numbers, `setUpFor`, `withWing`, `withTune`, `withBuild`), `src/sim/physics.ts` (the step, damage, heat, the battery), `src/sim/soil.ts`, `src/sim/pace.ts` (the reference speeds, which the autopilot and the rivals go by), `src/sim/environment.ts` (the worlds, the weather and the hours).
- The race: `src/game/race.ts`; a rally: `rally.ts`; rivals: `rivals.ts`; the record and the replay: `replay.ts`; the ghost and its store: `ghost.ts`.
- The picture: `src/render/light.ts` (each world's light), `gl.ts` (the shaders), `models.ts` (the car, its cabin, the scenery), `camera.ts`, `glass.ts` (the panes, the wiper, the drops), `dust.ts`, `rain.ts`, `far-land.ts`, `view.ts`.
- The sound: `src/audio/mix.ts` (the numbers), `air.ts` (the gases), `engine-model.ts` (the engine, sample by sample) and `voices.ts` (each car's engine and pipes), `sound.ts`.

## Notes by topic (`docs/notes/`)

- `reference.md`: what the reference holds and how it is recorded, the determinism findings as measured, the accuracy tests, and the validation against real cars and the literature (a draft).
- `cars-and-worlds.md`: the rules for the environment and the vehicle, the four cars, what was measured on each world, LHS 1140 b, and a stage, a world and a car of the driver's own.
- `driving.md`: tyre lag and the heap, reaction torque, the centre of pressure and the wing, damage by part, grip along the road, the soils, the tyres' heat and the battery, the brakes' and motors' heat, cold and the battery's pack, where a wheel meets the ground.
- `picture-and-sound.md`: the light of each world, rain, fog, night, a low sun, a storm of dust, the dust the wheels throw, the land of each world, the sound.
- `stages.md`: the domes, the mountain stage, more in the road and jumps, each stage the other way, the stage of the day, courses on a world's landforms.
- `game.md`: the choice and its address, a rally, the rivals, the driver's setup.
- `hud.md`: the HUD and the brief, what each shows and when, the keys by the device, and what was seen.
- `menu.md`: the menu's screens, keys and look, and what was seen; `menu-atlas.md`: the chart of the worlds; `menu-route.md`: a stage's route; `menu-recommend.md`: the recommended setup and what was measured for it.
- `cameras-replays-ghosts.md`: the cameras and the look, the cabin and its glass, the record of a run, the replay, the ghost and its store.
- `testing.md`: the tools for testing the handling (steps 9 to 16 of `docs/PLAN.md`): the testing mode (`?debug`, T) and what it shows, the options that switch things off, the hits, the trace of a run.
- `film.md`: the trailer, its scenes, cameras, cuts and title, and its options.
- A note's "see" names a section of any note. "The plan's step", in code and in the notes, is a step of the plan of 2026-12-08: 1 tyre lag and the heap, 2 reaction torque, 3 the centre of pressure and the wing, 4 damage by part, 5 grip along the road, 6 the soils, 7 tyres and energy (all in `driving.md`); 8 conditions (`picture-and-sound.md`); 9 more in the road (`stages.md`); then the menu; 10 a rally and 11 the rivals (`game.md`); 12 the stages the other way, the stage of the day and the courses on a world's land (`stages.md`), and the driver's setup (`game.md`).

## To do

- The plan from the user's playtest of 2026-12-09, in order, with what each step touches: `docs/PLAN.md`. Start a step when the user says so.
- Light adaptation, as the user asked on 2026-12-07: the exposure (`lightAt` in `light.ts`) adapts to the light's brightness and not to its colour, so snow under LHS 1140 b's star is tan and Titan's light is orange. An eye adapts to the colour too (von Kries). To decide: how far, whether it comes in over time, and on which worlds. The light's numbers stay physical; the adaptation belongs in the last step, where the picture is made.
- What each note lists under "not done" or "limits".

## Notes

- The site lives under `/hairpin-theory/`. Keep paths relative and let Vite place the files: `index.html` and the CSS refer to files in `src/`. Opening `index.html` from disk does not work.
- The typeface is Chakra Petch (SIL Open Font License, `src/fonts/OFL.txt`). `out/` is for local output and is ignored.
</INSTRUCTIONS>
