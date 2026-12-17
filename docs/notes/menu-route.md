# A stage's route as a small map

Made on 2026-12-08 for the menu's cards (the stage, the hub). `src/game/route.ts` makes the numbers, `routeOf(stage,
samples?)`; `src/ui/route.ts` draws them, `drawRoute(el, route)`, as SVG; `src/route.css` has its styles, all under
the class `route`. `test/route.test.ts` holds it to the stage's own road.

What it shows: the road's middle from the start line to the finish, seen from above with north up and its shape
kept, in frost; the start as a lime dot, the finish as a chequer of four squares; the splits as ticks across the
road, edged in ink so that they show where the road winds close; past a change of ground (`RoadDef.change`, from
`Road.parts.change.s` on, as `groundAt` has it) the road in `--quiet`, on the map and on the profile. Under the map a
scale bar of 1, 2 or 5 times a power of ten, at most a fifth of the map's width, and the road's height from the start
to the finish as a thin filled profile, with the metres it climbs and descends beside it (under it, narrower than
18rem: a container query).

Its numbers:

- The samples are evenly spaced along the road, one every 5 m or less (`ROUTE_STEP`, chosen): the tightest hairpin,
  15.5 m round, has about ten round its half turn, and the chord between two passes 0.2 m inside the road. Measured:
  no road sample between the lines is more than 0.17 to 0.21 m from the line, on every course both ways and on three
  days' stages; the test holds it under 0.3 m. A 10 km stage has 2001 samples; `routeOf` takes a few milliseconds.
- The splits are where the race takes them (`race.ts`: at even parts of the way from the start line to the
  finish: thirds, or a stage's own `StageDef.splits`); `splitShares` in `stage.ts` gives them to the map, the strip and
  the arches.
- Climbed and descended: every rise and every fall of the road's middle between the lines, sample by sample (every
  2 m). So the road's small waves count: north-cut rises 23 m from its lowest to its highest point but climbs 78 m
  and descends 70; col-descent descends 719 m and climbs nothing.
- The profile is fitted into 0 to 1, but drawn at full height only where the road rises `PROFILE_LEAST` (40 m,
  chosen) or more between its lowest and highest points: a road that rises less fills that share of it, so the domes'
  4 to 7 m look flat beside a stage that climbs. `Route.rise` is those metres.
- The map is at most as tall as it is wide. The open stages run north by their layout (`layoutStage`), so most maps
  are tall and narrow in a square (ridge-road is 0.08 as wide as it is tall); a route that runs east and west is
  drawn in a box as tall as it is (at least a fifth of its width). Make it smaller by its element's width, not by a
  `max-height` on the map: the scale bar is a share of the element's width.

Looked at in headless Chrome (a page of its own, not kept, drawing every course of `COURSES` on Earth's land, the
other way and on Mars's land, the courses on the Moon's and Titan's landforms, three days' stages and three of the
driver's own) at 13, 14, 19 and 22rem wide. Not looked at: in the menu's cards (made at the same time, by another
part), a real graphics card, Firefox and Safari.

Not done: the splits are not marked on the profile, and nothing on the map says which way north is (it is always up).

Since the join: where everything is drawn (`routeDrawing` in `src/game/route.ts`: the fit into a map 100 wide, the
two grounds' parts, the splits' ticks, the scale bar's share, the height's line) is numbers that `test/route.test.ts`
holds; `src/ui/route.ts` only makes the elements from them.

The HUD's progress (2026-12-11, `docs/notes/hud.md`) is the same road unrolled: `stripOf(road)` takes `routeOf` at
`STRIP_SAMPLES` (201) samples and gives, up a strip 100 tall, the way along the road, and across it the road's distance
from the line between its ends, at one scale or narrower (`STRIP_WANDER`); `stripAt` is the place a share of the way
along. Drawn at one scale the courses on Earth's land would reach 3.6 (ridge-road) to 16 (mill-race) to a side, and
crater-rim on the Moon's 29. Against 4001 samples, 201 put the line at most 0.13 of its units off (ridge-road), on every
course both ways.
