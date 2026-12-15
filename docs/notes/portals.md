# The portal track

Asked for on 2026-12-15: "a special track, where different worlds are chained together continuously using portals
between worlds/existing tracks". The user chose from what was proposed: open worlds, so that only a car that needs no air
runs it; a best time for the whole with a time on each world; no ghost and no replay across portals yet.

## What is driven

- WORLD LINE (`PORTAL_TRACKS` in `src/game/rally.ts`): the first part of NORTH CUT on Earth (gravel, 2.2 km), CRATER
  RIM on the Moon (1 km), FROST LINE on Mars (frost, 1.5 km), DUNE CORRIDOR on Titan (1.2 km) and RIDGE ROAD on LHS
  1140 b (tarmac, 3.2 km): 9.1 km. One countdown, one clock. The courses, their order and their shares (`LegDef.share`)
  are chosen.
- It is chosen where a rally is: `Choice.rally` holds its id (`?rally=world-line`), and `EVENTS` is the rallies and the
  portal tracks. So it fixes its stages, refuses a car and keys its best time as a rally does (`rallyKeyOf`). It is not
  in `RALLIES`: no tyres to choose, no service, no rivals, not in the Rally list. The home has a tile, Portals.
- The cars: the electric, the fan car, and those made for one world (the three rovers and the high-gravity car), which
  elsewhere are offered on their own world alone. Each is set up for each world's gravity, as in a rally.

## Through a portal

- Each stage is a race of its own with a `leg` (`race.ts`). At its line the race says `portal` and sets `out`; whoever
  steps it makes the next stage's race and calls `goThrough` (`src/game/portals.ts`), in the page and in the tests alike.
- `throughPortal` (`physics.ts`) is `carryCar` and then a turn: what has a place or a direction goes from the frame of the
  ground and the road under the car to the same frame on the other side. The car keeps its speed, slide, lean, spin,
  height over the ground and place across the road (no nearer the edge than 1 m); its damage, treads and charge; the
  heat of its brakes, motors and pack. Its tyres are the new world's: their heat stays where both worlds' tyres are of one
  material, else they start at that world's temperature.
- Past the portal's posts a car has missed it: 10 s, as off the road, and it stands on the road on the other side.
- **The speed.** At Earth's speed a car never makes the Moon's first corner: its brakes have a sixth of the grip there. So
  `planLegs` works back from the last stage what each road lets a car come in with, and the pace (and the autopilot)
  comes to the portal no faster (`buildPace`'s `through`). The co-driver calls it where it is less than the road
  before allows: "PORTAL · 40 KM/H". The electric car: 42 km/h onto the Moon, 52 from Mars onto Titan.
- With no `through`, `buildPace` is as it was, to the last bit: the reference is unchanged, and `BEST_VERSION` too.

## The picture and the page

- A portal is the gate's two posts and a beam, and between them a sheet (`src/render/portal.ts`, its shader in `gl.ts`)
  that shows the menu's picture of the next stage, its sky and far land, with slow waves and a lime rim. It is a
  picture of 480×270 and not the next stage drawn live: the view holds one stage. The sheet at a stage's start faces
  on along the road, with the world behind, so nothing is between the camera and the car as it comes out.
- All five stages and their pictures are built before the count (`buildTrack`, `View.prepare`), so nothing is built at a
  portal. A flash in lime covers the change, a weaker and slower one for a driver who asks for less motion.
- The HUD's split is "Portal 1" with the best run's difference, the strip is the stage's own, and the message names the
  world, its gravity and the time. The result has the time on each world against the best run's there.

## Measured

- The autopilot at 0.9 of the pace, in Node, no reset in any car: the fan car 9 min 20 s; the Titan rover 10:31, the
  electric and the high-gravity car 10:37, the Mars rover 10:52, the Moon rover 11:10. The electric car's
  parts: 101, 135, 132, 150 and 119 s; it ends with 74 % of its charge. The test's driver with keys at 0.85 comes through
  every portal too, and crashes on LHS 1140 b's ridge in four cars of the six.
- Building the five stages: 0.6 to 0.85 s in Node, before the pictures.
- At a portal, in headless Chrome with a software renderer, the page has no task over 50 ms at any of the four. Before
  `warm` (`view.ts`), which sends each stage's buffers to the graphics card before the count, the one to LHS 1140 b
  had one of 0.44 s, all of it an upload.
- The load before the count is longer for it: there 11 s against 4 s for one stage, 3.2 s of it the uploads, which a
  software renderer does on the processor; the page's own work on it is about a second more.
- `test/portals.test.ts`: the car before and after each portal (speed, slide, heading, yaw, height, place, damage, wear,
  charge, heat), no blow or throw for 1.5 s after it, a missed portal, the plan against the tyres' braking, and the whole
  track on one clock. The smoke goes through the first portal and starts again.

## Seen

In headless Chrome, at 640×360: each of the four portals from the chase camera, before it or after it, with the next
world's sky in it; the way back through the first two with `?look=180` (from the Moon, the Earth's forest); the cockpit
as it comes out on Mars; the flash, stopped 0.08 s in; the finish and the result's table. At 1280×720: the first portal
from 10 m, the home with its tile, the pause. As data: Retry back on Earth, V's answer, Restart from the pause.

Not seen: a hand on it, with keys or a gamepad; the flash as it moves; the sound as the air changes; a missed portal in
the page (tested in Node); a real graphics card, on which all five stages are held at once (7198 geometries against
1138 for one stage; the memory was not measured).

## Not done

- A ghost and a replay across portals: a record is of one car on one stage. V and G say so.
- The next world drawn live through the portal. Rivals. A track of the driver's own.
