# Stages

The courses besides the reference's three: under a dome, the mountain stage, more in the road and jumps, each stage
the other way, a stage of the day, and courses on a world's landforms; sprints; and the things beside the road.

## Courses under a dome

`DOME_STAGES` in `stage.ts`: `crater-ring`, 2.6 km of sealed road in a dome of 600 m radius, and `basalt-yard`, 2.2 km
of gravel in one of 560 m. The user asked for them to give more choice on the other worlds, and they follow the Doc
"Rallying and Car Engineering at Different Gravity": a 10 to 30 km stage is too long for one dome, but a domed crater
holds a short course. They are not in `STAGES`, which stays the reference's three, and the page numbers them after it
(`COURSES` in `stage.ts` is every course, in the page's order). `underDome(world)` is the world's gravity with Earth's
air at sea level, and `underDome(EARTH)` is `EARTH`. Every engine runs there, so on the Moon, Mars and Titan the
combustion cars can be driven only under a dome. `layoutDome` lays a course with the corners and straights of
`layoutStage`, but without its rule that the road keeps going north. Each piece is walked before it is laid: it must
stay `DOME_WALL` (70 m) inside the dome, and 28 m from road laid 120 m or more before it. Near the wall the road turns
toward the middle. A layout that boxes itself in is dropped, and the next seed is tried (crater-ring took 2 tries,
basalt-yard 27). The traced road is held to the same wall. A car is put back on the road 38 m from it (`OFF_ROAD` in
`race.ts`), so it never reaches the wall, and the wall is not in the simulation. Under a dome, land is built over the
whole floor; far from the road it takes the road's mean height (`FAR_WEIGHT` in `world.ts`). There is no forest and no
snow. Measured on 2026-12-07, with each car set up for the world (`test/domes.test.ts` holds a part of it). Under a
dome on every world, the autopilot at 0.9 finishes both courses in every car with no reset and no damage, in 1.11 to
1.16 times the pace. With keys at 0.85, every car finishes in 1.15 to 1.32 times the pace with no reset, except for
one each: the rear-wheel-drive car on basalt-yard on Earth, and the front-wheel-drive car under Titan's dome. The pace
under a dome is Earth's pace, slower by the square root of the gravity ratio, as in the open air. Drawn: the shell
(`buildDomeMesh`), a shallow cap (it rises a third of its radius) in 10 rings and 48 ribs. Its rim is on the lowest
land at the wall, with a skirt that goes 40 m into the land. Under it, a floor of basalt dust (`L.REGOLITH`; since
2026-12-12 it drives as the world's soil off the road, `domeFloor` in `land.ts`, driving.md: Off the road under a
dome), and clean air. All of the floor is drawn, and the camera sees as far as the far wall.

Until 2026-12-14 the panels were frosted: they spread the world's sunlight evenly, with no beam and no hard shadow,
and on Titan lamps of sunlight's colour lit the dome, so every dome's sky was white and outside it nothing was drawn.
The user asked then whether that was real ("Maybe should e.g. be darker to show real moon sky, or more red/orange to
show real Titan sky"). It was an assumption, not a fact: a dome may be glazed either way. Since then the glass is
clear (as the user suggested):

- The light inside is the world's (`lightAt` with `dome`: the beam, the sky, its colours and the exposure as in the
  open), in the clean air inside, whose haze over a distance is Rayleigh's at sea level. The glass takes a share of
  every light alike, which the exposure takes back, so it is left out. On the Moon the sky is black and the sun's beam
  casts hard shadows; on Titan the sky is orange and its dim light lights the floor, with no lamps; Mars's sky is
  pink, Earth's has its clouds, and LHS 1140 b's is dark under its red star. The weather and the hours are still not
  offered under a dome.
- The shell (`buildDomeMesh`, which gives `frame` and `glass`): a footing of concrete from the skirt's foot to 4 m
  over the lowest ground at the wall (`DOME_FOOT`); clear glass from there to the top, which reflects a little of the
  light inside (alpha 0.1, `DOME_GLASS`, lit by the sky and the ground and not by the beam, which goes through it);
  and a frame of a ring at the footing's top and at each ring of glass, and the 48 ribs, each member 1.2 m wide
  (`DOME_MEMBER`), 0.3 m inside the glass. Every face faces in. Neither the frame nor the glass is in the sun's depth
  map: the beam comes through, and the frame's shadow is left out. The glass is drawn before the rest that is laid
  over the picture (`renderOrder` −1). All sizes and the alpha are chosen.
- The land outside is drawn through the glass: the far land (`buildFarLand` with the world's land, in its look; the
  dome's floor is planted), out to 6 km, none of it over the floor. Its haze is the clean air's inside, so on Titan
  the land outside is clearer than it would be.
- `test/light.test.ts` holds the light under a dome to the open's, field by field, and the Moon's black sky and
  Titan's orange one; `test/domes.test.ts` holds the shell (the footing into the land and as wide as the dome, the
  glass from the footing's top to the top of the sphere written out again, every triangle facing the sphere's middle,
  the glass's alpha) and the far land (the world's ground, none of it within 60 m of the wall inside). Errors put in on
  purpose: the beam left out under a dome failed two tests, and the shell wound outward one.
- The menu's ten pictures of CRATER RING and BASALT YARD were taken again. Seen in headless Chrome at 1280×720: CRATER
  RING on the Moon (a black sky over the frame, the car's shadow on the floor) and looking back, on Titan (an orange
  sky) and BASALT YARD on Earth (its clouds), and the ten pictures beside the old.

## Mountain stage

Mountain stage, as the user asked on 2026-12-07 ("add a mountain stage with a long descent"): `MOUNTAIN_STAGES` in
`stage.ts`, `col-descent`, 10 km of tarmac down a valley from a col, as on the Rallye Monte-Carlo. It is modelled on
the Col de Turini from La Bollène-Vésubie: 15.3 km at 7.2% on average and 9% at most (Komoot,
https://www.komoot.com/highlight/164289; Wikipedia, https://en.wikipedia.org/wiki/Col_de_Turini). The road falls 719
m in its 10 km (7.19%), 7.7% in its steepest kilometre and 9.7% over its steepest 50 m, and never climbs; it is laid
by `layoutStage` with `climb: -0.072`, and has 92 corners called (5 hairpins, 8 square) and one crest. Its valley
(`StageDef.valley`, `valleyWall`): from 30 m off the road the land rises at up to 45% toward 700 m above it, in the
stage's land and in the far land, which carries the valley's floor on past both ends of the road, falling as it
does. It is in the page's row of stages, numbered after the domes (`?stage=5`), so that old addresses hold; `STAGES`
stays the reference's three. Measured on 2026-12-07 (`node tools/drive.ts --stages col-descent`, each car set up for
the world): on Earth the autopilot at 0.9 finishes in every car with no reset and no damage in 1.11 to 1.12 times
the pace (its pace is 420 s for `RALLY_CAR`), the hottest brake 312 to 417 °C; the driver with keys at 0.85 in 1.15
to 1.16, 278 to 374 °C. At the pace itself the autopilot takes 1.01 to 1.03 times it, with the brakes at 393 to 510
°C (the four-wheel-drive, rear-wheel-drive and electric cars); at 1.05 the four-wheel-drive and the electric car hit
the scenery and did not finish. A driver who drags the brakes (a fifth or a third of the pedal whenever off the
throttle) is 1% slower and 16 to 35 °C hotter. No brake fades on Earth at these paces: a descent at 7% asks more of
the brakes than the flat stages (325 °C at most) but not the 650 °C where the pads fade. On the Moon, Mars and Titan
the electric car drives it with no reset (Mars 407 °C, the Moon 253 °C, Titan −164 °C); at 2 g (`--gravity 19.62`)
every car finishes with no reset in 1.11 to 1.16 times the pace, with its hottest brake at 586 to 791 °C: past the
fade (650 °C) in every car but the rear-wheel-drive one. `test/mountain.test.ts` holds it. Since the plan's step 5
it has patches of ice and is damp under its trees, and the measurements above were made before. Its finish is on the
slope, where a car that stopped after the result rolled or backed off (see the race's parked phase in `race.ts`):
the car is held as at the start line once it has stopped. Checked in headless Chrome by eye on Earth, at the start
and 7 s into the stage; not at the bottom.

## More in the road, a change of surface, and jumps by the speed and the gravity

A `StageDef` may ask for more in its road (`road`, a `RoadDef`), placed from random streams of their own after the
road's own (`buildParts`, `layLacets`, `partsPlaced` in `stage.ts`; `partsTerrain`, `partsScenery` in `world.ts`); the
reference's stages and the other courses do not ask, and nothing of them runs another way (`groundAt` and the pace
look at `st.parts` only where there are parts). The parts, every number chosen: dips (0.5 to 0.9 m deep over 32 to 44
m, shaped as a crest upside down; the pace takes one no faster than adds `DIP_LOAD`, once the gravity, to the load: at
the bottom the road bends up by κ = h π² / 2w², and the wheels carry m (g + v²κ)); stretches of bumps (8 to 14 cm over
6 m, one every 10 to 13 m, over 40 to 70 m; not in the pace); narrow places (2.3 m to each side over 30 to 70 m);
bridges (2.5 m to each side over 16 to 26 m, with parapets of stones 0.34 m across, one a metre along each edge, that
stop a car, over a gully 4 to 7 m deep that runs across the road and fades out 80 to 120 m from it; no ditch on the
bridge; the gully is land and its slopes fall from the parapets, so the bridge is drawn as a causeway, and there is no
water); drops (the land falls 10 to 16 m beside the outside of a corner, from 2 to 14 m off the edge, and comes back
up 90 to 150 m out to meet the far land; no ditch there); junctions (at a corner of grade 1 to 3 after a straight of
40 m or more, a side road goes on straight from the corner's start for 70 m, 2.5 m to each side, levelled from the
road's height at no more than 8%; it is road ground to the tyres, `onSideRoad`, drawn with the road's texture on the
land and across the road's verge, `sideRoadEdge` in `stage-mesh.ts` (where a verge's rows meet a side road they take
the road as their second layer, and the rows on either side fade from the shoulder, so that no quad mixes the two
pairs of a flat layer), with nothing standing on it; the road is still one line, so a car that takes it is put back
once 38 m from the road); corners to cut and not to (of the corners of grade 2 to 5 the share `cuts`, half each: a
corner called "cut" has no ditch inside it; one called "don't cut" has a rock 0.7 to 1 m across at the apex, its edge
0.25 m off the road); and a stack of hairpins up a slope (`lacets`: a corner turns the road to run across the slope,
east or west, then legs of about `leg` m joined by hairpins of 16 m radius, each turning through north as the road
goes, then a corner back to the north; the road climbs at `grade` over the stack, and the land between the legs takes
the slope from the road's heights, as it does everywhere). The calls: DIP, BUMPS, NARROWS and OVER BRIDGE as calls of
their own, and CUT, DON'T CUT, AT JUNCTION and CARE DROP after a corner's call. The stages (`ROAD_STAGES` in
`stage.ts`, numbered after the mountain stage): `mill-race`, 5.6 km of gravel through a forest along a stream, with 4
dips, 3 stretches of bumps, 2 narrow places, 3 bridges, 3 junctions and a third of its corners to cut or not;
`switchbacks`, 5.2 km of tarmac and gravel up a hillside with a stack of 8 hairpins climbing 9% (70 m in 780 m), 5
drops, a narrow place, 2 dips, a bridge and corners to cut or not. `test/road-parts.test.ts` holds: no other course
has parts; each part as many times as asked and called; a dip's shape against the same road without it (to 1e-4 m),
the pace at its bottom under √(g/κ) on Earth and the Moon, and the load at its bottom with the autopilot 0.97 to 1.3
of m (g + v²κ) (the springs overshoot: 1.09 to 1.22 measured, through dips taken at 24 to 30 m/s); the widths; a
parapet at every metre of a bridge and the gully under it; a side road that is road, level within 8% and clear; the
drops; the rocks at the apexes and no ditch inside a corner to cut; the stack's eight hairpins, its legs 28 to 40 m
apart, each higher than the last, and its rise within 3% of its grade; and the autopilot through both stages with no
reset and no damage on Earth and the Moon. Measured with `node tools/drive.ts` on 2026-12-08: on the new stages the
autopilot at 0.9 finishes in every car on Earth, and in the electric car on the Moon, Mars, Titan and LHS 1140 b, with
no reset and no damage, in 1.11 to 1.16 times the pace; the driver with keys finishes switchbacks everywhere with no
reset or hit in 1.15 to 1.16 times the pace, and on mill-race hits trees off its forest corners as on north-cut (on
Earth 0 to 1 reset in 1.22 to 1.31 with 2 to 4 hits, but the electric car 7 resets, 34 hits and 2.2 times the pace, 75
hits on the same stage without its parts; on Mars, Titan and LHS 1140 b 0 to 2 resets). Looked at in headless Chrome
(`?at=`): a bridge's parapets and narrow deck, the hairpins' slope, a corner with a drop; a side road could hardly be
told from the chase camera (it leaves the corner's start along the road, and is on the verge for its first 25 m). A
change of surface: a road may change (`RoadDef.change`: from `at` of its length, to a surface), its road only, the
verges and the ground beside it staying the stage's own. Past it the road is a fourth zone (`ZONE_OTHER`;
`car.ground[3]` is the other surface's road ground, `GROUND`, so its roughness, heap, wet share, sound and dust are
that ground's); the car keeps the tyres it was fitted with for the stage's own surface, and they grip the other road
as that surface's own tyre does, less a tenth (`OTHER_SURFACE`, chosen; the shape of the slip curve is the other
tyre's, the compound's heat window the fitted one's; the steering's lock and the aids' wheelspin follow the road under
the car, `roadGrip` in `physics.ts`); the pace takes the same share past it, and the rain's share of that ground; the
road is drawn with the other surface's texture from the sample where it changes, and the co-driver calls ONTO GRAVEL.
On each world's land the other road is as the land has it (`landStage`): gravel is snow on LHS 1140 b's, and the loose
ground on the Moon. `switchbacks` changes to gravel at 0.6 of its length, past its hairpins. A road that changes its
surface has no patches (`buildStage` refuses one): their ruts and loose stones are the stage's own road's. Tested in
`test/road-parts.test.ts`: the zones on either side, the tyre's grip past it dry and wet (exact), the pace equal
before it and slower past it by the square root of the grips' ratio where a corner sets it (to 1e-5), and the other
road on LHS 1140 b and the Moon. Measured: switchbacks with its gravel is driven by the autopilot and the driver with
keys with no reset, hit or damage on Earth (every car), the Moon and LHS 1140 b (the electric car), in 1.12 to 1.17
times the pace. A jump called by the speed and the gravity: a car leaves the ground at the top of a crest (cos² over
±w, h high) where v²κ > g, κ = h π² / 2w², so above `liftSpeed` = (w / π) √(2g / h). The pace (`buildPace`) calls a
crest a jump where it would take it faster than that at the jump speed that the corner there allows (30 m/s times √(g
/ 9.81), Loose Gravel's), and takes it at that speed, but only where, after its braking for the corners ahead and its
getting up to speed out of those behind, it still takes it faster than the car leaves the ground (on all the courses,
worlds and cars that run, 13 of 235 such jumps were braked or held below it, none on the reference's stages with
`RALLY_CAR` on Earth: those are called crests, and their speeds stay as the passes left them); any other crest it
takes no faster than 36 m/s times the same, nor than the speed at which it would leave the ground, so a crest that is
not called a jump does not throw the car at the pace (`Pace.jumps`). The lift-off speed and the pace's speeds over a
crest go alike with the square root of the gravity, so a crest is a jump on every world but where a corner sets the
speed, which the car and the world do; the calls therefore belong to a car on a world, not to the stage: the stage's
notes call every crest a crest (`Note.crest` names it), and the race calls them by its pace (`callsOf` in `race.ts`,
`race.notes`): JUMP, or OVER JUMP after a corner's call. On the reference's stages with `RALLY_CAR` on Earth, 4
straight crests that the old rule (a jump by its shape alone, h / w > 0.065) called crests are jumps (h/w 0.053 to
0.065, leaving the ground at 24 to 29 m/s), 3 corners are over a jump, and no jump became a crest. On the Moon, in the
electric car set up for it, the calls are Earth's. The reference now holds the pace's jumps with each stage, and its
crests no longer have a jump column. `test/jumps.test.ts` holds that a car rolling at a crest at 1.2 times its
lift-off speed leaves the ground and at 0.8 times does not, on Earth and the Moon; that the pace takes jumps at the
jump speed and other crests below their lift-off speed; that the Moon's jumps are Earth's where no corner sets the
speed; and that the race calls the pace's jumps and the stage calls none.

## The road's width (2026-12-15)

As the user asked ("could we vary road width in tracks"). Until then a road was its `hw` to each side all along, but for
waves of 0.3 m and the called narrow places. Now (`widthOf` in `stage.ts`; every number chosen) it runs by stretches of
140 to 420 m, narrow, ordinary or wide, never two of a kind in a row, changing over 50 m; and a bend is laid wider, by
0.35 m to each side over the road's own `hw` at least, and a tight corner by 0.3 (a two) to 0.7 m (a hairpin) more. It
is from 5.1 to 8 m wide, where it was about 5.6 to 7.2. A narrow place (4.6 m) and a bridge (5 m) are narrower than any
stretch, so what the co-driver calls is still the narrowest; a stretch is not called. The middle of the road, its curves,
the notes and the reference speeds are as they were; what stands beside the road moved with its edges. It holds for every
course, both ways, sprints, stages of the day and the driver's own (whose width sets `hw`); a test track has one width.

- Narrow bends were tried first: the autopilot ran off bends of grades 5 and 6 at 115 km/h where they were 5.5 m wide
  (NORTH CUT at 3.9 km), and off MILL RACE's loose bends where they were only as wide as `hw`, whose swept line goes by
  the width. With 0.35 m more none of that is left.
- Measured with `tools/drive.ts`, all cars and courses, before > after. The autopilot: Earth, 40 races, 2 resets > 0, 18
  hits > 0, damage 1.47 > 0; Earth the other way 1 > 1, 22 > 0, 0.97 > 0; the Moon, Mars, Titan and LHS 1140 b none
  before or after; its times 0.3% to 1% shorter. The driver with keys, resets: Earth 60 > 30, the other way 15 > 18, the
  Moon 13 > 7, Mars 33 > 9, Titan 6 > 4, LHS 1140 b 3 > 2 (its runs scatter widely).
- The land is drawn lower beside a wide road (`sunk` in `stage-mesh.ts`), whose ditch lies further out: else it came up
  through the ditch by up to 0.3 m, at 1 to 2% of the ribbon's points. Now under 0.7% on five courses, where it was under
  0.3% before the width varied.
- A fence leaves a post out on the inside of a tight bend where two would stand within 1.25 m.
- `BEST_VERSION` is v33 and the reference was recorded again: its roads' curves, notes and pace did not change, the
  autopilot's three drives end within a tick of where they did, and the runs off the road differ.
- `test/road-width.test.ts`: the ends, how fast an edge moves, how much the width varies, the bends, the same road each
  time. Without the bends' 0.35 m most of it fails.
- Not done: a width that goes by the zone (a village's road narrow), a road wider to one side only, a call for a narrow
  stretch. Not driven by a person yet.

## Each stage driven the other way

`otherWay(def)` in `stage.ts` turns a course (and back: it is its own inverse): its id with `-reverse`, its name with
` REVERSE`, the same length, its climb turned, and a road that changes its surface beginning on the other surface and
changing back where it changed (its label's two surfaces trade places). `buildStage` builds the road of the stage it
reverses, as that stage is, and turns it (`reverseRoad`): every sample in the other order, with its direction,
curvature and bank turned and its ditches on the other sides; each corner the other hand, tightening where it opened;
the crests, the parts (a drop on the other side) and the surface map where they were, and the side roads and the rocks
at the apexes where they stood; the start where the finish was and the finish where the start was; and past where the
road began, the road going on straight at the grade it had there for the run-off (`REVERSE_ON`: 130 m in the open, so
170 m after the finish as forward; under a dome 50 m, ending 20 m inside the wall; chosen). The notes are made again.
The road and its verges are where they were to the last bit; the land beyond them is built along the road from its
other end, and comes out up to 4.4 cm otherwise. The rivals draw mistakes of their own on a stage the other way (and
on the stage itself those they had). A reset on a road with patches of ice now puts the car back where the ice begins,
not on it (`reset` in `race.ts`; the reference's stages have no patches): put back on ice at a standstill up
col-descent the other way, the rear-wheel-drive car never got going, and the autopilot was put back 787 times. The
stage screen has a direction row (Forward, Reverse; a rally drives its stages as they are) and `?reverse` in the
address; a best time the other way is kept under its own id; `tools/drive.ts --reverse` drives every course the other
way (or a course's id with `-reverse` in `--stages`). Measured with `node tools/drive.ts` on the five worlds, both
ways, on 2026-12-08: the other way, the autopilot at 0.9 finishes every course in every car that runs, in 1.08 to 1.41
of the pace, with no reset and no damage, except: mill-race on Earth (the four-wheel-drive car runs wide out of the
long left-hander at 1227 to 1352 m, which opened and now tightens, into the ground beside it: two hits and 0.5 of
damage; the front-wheel-drive and the electric car one reset each; the electric car on the Moon one reset);
basalt-yard in the front-wheel-drive car (it runs wide out of the last corner, 50 to 90 m before the finish under a
dome, and hits the finish's post: 0.13 to 0.5 of damage on Earth, Mars and LHS 1140 b, and on the Moon and Titan 2
resets, the rear-wheel-drive car 1); col-descent climbing (the rear-wheel-drive car on Earth one reset on the ice at
2865 m, up 7.5%; the electric car on LHS 1140 b one, at the same ice). The driver with keys has as many resets as
forward, or one more (Mars and Titan). `test/reverse.test.ts` holds that `otherWay` is its own inverse and commutes
with a world's land, the samples, the start and the finish, the run-off and the road going on, the corners' hands and
shapes, the crests and parts, that the same place has the same ground (the road to 0.1 mm, the land beside it to 5
cm), the surface past switchbacks' change, the autopilot on four courses the other way with no reset, stopping on the
road after the finish (under either dome the other way every car on every world stops 23 to 101 m before the road
ends), the reset before the ice, and the rivals' draws; `npm run smoke` opens `?reverse` and finds the direction row
on Reverse. Looked at in headless Chrome: north-cut the other way under a low sun (it starts into the sun), mill-race
the other way from the bonnet.

## A stage of the day

`dayStage(day)` in `src/game/daily.ts` draws a course from a day (YYYY-MM-DD, `DAY`): its seed is the day's digits, so
the same day gives the same stage everywhere, and its numbers come from a stream of that seed. The road's numbers are
drawn within the ranges of the open courses (`STAGES` and `ROAD_STAGES`: 5.1 to 7.2 km, half-widths 2.9 to 3.3 m, the
corners' weights between the least and the most those courses give each grade, a climb of 0 to 1.2% on three days in
ten), and so are the parts (on two days in five) and the surface map (on a day in four, not on snow: ice and damp on
tarmac, loose stones and ruts on gravel); a stack of 4 to 8 hairpins on a hilly day now and then, about switchbacks'
own, and a road whose tarmac gives way to gravel where there is no map; how often each comes and the names (two words
from lists of sixteen) are chosen. Its id is `day-` and the day, so its best time is its own, and it can be driven the
other way. The page offers today's stage, the day in UTC (`dayOf`), as an event (the event row's Stage of the day);
`?day=2026-12-08` names a day in the address, and the status line says whose stage it is. The home's tile says that the
stage is made for the day and is not among the other stages (since 2026-12-20: the user looked for ASH SPUR in the
other modes). A rally drives its own
stages. `test/daily.test.ts` holds that a day gives the same stage and another day another, the ranges over a year of
days, that no day asks for a surface map with a change of surface, that sixty days' roads are built to their length,
the autopilot on three days on Earth and the Moon with no reset, and the choice, the address and the menu's row; `npm
run smoke` opens `?day=2026-12-08` and finds it in the event row. Measured on 2026-12-08: 400 days from that day all
build (in 10 s); of 30 days, one every 13, the autopilot at 0.9 finished every one in the four-wheel-drive and the
rear-wheel-drive car on Earth, and every third in the electric car on the Moon, with no reset, in 1.11 to 1.15 times
the pace, but on two days it took 0.1 to 0.2% of damage (0.0024 and 0.0014, with no reset; not traced); the driver
with keys with 0 to 2 resets on 29 of them, and on a forest day on gravel (2027-09-20) 8 resets and the car wrecked,
as on north-cut. Looked at in headless Chrome at the start of 2026-12-08's stage.

## Courses on a world's land

A `StageDef` may be laid on a landform (`form`, a `LandForm`) of one world (`world`, its id); such courses are
`LAND_STAGES` in `stage.ts`, not in `COURSES`, whose order the address numbers. `layoutBand` lays one as `layoutDome`
lays a course under a dome, each piece walked before it is laid, but keeping to a band: round a crater, clockwise with
its middle on the right, on the outer flank of its rim, or north along the corridor between two dunes; off the band's
middle, or heading more than 45° from along it, the road turns back toward the middle, it never heads more than 100°
from along it, and it keeps 260 m from where it began, so that round a crater it never comes back to its start
(`BAND_GAP`, `BAND_TURN`, chosen); `inBand` holds the traced road to the band. The road's heights are made as on any
stage, so the pace knows all of its rise and fall. The land beyond the verges takes the landform's shape
(`formHeight`), measured from the road's place on it: from 8 to 30 m off the road (`FORM_VERGE` in `world.ts`, chosen)
the land adds the landform's height there less its height under the road nearby (weighted as the road's heights are),
and the far land alike, with no hills in a crater's bowl and none among dunes (`formHills`). `crater-rim`, on the
Moon: 5.2 km of regolith round a crater 2 km across (chosen), the road between the rim's crest and 180 m outside it (240 m
since 2026-12-17, and another road: the next section; what was measured and seen here is of the old one); a
fresh crater on the Moon below 15 km is about 0.2 as deep as it is wide (an abstract of Pike's of 1977, as a search
gave it, measured as apparent depth, from the land around); the depth below the rim's crest, 394 m, and the rim's
height, 73 m, are Pike's fits, quoted from memory (0.196 D^1.010 and 0.036 D^1.014 km), and were not checked against
the paper; the bowl is a paraboloid (quoted from memory as near a simple crater's shape; chosen), whose wall meets the
rim at 38°, and outside it the rim and its ejecta fall as the cube of the distance from the middle (McGetchin et al.
1973, quoted from memory). `dune-corridor`, on Titan (as it was until 2026-12-17; now DUNE CORRIDOR for Titan, below): 6 km of sand along the flat corridor between two linear dunes
(Titan's run roughly west to east, quoted from memory; the corridor runs along the layout's north, as every course
starts north), within 250 m of its middle (chosen); Titan's dunes are 1 to 2 km wide and about 100 m high (ESA, from
Cassini's radar), with a mean width of 1.3 km and a mean spacing of 2.7 km over 7,000 measurements (Savage et al.
2014, Icarus, from a summary of it); each is a ridge of the shape cos² across its foot (chosen: they are seen from
orbit, not in profile), wandering 150 m to either side, between 0.9 and 1 of its height along it (chosen). Until 2026-12-18 the page
offered a world's courses after the courses in the stage row, on that world only, and choosing another world left it;
since then each is offered on every world, among the stages made for other worlds elsewhere, and choosing another
world in the menu takes it to that world's own (`menu.md`, The stages on shelves). `?world=moon&land=crater-rim` names
one, a best time on one is its own on each world, and it can be driven the other way (the choice's `land`; a rally and
a day's stage run in its place); `tools/drive.ts --world moon` drives the Moon's with the rest.
`test/land-stages.test.ts` holds that each road keeps to its band, that the far land has the crater's floor more than
300 m below the road and a dune more than 80 m above it either side of the corridor all along it, and round the crater
does not come back to its start, the landforms' shapes (the bowl's floor, the rim, the wall's slope at it, the flank
as the cube, the flat corridor and the dunes beside it), that the land within 170 m of the crater's road reaches into
the bowl and is, less the landform, the road's heights, that the road nowhere but at a crest bends down so that the
car at the pace would leave the ground (at most 0.67 of the gravity), and the autopilot on both, each way, with no
reset; `test/choice.test.ts` the choice; `npm run smoke` opens the crater rim and finds it in the Moon's stage row.
Measured with `node tools/drive.ts` on 2026-12-08: in the electric car the autopilot at 0.9 drives both, each way,
with no reset or damage in 1.13 to 1.15 times the pace, and the driver with keys in 1.18 to 1.22, with one reset on
the dune corridor and on it the other way one hit (0.15 of damage). Looked at in headless Chrome: the crater rim
(where the road meets the crest, the far wall is seen across the bowl; from the flank the crest hides it), the dune
corridor (a dune, 450 m and more from the road, is a broad rise across the view where the road heads toward it, and
faint along it), and the menu on the Moon at 1280 by 720 and 390 by 844, where the stage row now takes two or three
lines (`--land-shot`). A day's stage is built the other way (400 days) and on every world's land (a sample), and
`test/daily.test.ts` holds sixty days both ways and a few on every world.

## CRATER RIM for the Moon

Since 2026-12-17. The user found most corners too tight for the worlds with a low gravity, and asked for a track that
suits each world; CRATER RIM was laid again for the Moon as the first, and then DUNE CORRIDOR for Titan (the next
section); NANEDI CANYON for Mars and ICE COAST for LHS 1140 b are new (after it). A dome over any track is not done.

- Why: in a corner v² = μ g r, so a corner of Earth's radius is taken at 0.41 of Earth's speed on the Moon. At the
  electric car's pace, the time below 40 km/h on the courses that every world has was 0 to 8% on Earth, 0 to 3% on LHS
  1140 b, 16 to 43% on Mars, 61 to 89% on the Moon and 74 to 96% on Titan; on CRATER RIM as it was, 81%.
- What: a `StageDef` may have a `laying` (`Laying` in `stage.ts`), the numbers of the road that are else the same for every
  road. CRATER RIM alone has one (`MOON_LAYING`). Its corners have about 3.2 times the radii of Earth's and half to two
  thirds of the angles: with the radii alone the car was faster, but there were fewer corners a minute and it was in them for
  longer. Its hills are longer, as the faster car went light over the short ones (0.64 of its weight, now 0.07). The
  road is 7.6 m wide as a rule and 10 m at most. The band outside the crest is 240 m wide, where it was 180.
- Five jumps, each in the middle of a straight of 250 m laid for it, so that each is as good the other way. They throw a
  car from about 41 km/h, and the pace takes them at 59 (`Laying.over`: 1.35 times the speed over a jump elsewhere). A
  flight is 25 to 40 m; it was 12 to 19 m over the two jumps before. A sprint's finish goes to another straight.
- The co-driver calls earlier on it (`race.ts`): the lead goes by the speed over the gravity's scale. With the lead of
  the other roads a call came from 0.3 s before the pace brakes for the corner; now from 1.8 s, and on NORTH CUT on Earth
  it is from 1.3 s. LONG is called from 115 m, not 85.
- Chosen by a search in a copy of the code: three tables of radii, 2.2 to 3.4 times Earth's, and some 200 seeds, each driven both
  ways by the autopilot and the driver with keys in the three cars that run there. Of those with few resets the one with
  many linked corners and a good part of its way near the crest was taken.

| the electric car, autopilot at 0.9 | before | now |
| --- | --- | --- |
| time | 659 s | 409 s |
| of it below 40 km/h | 94% | 24% |
| the pace's median speed | 32 km/h | 55 km/h |
| corners a minute, at the pace | 5.5 | 5.0 |

- Measured with `tools/drive.ts`, both ways: the autopilot has no reset and no damage in any of the three cars. The
  driver with keys has none forward and 2 the other way in the electric and the fan car (damage to 0.37), and none in
  the Moon rover as it was then; it had none on the old road. For scale, over four skills both ways the electric car with keys had 30
  resets on NORTH CUT on Earth, and here the electric car and the rover together 6 in twice as many runs.
- The user drove it on 2026-12-17: "good overall", but the splits too far from each other and the Moon rover a bit too slow.
  So it has four splits, some 82 s apart at the autopilot's 0.9, where the two were 136 s apart (NORTH CUT's are 98 s on
  Earth); its sprint keeps two. The rover has more power (`cars-and-worlds.md`): 411 s, where it was 450 s and 676 s on
  the old road, and the driver with keys has no reset in it forward and one the other way.
- The step in the land past the ribbon's edge is a little higher on so wide a road: 0.10 m in the median and 0.26 m at the
  95th percentile (0.08 and 0.23 before). `SUNK_MOST` in `stage-mesh.ts` keeps it from being 0.31 (and where the road
  is widest, 0.28 and not 0.37).
- `BEST_VERSION` is v39. The reference is unchanged: no other course has a `laying`. WORLD LINE's parts and its first
  portal moved with it (`portals.md`).
- `test/land-stages.test.ts` holds the corners' speeds and times against the old road's by √(μ g r), the five jumps and
  the finishes off them, the share under 40 km/h and the five flights in every car both ways, and the calls before the
  braking. With the calls as on other roads, or the jumps at the old speed, it failed.
- Seen in headless Chrome at 1280×720, in the electric car: the start, the way to the first jump with JUMP called, 2.3
  km along, and from the bonnet at 3.7 km. No jump was looked at in the air.

## DUNE CORRIDOR for Titan

Since 2026-12-17, as the user asked once CRATER RIM was driven. Chosen in all its numbers.

- Titan is not the Moon with a little less gravity: its air ends a car's speed, not its grip. On flat gravel the electric car
  reaches 54 km/h, the fan car 52 and the Titan rover, with 0.57 of the drag, 73. On corners as wide as the Moon's the
  electric car was flat out for about half of the stage, so `TITAN_LAYING` has radii 0.85 of those (2.5 to 2.9 times
  Earth's), with the same angles. Four jumps on straights of 220 m, 2 to 2.6 m high, throw a car from 34 to 41 km/h.
- The road rides over the dune. It ran along the flat middle of the corridor, with the dunes 450 m off and faint. Now it
  keeps within 300 m of a line 800 m east of that middle (`LandForm.mid`), where the dune's foot is at 700 m, and
  `buildStage` adds the dune's height to the road's: three times up its flank, to 59, 30 and 51 m, and down again (the stage ends at 46), at slopes of
  up to 0.2. The land near and far needed no change: both measure the landform from its height at the road. The pace
  takes no account of what a slope does to the brakes and the power, as on every road.
- 4.6 km, where it was 6, with four splits, some 85 s apart (at most 102: the first, the other way).
- Chosen by a search in a copy of the code: six tables of radii, then 240 seeds, each driven both ways by the autopilot
  and the driver with keys in the three cars that run there. Of those with few resets that climb the dune three times,
  eleven were driven at four more skills, and this one has the highest climbs of the clean ones.

| the electric car, autopilot at 0.9, as the page has it | before | now |
| --- | --- | --- |
| time | 702 s | 425 s |
| mean speed | 31 km/h | 39 km/h |
| the fan car's and the Titan rover's time | 568 and 706 s | 381 and 412 s |
| the share of the time below 30 km/h (the car with the kit as built) | 48% | 19% |

- The Titan rover is now quicker than the electric car on it; on the old road they were within 4 s of each other.
- `tools/drive.ts`, both ways, at five skills: the autopilot has no reset and no damage in any car; the driver with keys 3 resets
  in 30 runs.
- Limits. The fan car is at full throttle for some 80% of it, and does not fly off the jumps, though JUMP is called: in that air
  its fans press it down with 1.4 times its weight. And the rivals are harder to beat there in it: the autopilot at 0.9 comes sixth, where it was
  fourth, as the reference speeds that the rivals go by know no drag of the body (in the electric car fourth, where it was
  third; in the rover third, as before).
- A short second flight of 10 to 15 m comes some 35 m after a jump in the electric car, as on CRATER RIM: the bounce of the
  landing. Nothing else throws a car.
- `BEST_VERSION` is v41. The reference is unchanged. WORLD LINE's Titan part is 0.3 of it (`portals.md`).
- `test/land-stages.test.ts` holds the road's height to the dune's, the three climbs and the land beside them, and, with CRATER
  RIM's, the corners, the jumps, the finishes, the calls and the splits. With the road flat, at 0.7 of the dune's height, on a
  band off the dune, or with low jumps, it failed.
- Seen in headless Chrome at 1280×720, in the Titan rover: the start, seven places along it with the dune beside the road, the
  first split's arch, the second jump with the second split's arch 48 m past its top, and the pause with the route and its profile. Not driven by a person yet.

## NANEDI CANYON, for Mars

Since 2026-12-17, as the user asked ("Create tracks for Mars and LHS 1140 b"). A new course, offered on Mars only; its road's
numbers are chosen.

- The place: Nanedi Valles, near Mars's equator, is about 2.5 km wide where Mars Global Surveyor took it in 1998 (JPL's
  caption of PIA01169), and from 0.8 to 5 km wide and down to about 500 m deep along its way (ESA's caption of Mars
  Express's picture); both read as a search's summary. Here it is 2.5 km wide and 400 m deep, with a flat floor of 700 m that
  winds 350 m to each side every 3.6 km (`LandForm`, `canyonMid`). Under each wall lies an apron of what fell from it, 64 m
  high. The road keeps within 250 m of a line 440 m to the right of the middle, measured across the canyon, and rides over the apron
  (`buildStage`, as over Titan's dune): up it three times, to 43 m at most.
- `MARS_LAYING`: radii 2.3 times Earth's, where 2.6 would give Earth's speeds, angles between Earth's and the Moon's, and five
  jumps on straights of 200 m that throw a car from 45 to 58 km/h. 5.6 km, four splits, 59 to 81 s apart.
- Chosen by a search in a copy of the code: six tables of radii, then 120 seeds both ways in three cars; six were driven at
  four more skills. This one had 2 resets with the autopilot and 13 with keys in 24 runs each, where NORTH CUT on Mars had 3
  and 91 and MILL RACE 15 and 71.

| the electric car on Mars, autopilot at 0.9, no kit | NANEDI CANYON | NORTH CUT | FROST LINE | MILL RACE |
| --- | --- | --- | --- | --- |
| time | 340 s | 480 s | 449 s | 418 s |
| median speed | 60 km/h | 49 | 41 | 49 |
| of the time below 40 km/h | 9% | 24% | 47% | 29% |

- A flight off a jump is 20 to 35 m. The fan car takes 335 s and the Mars rover 340 s.

## ICE COAST, for LHS 1140 b

Since 2026-12-17, the same request. On snow, offered on LHS 1140 b only; chosen in all its numbers, as nothing is known of
that world's surface.

- The other way from the low worlds: at 1.87 g Earth's corners are fast (a median of 92 to 94 km/h on NORTH CUT, FROST LINE
  and MILL RACE in the electric car), so `HIGH_LAYING` has corners 0.8 to 1.05 times as wide that turn further, close after
  one another: a median of 80 km/h, and 10.6 corners a minute.
- The place: an island of ice 2.3 km across, a cap 190 m high (`LandForm`: a paraboloid). The road goes round it clockwise,
  70 to 430 m from the shore, the sea on the left, between 21 and 94 m up, and climbs six times: 343 m in all, on slopes of up
  to 0.31. The island's own land goes on down under the sea, so the picture does not lower it by its distance from the road
  as it does round the other courses there (`cars-and-worlds.md`, the sea).
- Four jumps of 1.2 to 1.5 m, from 91 to 111 km/h: flights of 8 to 15 m. Higher ones (1.7 to 2.2 m) damaged the car at the
  landing at the pace, so they are low, and the pace takes them at 128 km/h (`Laying.over` 0.87); what is left is at most 0.01 of damage. The fan car,
  pressed down by its fans, does not leave the ground, though JUMP is called.
- 5 km and two splits, 74 to 81 s apart: four would be 45 s apart.
- The electric and the high-gravity car take 227 s, the fan car 179. In 24 runs at four more skills the autopilot had 1
  reset and the driver with keys 5 (NORTH CUT there: 1 and 3; MILL RACE 6 and 5).
- No camp stands at its start: the flank is too steep for one (`world.ts`: `camps`).

Of both:

- The co-driver's calls (`race.ts`). The lead of the Moon's and Titan's roads goes by the speed over the gravity's scale, which
  under a high gravity would call later than on other roads; now a scale over 1 counts as 1 (2.4 s before the braking in the
  median on ICE COAST, where it was 1.9). And from 113 km/h to 47 on Mars the braking takes 200 m, where no call came from
  further than 175 m: so on a road with a `laying`, CRATER RIM and DUNE CORRIDOR too, a corner is called 1.5 s before the pace brakes for it, or sooner
  (`BEFORE_BRAKES`, chosen; at the car's speed then and the usual call timing, which a driver may set to 0.7 of it). Measured, the electric car at the pace
  has 1.0 s or more at every corner of the four, both ways. In the first 300 m, where a car is slower than the pace, a
  corner may still be called later than that. Other courses kept their calls, some of which came as the pace braked, until
  the next section.
- The recommended setup is Stock motors on both: the air does not end a car's speed on either (`menu-recommend.md`).
- `BEST_VERSION` stays v41: no other road changed, and the reference holds. The rallies and WORLD LINE kept the courses they
  had on these two worlds until later that day (`game.md`, Four rallies; `portals.md`).
- `test/land-stages.test.ts` holds the canyon's and the island's shapes, the road's places on them and its climbs, the walls on
  both sides and the sea round the island in the far land, the jumps, the splits and the calls, and drives every car both ways
  against the courses that those worlds share. It failed with a lower apron, the road nearer the canyon's middle, the
  island level past its shore, the land lowered by its distance from the road, jumps at 1.35, and no `BEFORE_BRAKES`.
- Seen in headless Chrome at 1280×720, both: the start, four places along it while the autopilot drove (one from the seat), and
  the pause with the route and its profile. No jump was looked at in the air. Not driven by a person yet.

### The calls on every road (2026-12-17)

The user asked for the calls of the roads laid for a world on every road. So since then on every course the lead goes by
the speed over the gravity's scale (a scale over 1 counting as 1), and a corner is called `BEFORE_BRAKES` (1.5 s) before
the pace brakes for it, or sooner (`race.ts`). On Earth the scale is 1, so only the second rule is new there.

- Measured, the electric car with the autopilot at 0.9 on the six open courses made for Earth, on every world (a scratch
  script, not in the repo): of the corners the pace brakes for, past the first 300 m, the least time from the call to the
  braking was 0.6 to 1.4 s on Earth, and 0 s on the Moon and Titan, where 3 to 12 a stage were called less than a second
  before it, some as the pace began to brake (Mars 1 to 8 under a second). Now a call comes 1.1 s or more before it on every course of every world,
  and the HUD first shows it 1.0 s before at the least (on LHS 1140 b's NORTH CUT, behind two calls waiting). The median call is 105 to 110 m ahead on every world,
  as on Earth; on the Moon and Titan that is 5.1 to 7.1 s before the braking in the median of a stage, as the cars are
  slower there.
- What the driver gets: the HUD shows the next two calls (`hud.ts`), and the same count as before is within them: three
  calls or more wait at once 0.1 to 2.5% of the time, on Earth as on the other worlds. The voice drops a call that waits
  when a newer one comes (`sound.ts`); with each call taking 0.2 s and a word 1/3.1 s to say (chosen, for the voice's rate
  1.15) none was dropped on any course, before or after.
- The car drives as it did: the reference's four races end in the same state to the last bit. The reference was recorded
  again for its calls: five of them, on NORTH CUT and FROST LINE, come 4 to 46 ticks earlier, and the races' digests,
  which hold the calls waiting, changed with them. `BEST_VERSION` stays.
- `test/race.test.ts` writes the rule out again and holds each call to come due in the tick it is made (and not 2 m
  before), on Earth at two call timings and on the Moon; and holds that every corner the pace brakes for on NORTH CUT's
  sprint on the Moon and FROST LINE's on Titan (11 and 7) is called a second at least before. Both failed with the rule
  for the laid roads alone.

## Sprints

Since 2026-12-11, at the user's request for shorter versions of the stages, for a driver with little time
(`docs/PLAN.md`, E). `sprintOf`, `shortRoad` in `src/sim/stage.ts`; `short` in the choice (`?short=1`); the row Length
on the Stage screen, Full or Sprint.

- A sprint is the stage's own road from its own start, with the finish after 0.35 of its length (`SPRINT`), to a
  tenth of a km: NORTH CUT 2.2 km of 6.4, FROST LINE 1.8, RIDGE ROAD 2.5, COL DESCENT 3.5, MILL RACE 2.0, CRATER RIM
  1.8, DUNE CORRIDOR 1.6, NANEDI CANYON 2.0, ICE COAST 1.8. SWITCHBACKS has 0.5 (`StageDef.sprint`), 2.6 km of 5.2, so that its hairpins, which begin at
  0.3 of it, are in its sprint; its change to gravel at 3.1 km is not, so its sprint is on tarmac only and says so.
  The share is chosen: a stage of three to five minutes becomes one of about one to two.
- For the stages of 4 km or more that are not under a dome (the domes' courses are 2.2 and 2.6 km as they are). Not
  in a rally, on the stage of the day or on a stage of the driver's own, where `short` changes nothing.
- The road is built as the whole stage's (`buildStage(def.short)`), so every corner, crest and part is where it is on
  the stage, and `STAGES` and the reference are untouched. The finish goes to the middle of the straight of 25 m or
  more that is nearest to the sprint's length, if one is within 250 m (so NORTH CUT's sprint is 2.14 km on the road
  and MILL RACE's 1.91; the name says the nominal length); the road goes on past the line as the run-off. The notes
  are made again and end at the line.
- A sprint has an id of its own (`north-cut-sprint`), so its best time, its ghost and its rivals' times are its own:
  the rivals and the splits come from the pace between its start and its finish.
- The other way (`north-cut-sprint-reverse`): the same piece of road from the sprint's line back to the stage's
  start, which is why the line is put on a straight. What the road has before that start is not called.
- Seen in headless Chrome: the Stage screen with Length at Sprint and each course's length, and NORTH CUT's sprint
  from 2.0 km with its FINISH gate ahead on a straight and the strip on the HUD at "2.0 / 2.1 km". In Node the
  autopilot drives NORTH CUT's sprint to its line with no reset (`test/sprint.test.ts`). Not driven by hand.
- On another world's land the sprint's stage is put on that land as the sprint is (`landStage`): found on
  2026-12-11, when the sprint was first built from the stage as it is on Earth, so that NORTH CUT's sprint on the Moon
  had Earth's ditches; `test/sprint.test.ts` holds it on every world.
- Limits: the land and the scenery are built for the whole stage's road, so a sprint loads no faster than its stage.
  A sprint of a stage of the driver's own would be a shorter own stage, which its Length already sets.


## Things beside the road

Since 2026-12-14 (`docs/PLAN.md`, V, the user asked for more things beside the stages that day). `roadside` in
`src/sim/world.ts` places them, `src/render/roadside.ts` draws them as one mesh in chunks of 120 m, and
`src/render/stage-view.ts` draws those chunks to 900 m (`ROADSIDE`), past which a pole is a third of a pixel across.

- What, and where. On Earth's land and under a dome: a post for each kilometre from the start, on the right, 2.5 m
  from the road's edge, with its number on a plate that faces the driver who comes (two digits from 10 km); and on
  the outside of each tight corner (a hairpin, a one or a two) from three to six chevron boards, 2.5 m from the edge,
  from the corner's first sixth to its last tenth, each facing back along the road and a little in, its chevron
  pointing the way the corner turns. On Earth's land where things grow, not under a dome: poles for wires in runs
  along the road, one every 45 m, 4.5 to 5.5 m from the edge, on a side that changes every few kilometres (a slow
  noise), with three wires on a cross-arm that sag by 2% of the span; and fences of posts every 2.5 m with two rails,
  6 m from the edge, where the forest opens into a field (where `buildScenery`'s `clear` thins the trees), a dozen
  posts or more to a run. On snow, marker poles at both edges every 25 m, 0.6 m out, orange with a black tip, 1.6 m
  high. Nothing on the other worlds (the user's choice: they stay barren; Y), nor on Earth with no air, on a test
  track or on a course on a landform. The digits and the chevron are in the signs' texture (`textures.ts`, under the
  tape). The one exception (2026-12-15): the school's bend (`StageDef.test.bend`, `game.md`, The setup) has the same
  poles at both edges every 10 m along it, from 20 m before to 20 m after, on every world and nothing else, as THE WING
  is judged by the road and on Titan the road is hard to tell from the ground; they are no obstacle, as on snow.
- Every number is chosen. A low-voltage line spans about 40 to 60 m (from memory). Of marker poles, a web search
  found only makers' pages, which sell them from 0.8 to 1.5 m long and more, in yellow, orange or yellow and black,
  with reflective tape; no road authority's spacing was found, so 25 m is chosen.
- Hit. Each post and pole is an obstacle, a circle of its own (`ROADSIDE_R`: a fence's post 7 cm, a pole 14 cm, a
  chevron's and a kilometre's post 6 cm), and stops a car as a tree does. The rails and the wires are not hit, nor
  are the poles in snow, which are plastic and bend. Nothing stands nearer any leg of the road than its distance
  beside it (another leg of a hairpin), within 25 m of a gate, on a bridge or on a side road, nor on top of an
  obstacle that was there.
- Placed last, from a stream of numbers of its own (`rng(seed × 31 + 557)`), so that every tree, rock and obstacle
  before them is where it was: the reference's races are as they were, and only its lists of obstacles grew (by 422,
  539 and 681 on its three stages). `BEST_VERSION` went to v14.
- First placed at 1.3 m (kilometres) and 1.7 m (chevrons) from the edge, nearer than anything but a bridge's parapet
  and the rocks at an apex (trees stand 3 m out, boulders 1.9 m and their size): the autopilot at 0.9 then hit the
  post at 2 km on CRATER RING, at 5.4 m/s in the rally car and 3.1 in the electric. At 2.5 m, `tools/drive.ts` over
  the eight courses in the rally car and the electric car (32 races) gives the autopilot the same races as before,
  hit for hit. The driver with keys at 0.85 changes only in the three races where it was put back again and again
  already: in the electric car on MILL RACE it hits the post at 1 km where it leaves the road anyway (without the
  post it hits a tree 15 m on); in the rally car on NORTH CUT it runs wide off a fast left at 2.4 km onto a field
  that was open, and hits a fence's post at 27.7 m/s (body +50%, the radiator +100%), where before its first hit was
  at 3.9 km. On NORTH CUT on Earth's land at the Moon's gravity (`test/worlds.test.ts`), the same driver in the
  electric car went from no reset (1.23 of the pace) to seven (1.64), stopped by fences' posts where it ran on over
  the grass; at 0.8 nothing changed, and the test drives at 0.8 now. So a field beside the road is no longer a free
  run-off: a real fence's post, 10 cm of wood, would break and let the car through, which needs things that give way
  (Z).
- `test/roadside.test.ts` measures each against every segment of the road, not the projection that placed it, keeps
  any two a metre apart, and counts the mesh's triangles from the list; it fails with the kilometre posts on the left
  or the chevrons on the inside. It found three poles in one place (a run that began before the road's first sample,
  where the road's lookup stops) and a pole 0.58 m from a fence's post (what was placed in the same call was not kept
  clear of): both fixed.
- Seen on 2026-12-14 in headless Chrome: chevrons on SWITCHBACKS and under CRATER RING's dome, pointing the way of
  their corners; a fence along a field on NORTH CUT, with chevrons on the outside of a left; a line of poles with
  three wires; FROST LINE's orange marker poles on both edges; the post at 2 km, its plate reading 2, from the seat.
  On NORTH CUT at 1.85 km, with poles and fences in sight, the page drew 50 pictures in 15 s with them and 51 without
  (headless Chrome draws in software; read it as no difference, not as a figure). Not seen: the user's graphics
  card, a phone.

## Spectators

Since 2026-12-14 (`docs/PLAN.md`, W; the user chose on 2026-12-14 that a car about to hit spectators is put back on
the road with a penalty, of 15 s). `spectators` in `src/sim/world.ts` places them, `towardCrowd` in `src/game/race.ts`
keeps a car from them, `buildPerson` in `src/render/models.ts` and the shader's `WATCH` in `src/render/gl.ts` draw
them.

- Where. Groups stand on the inside of every hairpin (at its middle, or at a fifth to four fifths along it where the
  middle has no room), and of a one now and then (three in ten), beside each crest of 0.8 m or more, past a junction
  on its side road's side, past the start and 40 m before the finish, on both sides: 5 to 19 groups a course, 32 to
  123 people. A group reaches 1.6 to 3 m from its middle, with a person for about every 0.8 m² where no tree or rock
  stands (a group stands among the trees), a quarter of them sitting, facing the road. Every number is chosen. Only on
  Earth, in the open and under its domes (since 2026-12-15; until then under every dome): off Earth cameras stand
  in their place (Cameras in their place off Earth, below).
- The ring. Round each group is a ring 1.5 m wider (`RING_MORE`), which comes no nearer than 3 m (`CROWD_GAP`) to the
  edge of any leg of the road, so a car on the road or its verge is never put back for them; a group is tried further
  out by 2 m at a time, and left out where it cannot be or where fewer than three find room in it on ground within 1.5
  m of its middle's height. At first a tree or a rock anywhere in a group left the whole group out, and only 9 of 30
  hairpins had one. A car whose three circles (those it meets obstacles with) would be inside a ring a tick on, at the
  velocity it has, is put back on the road as any reset puts it (2 m back, at a standstill) with a penalty of 15 s and
  the reason `'spectator'`, which the page says ("Too near the spectators · +15 s"). The ring is wider than a car goes
  in a tick (70 m/s against the fastest 46 m/s measured), so no part of a car reaches anyone. The people are no
  obstacle and are never drawn hit. The race's penalties are by reason now (`PENALTY`).
- Drawn as two models of boxes, standing and sitting (60 and 80 triangles), instanced in the land's chunks to 400 m
  (`PEOPLE` in `stage-view.ts`): a crowd across a valley is seen. Each turns to watch the car within 120 m and faces
  the road past 220 m, in the vertex shader (the car's place is a uniform, `uCar`); its tint picks a jacket of eight
  colours, trousers of three and a skin of four, in place of marks in the model's colours. Their shadows turn with them
  (below, Their shadows).
- Placed last, from a stream of numbers of their own, and no obstacle: the reference is as it was (`npm run record --
  --check`). `BEST_VERSION` went to v15, and to v16 when every hairpin got its group. `tools/drive.ts` lists each time
  a car was put back for them and counts it among the resets.
- `test/spectators.test.ts`: each ring 3 m clear of every sample of the road, everyone inside a group, no one on the
  worlds without air and some under a dome, a group on the inside of each of the 30 hairpins, the ring wider than a
  tick's way, a car sent at a crowd at 25 m/s put back with 15 s before any of its circles reaches anyone, and the
  autopilot through SWITCHBACKS' nine hairpins never put back for them. It fails with the check taken out of the race,
  with the rings placed 1 m from the road, or with the hairpins' groups on their outside.
- Driven: `tools/drive.ts` over the eight courses in the rally car and the electric car (32 races) gives the autopilot
  the same races as with V alone, never put back for the spectators; the driver with keys at 0.85 was put back for
  them once, in the electric car on MILL RACE at 4.1 km, in a race where it was put back 21 times for the rest.
- Seen on 2026-12-14 in headless Chrome: groups past NORTH CUT's start on both sides, standing and sitting, in their
  colours and turned to the car; a group ahead on NORTH CUT at 0.9 km; under CRATER RING's dome on the Moon, a group
  on the inside of a corner with the chevrons on its outside. A car sent at a group in the page was put back on the
  road, the clock took 15 s, and the HUD said "TOO NEAR THE SPECTATORS · +15 S". Not seen: the user's graphics card, a
  crowd at a jump in flight.
- Their shadows. The sun's map drew each figure as it stood, not turned to the car, so a turned figure was shaded by
  its own unturned copy. Since the farms' commit the map draws them in a pass of their own, turned as they are drawn
  (`WATCH_LAYER`, `depthMaterial(world, true)`). Seen in headless Chrome over the bonnet from 11 m, the car put in
  front of a group and 70° round from it: the sitters' knees toward the car, the figures lit evenly.

### Cameras in their place off Earth (2026-12-15)

The user asked on 2026-12-14 (`docs/PLAN.md`, AU): "Remove spectators, from non-earth worlds, instead just show
cameras or similar, indicating it is viewed remotely only". Until then the groups stood on Earth's land and under
every dome, on whichever world. Now `spectators` is given the world outside (`generateStage`'s land; under a dome the
land outside it) and places groups only on Earth, in the open and under its domes; on the Moon, Mars, Titan,
LHS 1140 b and an airless Earth of the driver's own it places at the same spots (the hairpins, the crests, by a
junction, past the start and before the finish, a village's square) a camera on a stand, at the middle where the
group would be, where no tree or rock stands within 0.6 m and with the same room kept from the road (at least 6.1 m
from its edge). A camera is no obstacle and has no ring, as the user chose: a car is not put back for it, and drives
through it. It is drawn as boxes (`buildCamera` in `models.ts`: three legs to a head 1.3 m up, a body, a lens with its
hood, a red lamp), with the people's shader, so it turns to follow the car as they do. What the page says of it:
nothing (chosen). Earth's groups are as they were, to the last number (the same stream), so the reference holds;
`BEST_VERSION` went to v25, as a car under a dome on another world is no longer put back for a group. The menu's
pictures of the courses on the other worlds were taken again (`tools/pictures.mjs`). `test/spectators.test.ts`: off
Earth no group and no one, in the open and under each dome; every camera 6.1 m or more from every leg of the road,
facing it (or another leg as near, give or take 15 m, inside a hairpin), clear of trees and rocks; four or more on
nine courses in ten; on Earth no camera, and under a dome on Earth the groups. Counted on 2026-12-15: 5 to 19 cameras
a course on the Moon, Mars, Titan and LHS 1140 b, against 5 to 19 groups on Earth (fewer by up to three where a tree
or rock stood at a group's middle). Seen in headless Chrome on 2026-12-15 at NORTH CUT's start: on Earth the groups
past the start on both sides, as before; on Mars in their place a camera on its stand on the right, three legs and the
black head (small at that distance; its lens and hood not made out), and no one. Not seen: a camera turning to follow
the car, near.

## Farms

Since 2026-12-14 (`docs/PLAN.md`, X, the first part: the houses that the user asked for on 2026-12-14). `farms` in
`src/sim/world.ts` places them, `buildBuilding` in `src/render/models.ts` and the shader's `BUILT` in
`src/render/gl.ts` draw them.

- What. A farm is a house of two floors (10 by 7 m, the eaves at 5.6 m, the roof at 38°, a chimney), a barn (20 by 11
  m, the eaves at 4.4 m, the roof at 40°, a wide door), a shed of 5 by 4 m and, one time in two, another, round a
  yard: the house faces the road, give or take 17°, the barn behind it across the yard, the sheds at its sides. Walls
  of boards with white boards at the corners, a foundation of stone, roofs of metal sheets, windows of four panes and
  doors. Sizes and shapes chosen, as of a farm in a northern forest.
- The paint. Each building's tint picks its walls (red ochre, yellow ochre, white, pale grey, grey-blue, pale green,
  dark brown, cream), its roof (grey, black, red, or white under snow) and its door (green, blue, white, brown), in
  the vertex shader, for the colours its model is marked in (`paint` and `WALLS_OF` in world.ts say which kind gets
  which: a barn and a shed red, grey or brown). Three texture layers were added at the end of the list (`BOARDS`,
  `ROOF`, `OPENINGS`), so no other layer's number moved.
- Where. Tried every 120 m along the road on each side, the house 70 to 110 m from the road's edge, where the forest
  opens (the clearings of buildScenery's trees, which V's fences follow too), no two farms within 300 m. A farm needs
  its house and its barn; a building is left out where a tree or a rock stands within 3 m of its walls, on a side
  road, or where the ground under its corners falls more than 2.5 m (its foundation's depth: its floor stands 0.4 m
  over the highest corner). Only on Earth's land where things grow, and not under a dome or on a test track. In a
  stage's fields (Zones, below) a farm needs no clearing. NORTH CUT has 3 farms, FROST LINE 4, RIDGE ROAD 2, MILL RACE
  7, SWITCHBACKS 3; COL DESCENT none (its valley is too steep), and the domes none.
- No obstacle. Every building stands 45 m or more (`BUILDING_CLEAR`) from every sample of the road, and a car is put
  back on the road when its middle is 38 m from it (`OFF_ROAD`): no car reaches one. So the farms change no race, the
  reference holds, and the best times keep their version. Placed last, from a stream of numbers of their own, in a
  list of their own (`st.buildings`), which the reference does not hold.
- Drawn in the land's chunks to 2.5 km as the trees are: a house is 140 triangles, a barn 96, a shed 74. Measured in
  headless Chrome over 15 s of the autopilot past a farm on NORTH CUT: 55 pictures with the farms and the spectators'
  second shadow pass, 55 without.
- `test/buildings.test.ts`: farms on five courses or more and on no other world or dome, each with its house and barn;
  every building's footprint 45 m from every sample of the road; no tree or rock within 2.5 m of one, the ground under
  its corners within its foundation, no two in one place; each paint, read as the shader reads it, one its kind is
  given, and white roofs on snow only; each model on its footprint with its roof past it. It fails with the buildings
  let within 20 m of the road and placed there, or with a tree let stand in one.
- Seen on 2026-12-14 in headless Chrome: a red barn across a field on NORTH CUT from the road at 5.8 km; the car put
  17 and 36 m from that farm, its house white with a red roof, a blue door and a chimney, the barn red, a brown shed;
  on FROST LINE a red barn and house under white roofs. From the road at 2.3 km on NORTH CUT the forest hides the farm
  there. Not seen: a farm at night or in fog; the user's graphics card.
- Since the zones (below), a village's houses are in the same list, at 0.8 to 1 of the size: `test/buildings.test.ts`
  tells a farm's buildings by their yard and holds the 45 m to them only.

## Zones and villages

Since 2026-12-14 (`docs/PLAN.md`, X). A stage is a run of zones along its road, each of which says what stands there:
forest, as the stages were; fields; a village; open moor. `zonesOf` in `src/sim/stage.ts` gives them, `treesKept` and
`villages` in `src/sim/world.ts` place what they hold.

- The zones. A `StageDef` may list them (`zones`, each from a share of the stage's length); with none, they are drawn
  from its seed (a stream of their own): a village of 250 to 450 m, a forest of 600 to 2000 m, fields and moor 500 to
  1500 m, one after another by chances chosen so that a village has fields or forest on each side, never two of a
  kind in a row. COL DESCENT starts and ends in a village, with moor in its valley; MILL RACE has a village between
  fields at 2.5 km; SWITCHBACKS starts in fields with a village at 0.7 km and ends on moor. The three of `STAGES` were
  forest all along until 2026-12-15, so that the reference held, and have zones since (below, Zones on the reference's
  three); the domes are forest, the courses on a world's land and the test tracks. The
  stages of the day draw theirs from their own seeds; a stage of the driver's own is forest all along unless its
  `villages` step is on (`own.ts`), when it gets its seed's zones and, where they have no village, one of 350 m from
  its middle. The road carries the zone of each sample (`Road.zone`), turned round with it the other way and cut with
  it in a sprint.
- Trees. A zone keeps a share of the forest's trees: fields 0.1, a village 0.07, moor 0.03, smoothed over 40 m either
  way. Which ones it keeps is a hash of each tree's place (`hash2`, not the stream), and the stream draws every tree's
  numbers whether it is kept or not, so the trees that stand are the forest's own, where they were, and every rock
  and obstacle after them is as it was. Fewer trees dry the road through a zone (`shadeOf`), so its grip changes.
- Fences. In fields a fence runs along the road all the way (V's, which elsewhere follow the forest's clearings); in a
  village none.
- The ground (since 2026-12-14). Past a field's fence, `FIELD_EDGE` 6 m beyond the road's edge (`FENCE_BESIDE` is that
  number), the ground is ploughed soil, and off the road on moor it is peat under a mat of roots: a wheel sinks into
  them by its load (`ZONE_FIELD` and `ZONE_MOOR` in `stage.ts`; driving.md, Loose stuff, mud, fields and moor). Only on
  Earth's land where things grow, on a course not on snow, so of the courses COL DESCENT, MILL RACE and SWITCHBACKS
  have them, and the stages of the day and of the driver's own that draw zones. A village's and a forest's ground off
  the road stays grass.
- A village. Houses on both sides of the road every 14 to 24 m, facing it, their fronts 7 to 12 m from its edge
  (`HOUSE_BESIDE`), of the farms' house at 0.8 to 1 of its size, in the farms' paints; and stone walls 3.5 m from the
  edge (`STONE_BESIDE`), a stone every 2.5 m, broken for a gate every 20 to 35 m. On one side of its middle a square of
  30 m, where nothing is built and a crowd stands. No house stands within `HOUSE_BESIDE` − 1 m of any leg of the road,
  within 2 m of a tree or a rock, on a side road, at a bridge, within 25 m of the start or the finish, or where the
  ground under it falls more than its foundation is deep; no stone wall where the road's other leg is near. From a
  stream of numbers of their own, after the trees and the parts of the road; the things beside the road and the
  spectators keep clear of the houses and the walls.
- They stop a car. A house's four sides, set in by their thickness (0.25 m) so that their faces are the model's, and
  each stretch of a stone wall (0.3 m) are walls (`driving.md`, Walls). The stone walls are drawn in the roadside's
  mesh, 0.9 m high, leaning in to the top, in the rock's texture.
- Counted: COL DESCENT 63 houses and 557 stretches of stone wall, MILL RACE 30 and 266, SWITCHBACKS 22 and 260; the
  stages of 2026-12-14 to 16 63, 51 and none (that day drew no village). Generating one of them takes 130 to 310 ms in Node.
- Driven with `tools/drive.ts` on the eight courses, the rally car and the electric car, by the autopilot and with
  keys, before and after: the autopilot's 16 races as they were (the pace to a thousandth, the resets and the hits);
  with keys, the rally car on COL DESCENT 1.145 of the pace for 1.144, and the electric car on MILL RACE, already the
  wildest race (3.6 times the pace, 22 resets), now 2.9 times, 8 resets and 69 blows: 29 on the fences' posts along
  the fields, 6 on the village's walls, the rest in the forest. The fences that now run all along the fields are what
  such a driver meets most (PLAN, decisions: things that give way). `BEST_VERSION` v17.
- `test/zones.test.ts`: each stage's zones from its start, in order, never two of a kind in a row, of every kind
  among the stages of the day; an own stage forest all along, or with a village at every length; each sample's zone
  the one its share is in, the same the other way and in a sprint; the trees a zone keeps are the forest's own, fewer
  than a quarter of them in fields, villages and moor and more than nine in ten in forest; every house 6 m and more
  from every leg of the road, in a village, each side on a wall's face, with no tree within 2 m and no obstacle or crowd
  in it; every stone wall 3 m and more from the road's edge and each stretch a wall; the autopilot through the three
  courses' villages and two own stages' without a wall's blow. The houses and the walls are measured on the three
  courses, the twelve stages of 2026-12-01 to 12 and five own stages with villages, with hairpins, junctions and
  bridges, among them one (6 km, the tightest corners, layout 26) whose village is in hairpins, where a house placed by
  one leg of the road would stand by another. It fails with the trees not drawn through the stream, the zones not
  turned round the other way, a house's walls not set in, the stone walls not walls, the houses placed and checked
  nearer the road, or a house not checked against the road's other legs. A stone wall is never near another leg in
  120 own stages with the check taken out (3.5 m out from one leg, it is that far from the other by the road's own
  shape), so that check is not exercised.
- Seen on 2026-12-14 in headless Chrome: COL DESCENT's start in its village, houses red, yellow and cream down a
  slope, stone walls on both sides; MILL RACE's village at 2.5 km and its square at 2.6 km with the crowd by the end of
  a wall; SWITCHBACKS' at 0.7 km on open land; fields with fences on both sides at MILL RACE's 1.9 km; COL DESCENT's
  moor at 4.5 km; an own stage with villages at 2.4 km, fields and the village ahead; the own stage's screen with its
  Villages row. Not seen: a village at night, in fog or under snow (on a stage of the day or an own stage on snow, its
  roofs white), on a phone or on the user's graphics card.
- Not done: the three of `STAGES` could have zones, with the reference recorded again; a village's own things
  (a church, a shop, gardens); a stone wall that a car can be thrown over (no obstacle has a height: `driving.md`,
  Walls).

### Zones on the reference's three (2026-12-15)

The user chose on 2026-12-14 (`docs/PLAN.md`, AX): NORTH CUT, FROST LINE and RIDGE ROAD get fields, villages and moor,
as the other stages on Earth have. Their zones, chosen, each forest in its first fifth, where the driving school's
lessons on NORTH CUT and FROST LINE drive (`SCHOOL_TRACKS`): NORTH CUT forest, fields at 0.3, a village at 0.42,
fields at 0.48, forest at 0.6, moor at 0.84; FROST LINE forest, fields at 0.28, a village at 0.46, forest at 0.53,
moor at 0.78 (on snow the deep snow lies over the fields and the moor, which are no soils there); RIDGE ROAD forest, a
village at 0.22, fields at 0.28, forest at 0.45, moor at 0.72, forest at 0.9. The reference was recorded again
(`npm run record`): the worlds' and the meshes' digests changed, and of the races only NORTH CUT's trouble race, whose
car, placed 40 m before the first split and driven flat out with no steering, now runs off into a fence's post by the
field there at 16.6 m/s, so its splits came 1.33 s and 0.02 s later; the autopilot's races on all three, and the
others, are the same to the last bit. `BEST_VERSION` went to v26. `tools/drive.ts` on the three, in the rally car and
the electric car: the autopilot the same (no hit); the driver with keys at 0.85 met the scenery otherwise, the rally
car on NORTH CUT 1 reset where it had 0 and 0.11 of damage where it had 1.00, the electric car on NORTH CUT 9 resets
and 18 hits where it had 1 and 4, and on FROST LINE 3 and 10 where it had 0 and 2 (the fences and the walls of the
fields and the village, and the soft ground past them); RIDGE ROAD the same. Tests changed with it: a fixture that
wanted NORTH CUT forest all along takes it so (`{ ...STAGES[0], zones: forest }`); the ground the same either way
leaves out the samples within two of where a zone gives way to the next, which a point off the road may be taken to
either side of; the fields and the moor are soils; FROST LINE's zones have no fields on snow. With NORTH CUT's moor
taken out, the zones' test failed. Seen in headless Chrome on 2026-12-15, one picture each: NORTH CUT at 2.3 km, a
ploughed field behind its fence on the left; at 2.8 km the village, houses on both sides and its stone walls; at 5.7
km open moor with a few spruces; FROST LINE's village at 2.45 km under snow, its walls and its marker poles; RIDGE
ROAD's village at 1.7 km on the sealed road. The menu's pictures, at 1.2 km, are in the forest of the first fifth
and were not taken again. Off Earth the three are built as before to the last number (their obstacles, walls,
instances and ground the same with and without the zones, on the Moon, Mars, Titan, LHS 1140 b and a bare Earth).
Not seen: the soft ground and the fences in a run, at speed.

## Camps and colonies

Since 2026-12-14 (`docs/PLAN.md`, Y, the first part). The user chose on 2026-12-14 that the other worlds stay mostly
bare, with a few things. `camps` in `src/sim/world.ts` places them, `buildBase` in `src/render/models.ts` draws them.

- What. By the start of every course on the Moon, Mars, Titan and LHS 1140 b, a camp, keyed on the world's id (Earth's
  land with nothing growing on it has none). On the Moon a lander, a habitat, an open rover for two, four solar arrays
  and a mast; on Mars the habitat, a rover, the arrays and the mast; on Titan a lander that flies, the habitat and the
  mast, and no arrays (Dragonfly, the lander that flies there, runs on a radioisotope generator, and Titan's sunlight
  at the ground was not looked up); on LHS 1140 b, where nothing has gone, the habitat, the arrays and the mast, all
  chosen. No lander there: none is known that would come down through its air. Under every dome, on every world, a
  colony: two groups of three habitats by the dome's wall, 15 m or more inside it.
- The sizes, from search summaries of NASA's pages and papers, on 2026-12-14 (each read as a summary, not in the
  paper):
  - The lander: the Apollo lunar module's descent stage. It is 14 ft 1 in across at its widest and 10 ft 7 in high
    with its gear out. Its footpads are 37 in across, 31 ft apart across the diagonal (Grumman's sheet and NASA's
    overview and Key Facts). It is left without its ascent stage, as at the Apollo sites.
  - The habitat: NASA's Foundation Surface Habitat (a NASA paper of the 2022 ASCEND conference). The inflatable is
    6.5 m across and 5.2 m high, and the metal part 4.4 m across and 2.6 m high. Standing the inflatable on the metal
    part is chosen.
  - The open rover: the Apollo Lunar Roving Vehicle. It is 3.1 m long, 1.8 m wide and 1.14 m high, with a wheelbase
    of 2.3 m (NASA's SP-4214 and NSSDC). Its wheels 0.8 m across and its dish on a mast are chosen.
  - The rover: Perseverance, 3 m long, 2.7 m wide and 2.2 m high (JPL's quick facts). Its wheels 0.52 m across are
    from memory.
  - The lander that flies: Dragonfly, 3.85 m long and wide and 1.75 m high, an octocopter (NASA's fact sheet). Four
    pairs of rotors, each 1.35 m across, are chosen.
  - The sun stands at 51° by day on every world (`environment.ts`), so the arrays are the tilted kind on frames. The
    vertical arrays NASA plans for the Moon's south pole, on masts 10 to 16 m high, are for a sun near the horizon.
    Each panel 4 by 2 m tilted 30°, and the lattice mast 12 m high with its dish, are chosen.
- Where. The camp's middle is tried at 60 to 300 m past the start and then 40 to 200 m before it, on both sides, 52 to
  84 m from the road's edge. The camp stands where its habitat fits. Each other thing is tried at its own place in
  the camp's layout and at up to 16 places round it, and left out where none will do. Every thing stands
  `BUILDING_CLEAR` (45 m) and its own radius or more from every sample of the road, as the farms do (`OFF_ROAD`, 38
  m, puts a car back first). So no car reaches one, they are no obstacle, no race changes, and the best times keep
  their version. None stands on a boulder (a box of its radius and 1.5 m), on a side road, or on another thing. None
  stands where the ground under it falls more than `BASE_SPREAD` (1 m), which each model reaches below its floor.
  Things on wheels or skids need the ground under their wheels within 0.25 m, and stand at the middle of it. They
  come from a stream of numbers of their own, placed last.
- Counted: every course on the four worlds has its camp. The Moon's lander stands on 5 of 8 courses, the open rover on
  7, the rover on Mars on 6, the lander that flies on Titan on 7. In COL DESCENT's steep valley a camp has room for
  little: there are 2 to 5 things, 180 to 210 m past the start. Every dome has its colony of 5 or 6 habitats. Models:
  habitat 370 triangles, lander 356, open rover 312, rover 380, flying lander 312, array 58, mast 370.
- Driven with `tools/drive.ts`: the electric car on every course of the Moon, Mars, Titan and LHS 1140 b and under
  their domes, by the autopilot and with keys. The races were the same, column for column, before and after. The
  reference holds.
- `test/camps.test.ts` holds the camps:
  - a camp on every course of the four worlds, by the start, with only what its world has;
  - a colony under every dome by its wall, and nothing on Earth's land, bare or not, or on a test track;
  - every thing 45 m and its radius from every sample of the road, with no boulder in its footprint, not in another;
  - the ground under each thing, at 36 places, within its reach below its floor; under a thing on wheels, within a few
    centimetres of its middle;
  - each model of its size, within its footprint, reaching as far down as the ground may fall, its wheels within the
    circle the ground is read on.

  It fails with the camp placed and checked 30 m from the road, with the boulder check out, with the ground check out,
  or with the wheels allowed 1 m of slope.
- Seen on 2026-12-14 in headless Chrome:
  - NORTH CUT's start line on the Moon and Mars, the camp 81 m off to the left (on Mars it stands 30 m further on
    since the land's zones: see the next section);
  - from 28 m, on the Moon, the lander in gold on its four legs, the habitat with its straps, windows and hatch, the
    open rover, four arrays and the mast;
  - on Mars the six-wheeled rover; on Titan the lander that flies under the orange sky; LHS 1140 b's camp;
  - a colony's three habitats under CRATER RING's dome on the Moon.

  The domes' menu pictures at 700 m do not show a colony, so none was taken again. Not seen: a camp at night, in a
  storm of dust, or on a phone.
- Not done: marker poles along the road were left out. They would be in some ninety of the menu's pictures and the
  trailer, and the user asked for little on those worlds. The land's own zones are in the next section.

## The land's zones on other worlds

Since 2026-12-14 (`docs/PLAN.md`, Y, the second part; the user asked for "different zones if possible" on the other
worlds). A stage on the Moon, Mars, Titan or LHS 1140 b is a run of zones of its land along the road, as a stage on
Earth is a run of forest, fields, villages and moor. `landZonesOf` in `src/sim/stage.ts` draws them, and `LAND_ZONES`,
`landShares` and `bareLand` in `src/sim/world.ts` lay them. Best times v18.

- The kinds:
  - plain: the land as it was;
  - strewn: a field of boulders and cobbles;
  - smooth: few boulders and, on the Moon and Mars, fewer craters.
- What each world's are. Each share is of what the land has (`land.ts`); the shares are chosen.
  - The Moon: a strewn zone has 20 times the boulders and 3 times the stones; a smooth one 0.1 of the boulders, 0.4 of
    the stones and a quarter of the small craters.
  - Mars: strewn 12 and 2; smooth 0.1, 0.3, and half the craters.
  - Titan: strewn 5 and 4 (beds of cobbles); smooth 0.1 and 0.2 (the sand between its dunes).
  - LHS 1140 b: strewn 12 and 2 (blocks of ice); smooth 0.1 and 0.4.

  A field's boulders run up to 4.3 m across, where the land's reach 2.9 m (chosen). As the land's do, one of half a
  metre's radius or more within 45 m of the road stops a car. The stones' shares are not what a field lays. A cell
  lays floor(u · `land.stones`) stones and a field's cell floor(u′ · `land.stones` · (share − 1)) more, and the floor
  is not linear. So a field lays 5.5 times the Moon's stones (measured 5.56), 2 times Mars's (1.97) and 4.7 times
  Titan's (4.77). LHS 1140 b's land lays no stones near the road (0.8 a cell always rounds down to none, as before the
  zones), so its stones' shares do nothing. Smooth ground keeps its stone shares as given (measured 0.40, 0.30, 0.20).
  Changing the draw would move the fields' boulders, so it was left as it is.
- Where the facts come from, on 2026-12-14:
  - On the Moon, boulders lie in fields round young craters, densest near the rim, and thin as the crater ages (LROC
    counts by Watkins and others, read in a search summary, not in the paper).
  - On Mars, the plain at Viking 2's site, Utopia Planitia, is strewn with rocks to the horizon, some several metres
    across (JPL's captions, read in a search summary).
  - Fewer small craters means younger ground: the principle of dating a surface by its craters, from memory.
  - Titan's cobbles are Huygens's (picture-and-sound.md, The land of each world). LHS 1140 b's blocks of ice, where
    pressure broke it, are an assumption, as its land is.
- How they are drawn. Each course's zones come from its seed, from a stream of their own (`def.seed * 67 + 5`). A stage
  starts plain half the time and strewn or smooth a quarter each. A strewn zone is 250 to 600 m long, a plain one 600
  to 1600 m and a smooth one 500 to 1500 m. A plain zone is followed by strewn or smooth, even odds; strewn and
  smooth are followed by plain 6 times in 10. A stage's definition can list its own (`landZones`). Under a dome and
  on a test track the land is plain throughout, and so is Earth's land, bare or not. Each sample of the road has its
  zone (`Road.landZone`), turned round the other way and cut with a sprint, as `Road.zone` is. Each sample's shares
  are smoothed over 40 m either way.
- How they are laid. A cell of the ground takes the shares of the road sample nearest it, which `buildTerrain`
  records. The craters of a cell are the land's times its crater share. Where a share is under 1, a cell keeps a
  boulder or a stone by a number of its own (`hash2`), not by the stream. The stream draws every number as before, so
  everything else is where it was. Where a share is over 1, the boulders and stones beyond the land's come from a
  stream of their own (`seed * 73 + 6007`), placed after the land's. The rock banks on the inside of corners are the
  road's and stay in every zone.
- Measured with `test/land-zones.test.ts`, the boulders 16 to 40 m from the road's middle (beyond the rock banks) on
  the six courses and the landforms, in each zone kind against the same stages with the land plain throughout:
  - the Moon: strewn 2951 against 153, 19 times; smooth 61 against 566, 0.11;
  - Mars: strewn 12.4 times; smooth 0.10;
  - Titan: strewn 5.7 times; smooth 0.13;
  - LHS 1140 b: strewn 11.4 times; smooth 0.11.
- Driven with `tools/drive.ts`: the electric car on every course of the four worlds and under their domes, by the
  autopilot and with keys, before and after. The autopilot's races were as they were on all four worlds: every column
  of every row, the times, the heat and the battery too. The driver with keys runs wide and goes off, and met the
  fields:
  - on the Moon, MILL RACE: a blow at 9.0 m/s at 4521 m, in a field (4 hits for 1, 1.288 of the pace for 1.277);
    NORTH CUT: a hit with no damage, where it had none (1.200 for 1.208);
  - on Mars, MILL RACE: two blows at 4514 and 4542 m, in a field, and a flat tyre, where it had none (1.259 for
    1.250); NORTH CUT: one at 2381 m, in a field from 2271 m, where it had others before (1.231 for 1.247);
  - Titan and LHS 1140 b: the same but for one time on Titan (RIDGE ROAD 1.165 for 1.173).
- `test/land-zones.test.ts` holds it:
  - each stage's zones from its start, of every kind, none twice in a row, plain under a dome;
  - each sample's zone the one its share of the stage is in, the same the other way and in a sprint;
  - a plain zone's rocks and obstacles exactly the plain land's;
  - a smooth zone's boulders among the plain land's, a tenth of them, and a strewn zone's all of them and many more,
    as many of them obstacles;
  - a field's stones as many as a cell's draw gives, by its closed form, and smooth ground's its share;
  - the Moon's craters on smooth ground a quarter of the plain land's, cell by cell, against the land with none;
  - Earth's bare land unchanged;
  - the autopilot through NORTH CUT's fields on the Moon without a blow.

  It fails with nothing thinned, the fields' boulders drawn from the land's stream, the craters not scaled, the
  fields' boulders not obstacles, or the zones not turned round.
- Seen on 2026-12-14 in headless Chrome:
  - NORTH CUT on the Moon, in its field at 2.35 km, from behind and from the side: boulders a metre and more across on
    both sides, where the plain land has a few;
  - its smooth ground at 1.5 km; Mars's field at 2.35 km, dark blocks on the ochre plain;
  - on Titan and LHS 1140 b a field is hard to tell from the plain land at the road: Titan has few boulders to start
    with (it was seen with 4 times them, before they were made 5), and LHS 1140 b's blocks are white on the snow;
  - NORTH CUT's camps on the Moon and Mars among the fields. On Mars a field at the start moved the camp from 60 to 90 m
    past it; on the Moon two arrays moved, and on RIDGE ROAD the Moon's lander and mast and Mars's rover and arrays.
    Every course keeps the things it had;
  - the 71 new menu pictures, by day and in each weather and hour, beside the old: more rocks where a field is in view,
    and no car facing one.

  71 of the menu's pictures of the other worlds were taken again (all but COL DESCENT's, whose picture stands in a
  plain zone, and the domes'). Not seen: a field at night, in a storm of dust, or on a phone.

## The splits' arches

As the user asked on 2026-12-14 ("add checkpoint markers to track"): an arch over the road where the race takes each
of its two splits, a third and two thirds of the way from the start line to the finish (`race.ts`: `run`; since 2026-12-17 a stage may
have more, `StageDef.splits`: CRATER RIM, DUNE CORRIDOR and NANEDI CANYON four), so the
driver sees a split coming. `buildArchMesh` in `render/stage-mesh.ts` (`splitsOf` gives where, from
`splitShares` in `stage.ts`, as the HUD's ticks and the route's): a tube of lime cloth blown up, 0.45 m thick
(`ARCH_TUBE`), its legs 1.2 m beyond the road's edges (`ARCH_OUT`) on the ground and 0.3 m into it, round at the
corners (1.6 m), the middle of its top 5.4 m over the higher of its feet and the road (`ARCH_HIGH`); and on its top
a banner 4.8 by 1.2 m on each face, SPLIT 1 to SPLIT 4 in the start's lime on slate (a texture layer of its own,
`L.SPLITS`). Every number and colour is chosen.

- It is air in cloth, so it stops nothing, as the snow poles do: it is in the picture and not in the stage, so no
  race changes, the reference holds and the best times keep their version. A car that runs wide at a split goes
  through a leg as it is drawn, as through a snow pole (`docs/PLAN.md`: things that give way). The start and finish
  gates' posts stop a car and are part of the stage (`st.gates`, obstacles pushed before the rest); arches there would
  have moved everything placed after them. The arches are a mesh of their own, as the reference records the gates'.
- On every world and under every dome, as the start and finish are, the other way and in a sprint (where the stage's
  own start and finish are), and on the courses on a world's landforms; on a test track of a road too, where the race
  takes splits as on a stage (the strip's at 400 and 800 m from its start line, which the lessons on it may pass), and
  none on open ground, where no split is taken.
- Nothing keeps clear of the arches, and nothing had to: measured with a scratch script, at 1.2 m beyond the edge no
  obstacle, wall, thing beside the road (a post, a pole, a snow pole, a sign) or crowd stands within the tube and a
  margin of a foot, no side road and no other leg of the road is there, and the ground is within 1 m of the road's,
  at all 44 splits of the courses both ways and in their sprints on each of the five worlds, the 600 splits of 150
  of the driver's own stages driven both ways on Earth (with villages, bridges and junctions), and the 240 of 120
  stages of the day on Earth and on the Moon; one of those is within 8 m of a bridge's end, on ground. At 2.5 m out five splits on Earth's courses had
  a tree or a rock in a foot, at 4.5 m eighteen.
- `test/arches.test.ts`: the autopilot through NORTH CUT, the other way, RIDGE ROAD's sprint and CRATER RING, the car
  crossing each arch's line in the tick of its split; the banners at their splits over the road, each the split's row
  of the texture, and every triangle of the tube facing out; none on open ground; nothing in a foot on every course
  both ways on Earth and the Moon, and on the courses laid for a world both ways on it. It fails with the
  splits at thirds of the road's length, the banners' rows swapped, the legs 3.5 m out, or the tube wound inward.
- The menu's pictures with an arch in view taken again: CRATER RING and BASALT YARD on every world (the arch 167 and
  33 m ahead). FROST LINE and SWITCHBACKS have one 500 m ahead of theirs, CRATER RIM 533 m and DUNE CORRIDOR 800 m:
  out of sight in FROST LINE's on Earth and the Moon, SWITCHBACKS' on Earth and CRATER RIM's (taken again or looked
  at), and those pictures were not changed; the others of those courses (the other worlds, the weathers and hours)
  stand at the same place on the same road and were not looked at.
- Seen in headless Chrome at 1280×720: FROST LINE's first arch from 80 and 20 m and from the side at 5 m, NORTH CUT's
  from 100 m, RIDGE ROAD's on the Moon from 70 m (olive in the Moon's light), the tarmac strip's from 110 m, and the
  new menu pictures beside the old.
  Not seen: at night, in fog or rain, from the cockpit, in a replay.
- Signs where there is no air (2026-12-14, as the user asked: "on the moon and planets without atmosphere, remake the
  checkpoint arcs to small roadside signs (that does not stop the car)"). No air blows a cloth arch up there, so on a
  world with no air and not under a dome (the Moon, or a world of the driver's own with none: `view.ts` gives
  `createStageView` the air that the stage is driven in) a sign stands at each foot's place: a grey post 8 cm thick
  (`SIGN_POST`), from 0.3 m in the ground to 1.6 m over it (`SIGN_TOP`), and on its top a board 1.6 by 0.4 m
  (`SIGN_BOARD`, the banner's shape) with the split's row of the banner's texture on each face, one to a car that
  comes and one to a car that goes. In the picture only, as the arch is. Mars, Titan and LHS 1140 b keep the arch; so
  does a dome on the Moon, which has air. Sizes and colour chosen. `test/arches.test.ts`: on the Moon on NORTH CUT and
  RIDGE ROAD the other way, the boards at their splits at 1.2 m beyond the edges, the middle at the board's half below
  the post's top over the ground there, 0.4 m high, each the split's row, the faces facing along the road one way
  and the other, and nothing higher than a sign; under the Moon's dome the arch, whether the world outside has air or
  not, and on the Moon with air the arch. It fails with the signs under a dome too, or the boards 0.4 m higher. Seen in headless Chrome at 1280×720: NORTH CUT's first split on the Moon
  from 40 m and 12 m (two small boards, SPLIT 1, readable from 12 m). No menu picture had an arch on the Moon outside
  a dome in sight (see above), so none was taken again.
