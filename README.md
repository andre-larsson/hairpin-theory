# Hairpin Theory

A rally simulator for the browser, with gravity and air as settings. Point-to-point stages, pacenotes from a
co-driver and a clock, as in Loose Gravel, the prototype it follows. The aim is to drive the same stages on
other worlds and in other vehicles.

**State: three stages can be driven with keys, on Earth, the Moon, Mars and Titan, in four cars.** Stages,
pacenotes, the four-wheel-drive car, the autopilot and the race rules began as Loose Gravel's, and the picture is
Loose Gravel's look drawn with three.js. The car and the world (gravity, air density, the oxygen in the air) are
inputs of the simulation, and the simulation is tested against answers that physics gives without it. The cars:
four-wheel drive with a turbo, rear-wheel drive, front-wheel drive, and electric with a motor on each axle. The
physics is meant to be real: a car may be built of materials or in ways that do not exist yet, but nothing that
nature forbids. So an engine that burns its fuel in the air runs only where the air has the oxygen for it, which
of these worlds is only Earth, and on the Moon, Mars and Titan only the electric car runs. On another world a car
is set up for its gravity: springs, dampers, engine or motors and brakes, so that it drives there as it does on
Earth, only slower. The land and the sky are still Earth's. There are no menus, no sound and no replays
yet.

## Drive

Arrows or WASD to drive, Space for the handbrake, R to get back on the road (5 s), C for the camera, P or
Escape to pause (and, paused, Enter to start the stage again), Enter to drive the stage again after the finish.
The race pauses by itself when the page is hidden or loses the keyboard. A gamepad drives too: the left stick
steers, the triggers are the pedals, A is the handbrake, the bumpers shift, Y is the camera, Back gets back on the
road (paused, it starts again) and Start pauses. The gamepad is tested with a pad made up in the browser, not yet
with a real one. The panel has links to the stages, the worlds and the cars. The address
chooses the rest: `?gearbox=manual` to shift with E and Q, `?auto=0.9` to watch the autopilot, `?setup=earth` to
drive a car on another world as it is on Earth (its motors spin the wheels on the Moon). The electric car has one
gear: D, and R when you hold the brake at a standstill. The cars have traction control, and the automatic gearbox
goes by the speed of the car, so wheelspin does not shift it.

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
| `npm run smoke` | After a build: loads `dist/` in headless Chrome and fails on any error, drives the car with the keys, pauses and starts again, drives with a gamepad made up in the page, follows the link to the Moon (where only the electric car is offered), then runs a whole race on Earth by the autopilot and says how far it is from the reference. Needs `google-chrome` |
| `npm run record` | Records the reference again from this code. With `-- --check` it only compares |

## Source

| Folder | What is in it | May import |
| --- | --- | --- |
| `src/sim/` | The environment, the vehicle, the stage, the land around it, the physics of the car, the autopilot and its pace | Itself |
| `src/game/` | The race rules (countdown, clock, pacenote calls, splits, resets, finish, standings) and the fixed step | `sim` |
| `src/render/` | The picture, with three.js: the meshes, the textures, the shader, the stage, the car and the cameras | `sim`, `game`, three.js |
| `src/ui/` | Menus and the driving display. Today: a readout of the race | `sim`, `game` |
| `src/input/` | The keyboard and the gamepad | `sim`, `game` |
| `src/audio/` | Not there yet | `sim`, `game` |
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
