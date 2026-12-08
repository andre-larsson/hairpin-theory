# Hairpin Theory

A rally simulator for the browser, with gravity and air as settings. Point-to-point stages against the clock,
with pacenotes from a co-driver, on Earth, the Moon, Mars, Titan and a super-Earth, and under domes that hold
Earth's air.

**State: a game that can be played.** A menu chooses the stage, the world, the car, the weather and the hour.
There are rallies with a service and a choice of tyres, rivals, a setup for the driver, each stage the other way,
a stage of the day, and stages, worlds and cars of the driver's own. The car and the world (gravity, air density,
the oxygen in the air, the temperature) are inputs of the simulation, and the simulation is tested against answers
that physics gives without it. The cars: four-wheel drive with a turbo, rear-wheel drive, front-wheel drive, and
electric with a motor on each axle. The physics is meant to be real: a car may be built of materials or in ways
that do not exist yet, but nothing that nature forbids. So an engine that burns its fuel in the air runs only
where the air has the oxygen for it: on Earth and under a dome. Each world has its own land, light and sound. The
brakes, the motors, the tyres and the battery have their heat, and a hit breaks the part it lands on.

## Drive

Arrows or WASD to drive, Space for the handbrake, R to get back on the road (5 s), P to pause, Esc for the menu,
M for the sound. C changes the camera: behind the car, in the driver's seat, over the bonnet. Z and X look to the
left and the right while held, and both together look behind; the mouse, dragged over the picture, looks anywhere,
and its wheel moves the camera behind the car nearer or further off. After the finish, Enter drives the stage
again and V shows the run again: Space stops it, ← and → jump ten seconds, ↑ and ↓ change its speed, C its camera.
The car of your best run drives beside you as a ghost; G turns it off.

A gamepad drives too: the left stick steers, the triggers are the pedals, A is the handbrake, the bumpers shift,
Y is the camera, the right stick looks, Back gets back on the road and Start pauses. It is tested with a pad made
up in the browser, not yet with a real one. The address chooses a run as the menu does (`?stage=1&world=moon`),
and more: `?gearbox=manual` to shift with E and Q, `?auto=0.9` to watch the autopilot, `?camera=cockpit`.

Live at https://a403.space/hairpin-theory/.

TypeScript, Vite and three.js. Node 24.

## Run

```
npm install
npm run dev
```

Then open `http://localhost:5173/hairpin-theory/`. Opening `index.html` from disk does not work: the page is
built from modules.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Serves the page and reloads it on a change |
| `npm run check` | Typechecks the three projects. Vite does not typecheck |
| `npm test` | Runs the tests in Node, with no browser |
| `npm run build` | Writes the site to `dist/` |
| `npm run preview` | Serves `dist/` |
| `npm run smoke` | After a build: loads `dist/` in headless Chrome and fails on any error, drives the car with the keys and a gamepad made up in the page, goes through the menu, a rally and a replay, then runs a whole race on Earth by the autopilot and says how far it is from the reference. Needs `google-chrome` |
| `npm run record` | Records the reference again from this code. With `-- --check` it only compares |

## Source

| Folder | What is in it | May import |
| --- | --- | --- |
| `src/sim/` | The environment, the vehicle, the stage, the land around it, the physics of the car, the autopilot and its pace | Itself |
| `src/game/` | The race rules, the fixed step, best times, the menu's choices, rallies, rivals, the record of a run, its replay and the ghost | `sim` |
| `src/render/` | The picture, with three.js: the meshes, the textures, the shader, the stage, the car and the cameras | `sim`, `game`, three.js |
| `src/ui/` | The menu's screens and the readout of the race | `sim`, `game` |
| `src/input/` | The keyboard, the gamepad and the mouse | `sim`, `game` |
| `src/audio/` | The sound, made with WebAudio and no files | `sim`, `game` |
| `src/main.ts` | Puts the layers together and runs the frame loop | All of them |

`sim` and `game` have no browser and no Node in them, so the tests can run them in Node and the page can run
them in a browser. `npm run check` and `test/layers.test.ts` hold them to that.

## The reference

`test/fixtures/reference-earth.json` is what this code does with the four-wheel-drive car on Earth, on the three
stages: each road, every pacenote, the land and the scenery, a drive by the autopilot, a few short runs that do
what the drive does not (into a gate post, with keys and the handbrake, with the manual gearbox, onto the roof),
and whole races, one of them with every kind of reset and warning. `npm test` holds the code to it tick for tick
and to the last bit, so a change that is not meant to change the driving cannot. A change that is meant to is
recorded again with `npm run record`, in its own commit. The file began as Loose Gravel's, baked from its sources,
and this code reproduced it exactly before it was recorded from here. The numbers hold on the Node version that
recorded them, which the file records; Chrome computes a few last bits differently and still drives the same race
to the same tick.

## Credits

The typeface is Chakra Petch, under the SIL Open Font License (`src/fonts/OFL.txt`).
