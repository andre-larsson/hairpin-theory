# Cars and worlds

The car and the world as arguments of the simulation: the rules for a number that was chosen on Earth, the vehicles,
what was measured on other worlds, the super-Earth, and a stage, a world and a car of the driver's own.

## Environment and vehicle

`src/sim/environment.ts` (`EARTH`, `MOON`, `MARS`, `TITAN`, `LHS_1140_B`, `WORLDS`; each with `gravity`, `airDensity`
and `oxygen`, the density of the oxygen in the air: Earth 0.278 kg/m³, Mars 2.4e-5, the Moon, Titan and LHS 1140 b
none; `underDome(world)`, the world's gravity with Earth's air) and `src/sim/vehicle.ts` (`RALLY_CAR`, `CLASSIC`,
`FRONT_DRIVE`, `ELECTRIC`, `VEHICLES`, `setUpFor`, `breath`, `withWing`). `makeCar(stage, vehicle, environment)` and
`buildPace(road, vehicle, environment)` take them; no number in sim or game may assume Earth or one car. The rules:
(a) weight, drag and downforce use the environment as it is, and a combustion engine's torque the oxygen of its air:
in proportion to it, up to the oxygen it is tuned for (`vehicle.oxygen`; no more above it, which its fuel system would
not give), as `car.breath`; the pace's power alike. An engine runs where that torque at idle is more than its own
friction there (`engineRuns` in `physics.ts`: a seventh to a fifth of Earth's oxygen for these engines, since their friction is the EPA's
line of 2026-12-10, see `ENGINE_BRAKE` in `vehicle.ts`; with the friction before it, about a quarter); `createRace`
refuses a car whose engine does not run, `makeCar` does not, so a test can put any car anywhere. (b) A number that
Loose Gravel chose for the driver on Earth is written as chosen and scaled, so that on Earth the scale is exactly 1:
by `gravity / CALIBRATION_GRAVITY` the 10 m/s² of the steering lock; by its square root (`car.speedScale`), which is
how the same car does the same thing under another gravity, the 30 and 36 m/s over crests and the 3 and 6 m/s at the
start in the pace, every speed in what helps the driver (where the steering aid fades in, where the brake aid starts,
how the key steering slows with speed) and the autopilot's gains, with the times that the steering aid and the
autopilot look ahead divided by it (so it stops at 0.05, `MIN_SPEED_SCALE`: with no gravity nothing drives, but every
answer stays a number); and by `gravity / vehicle.setupGravity` the fifth of the brake that the brake aid leaves on a
locking wheel (as it was, that fifth is more than a tyre holds on the Moon, and the aid did nothing there). (c) Loads
in newtons that belong to a part stay as they are: the tyre's `load`, the bump stops, the hull. (d) A vehicle is set
up for one gravity (`setupGravity`): its springs keep the length the setup gave them there, so under less gravity the
same car rests higher with less droop travel, and its engine and its brakes are far more than the tyres hold.
`setUpFor(vehicle, gravity)` makes the car for another gravity: springs and anti-roll bars in proportion to the
gravity; dampers and the differentials' couplings by its square root (the couplings' limits in proportion); the
engine's torque by the gravity to the power of 1.5 with the final drive shorter by its square root, so that the tyres
get as much of what they hold as before, in the same gears at the same revs, and what the engine holds back with the
throttle closed alike (left as on Earth it braked the Moon's car fifteen times too hard, and spun the rear-wheel-drive
car off the road); the engine's inertia and the brakes in proportion; the pace's power and top speed alike. It refuses
a gravity of zero. The page uses it (`?setup=earth` does not). `test/worlds.test.ts` holds that such a car rests as on
Earth, answers a push the same way in the world's own time to a hundredth of a millimetre, slows in gear with the
throttle closed as on Earth to 0.5% of the speed it loses, and has Earth's pace at every sample of the road, slower by
the square root of the gravity ratio. It rates the tyres for the load there (the tyre's `load` in proportion to the
gravity), as a team would fit tyres sized for the car's weight: a tyre grips less for its load the more it carries,
and with the tyres as on Earth, under 2 g every car ran off north-cut and was wrecked (the pace counts on the grip the
tyre has at its rated load), and under a low gravity the tyres gripped some 7% more. What `setUpFor` does not scale,
so that a car set up for a world is like itself on Earth and not the same: the times of the gearbox, the turbo and the
pedals, the bump stops, the air, and what loose stuff holds a wheel by (a `Layer`: the same newtons under any
gravity, as pressing snow is work against its bonds and its plough is its momentum; until 2026-12-14 a drag in N per
m/s, which since 2026-12-12 the step scaled by `gravity / CALIBRATION_GRAVITY` itself: driving.md, Loose stuff, mud,
fields and moor; a world's soil, step 6, goes by the load instead).

## Vehicles

A `Vehicle` is a `CombustionVehicle` or an `ElectricVehicle` (`powertrain`), with the body, the wheels, the axles'
differentials, the brakes, the suspension, the tyres and the pace's numbers in common. A combustion car has an engine,
a clutch, a gearbox, a share of the torque for the front axle (`driveFront`) and a centre differential. An electric
car has a `Motor` on each driven axle (`front`, `rear`): torque up to its base speed, power above it, nothing at
`maxRpm`, a fixed reduction, the rotor's inertia, and with the throttle closed it takes back up to `regenTorque` and
`regenPower` against the way it turns, fading out below 300 rpm; no clutch, one gear forward (D), reverse by the brake
at a standstill; nothing links the axles. Backing, the inverters hold the wheels to `reverseTop` (`backShare`: all the
throttle up to 4% short of it, none at it, and the motors brake the wheels as they give back), 24 km/h on Earth and
that times the square root of the gravity elsewhere (`setUpFor`): 32.8 km/h on LHS 1140 b, 9.7 on the Moon. As the
user asked on 2026-12-14: a motor turns either way alike, and until then the car backed as fast as it went forward,
205 km/h. Looked up (searches, summaries): a road car's software holds it, Tesla's Model X to 24 km/h (its owner's
manual); racing rules ask only that a car can back, Formula E's with its rear motor (technical regulations 2025-26,
article 9.4, read), and electric rallycross's (Article 279E and RX2e, 2024, read) say nothing of it. The scale by the
gravity is chosen: the speed at which a driver keeps control of a car goes with it as a corner's speed does at the same
grip. The combustion cars back in a gear, to 63 to 70 km/h at the redline on Earth (by their gearing, which `setUpFor`
scales alike). `test/vehicles.test.ts` holds the electric car to it on Earth, LHS 1140 b and the Moon, with the aids
and without; with no hold it backed at 205 km/h, with the hold scaled by the gravity itself at 44.6 on LHS 1140 b. With aids, each axle's inverter holds the wheelspin to the tyre's best slip
(`spinLimit`: all the throttle up to `kp`, none at twice it). The handbrake takes the clutch of a car that drives its
rear wheels, not of a front-wheel-drive car, and stops an electric car's rear motor. `RALLY_CAR` is Loose Gravel's
car, held by the reference. `CLASSIC`: rear-wheel drive, 980 kg, no turbo, 218 N m at 7000 rpm, a limited-slip
coupling at the back. `FRONT_DRIVE`: front-wheel drive, 1020 kg with 60% on the front wheels, no turbo, 225 N m at
6000 rpm, a limited-slip coupling in front, a stiff rear. `ELECTRIC`: 1350 kg, 95 kW in front and 125 kW at the back
(about the four-wheel-drive car's power; with 300 kW the driver with keys went off the road in every other stage),
16,000 rpm through 9:1. `test/vehicles.test.ts` says what each must do. The automatic gearbox of a combustion car goes
by the speed over the ground as well as by the revs (`groundRpm`): it shifts up only where that speed puts the next
gear 10% above `shiftDown` (`UPSHIFT_MARGIN`), and down only where it keeps the lower gear under `shiftDownTo`; so
wheelspin cannot shift it up, it cannot hunt between two gears, and locked wheels cannot walk it down to first at
speed. Loose Gravel's rule went by the revs alone, and every car hunted between first and second at full throttle (on
snow the rear-wheel-drive car 15 times in 12 s); with the new rule they pull away faster (on snow that car makes 28
m/s in 12 s where it made 20). With aids, a combustion car has traction control: the engine gives no more than the
driven axle that spins the most lets it, by the same `spinLimit` as the electric car's inverters; the hunting had been
a crude traction control, and without one the driver with keys went off the road more often. Still fixed inside
`physics.ts`: clutch slip, shift times, `FRONT_GRIP`, the steering aid, the reduction's efficiency (0.97).
`test/arguments.test.ts` holds that each of `RALLY_CAR`'s 81 numbers or groups of numbers (the hull by coordinate, the
torque curve as one) and each of `ELECTRIC`'s changes one of six short runs on gravel, that the oxygen of the air
changes the first and not the second; the snow and tarmac setups and tyres are not in that test. The heat numbers
(each disc's seven, and the motors' heat and efficiency) change only the temperatures in those six runs;
`test/heat.test.ts` holds them. The body on screen is one shape for every car, with the wheels where the vehicle has
them and its own paint (`LOOKS` in `car-body.ts`). `FAN_CAR` (since 2026-12-15, AZ of `docs/PLAN.md`): the electric car
with two fans and skirts that press it down whatever its speed, wherever there is air, and its springs, dampers, brakes,
differentials and tyres made for that load (`driving.md`, The fan car); it is the fifth car, so on the Moon and on
Mars, where an engine cannot run, two cars do.

## Other worlds and cars, as measured

Other worlds and cars, as measured on 2026-12-07 (`test/worlds.test.ts` and `test/vehicles.test.ts` hold a part of
it). The autopilot at 0.9 of the pace, each car set up for the world. On Earth every car finishes every stage with no
reset and no damage, in 1.11 to 1.16 times the pace; the pace of `CLASSIC` is 6% slower than `RALLY_CAR`'s, of
`FRONT_DRIVE` 4 to 5%, of `ELECTRIC` the same. `ELECTRIC` finishes every stage on the Moon, Mars and Titan alike (1.11
to 1.14 times the pace). A driver with keys, where every input is all or nothing (`keysDriver` in `test/support.ts`),
at 0.85 of the pace: on Earth `RALLY_CAR` finishes with no reset in 1.18 to 1.31 times the pace, `CLASSIC` with 0 to
2, `FRONT_DRIVE` with none in 1.2 to 1.3, `ELECTRIC` with 0 or 1 in 1.15 to 1.33, and on the other worlds with none in
1.15 to 1.3. After the gearbox's rule and traction control changed, the driver with keys had 0 or 1 reset a stage with
the three combustion cars, in 1.16 to 1.30 times the pace. What this showed: the autopilot does not come back from a
spin, where a player presses R; the pace does not know the air, which is right for the Moon, Mars and Titan, where a
low gravity keeps the speeds low (on Titan the autopilot never passes 15 m/s), and would be too fast for a world with
thick air and a high gravity; under LHS 1140 b's 1.87 g in 1.35 kg/m³ of air it still holds (see Super-Earth). The
2500 N in the slide measure is for dust; the sound measures a tyre's slide itself, from its slip and its load. The
distances in the race rules are as on Earth. These measurements were made on Earth's land on every world, before the
land was each world's own (see Land). At 2 g (`node tools/drive.ts --gravity 19.62`, each car set up for it, on
Earth's land, in Earth's air), measured on 2026-12-07: the autopilot drives every course in every car with no reset
and no damage, in 1.11 to 1.16 times the pace; the driver with keys has 0 or 1 reset a course, but on north-cut it
still hits trees and wrecks every car (the car answers √2 times quicker in the world's time, and the keys' steering
does not); the hottest brake on the flat courses is 652 °C. On the Moon, Mars and Titan, with the tyres rated for the
load, the autopilot finishes every course it can run (the electric car everywhere, every car under a dome) with no
reset and no damage in 1.11 to 1.16 times the pace, and the driver with keys with at most one reset in 1.15 to 1.27.

## Super-Earth: LHS 1140 b

Super-Earth, as the user asked on 2026-12-07 ("add a real super-earth"): LHS 1140 b (`LHS_1140_B` in `environment.ts`,
`?world=lhs1140b`), chosen from five candidates that a search of the papers gave: the others (LHS 1140 c, GJ 486 b,
LTT 1445 A b, GJ 1132 b) are rock with no air seen, but at 420 to 990 K, where the motors are held back from 423 K;
LHS 1140 b is temperate, and its gravity is the highest of them. Measured: 5.60 ± 0.19 Earth masses and 1.730 ± 0.025
Earth radii (Cadieux et al. 2024, ApJL 960, L3, https://arxiv.org/abs/2310.15490), so G M / R² is 18.33 m/s², 1.87 g
(`GM_EARTH`, `R_EARTH`: the IAU's nominal values); its star, an M4.5 dwarf of 3096 K and 0.2159 solar radii, 0.0946 AU
away, gives it 0.43 of Earth's light. Assumed, as the code says where each is: that it is locked to its star (the star
stands still; at 51° up the place is 39° from the point under it); its air, 1 bar of nitrogen, the input of the
paper's climate models (JWST hints at nitrogen at 2.3σ, Cadieux et al. 2024, ApJL 970, L2,
https://arxiv.org/abs/2406.15136, and does not rule out no air; ice in sunlight would not last in vacuum), so 1.3488
kg/m³ at 250 K (NIST) and no oxygen: outside a dome only the electric car and the fan car run; its temperature, 250 K (snow that
takes in half of the 455 W/m² there comes to 252 K); its ground, snow on ice over an ocean frozen over (its density
says a tenth or more of its mass is water), with no plants, no craters, few blocks of ice and chunks of ice by the
road (`LHS_1140_B_LAND`, `looseSnow`: a course on gravel is on snow, `landStage`, and the ground off a sealed road is
a snow course's, `groundOf`, where the tyres grip as on a snow course's verge and ground, `tyreOn` in `physics.ts`:
off the road the ground, not the tyre, sets the grip); north-cut and frost-line are on snow, ridge-road and
col-descent sealed. The light (`PLACES.lhs1140b`, `Place.star`, `starLight`): the star's light is a black body's
against the Sun's taken as one at 5772 K, by channel, times its disc's area (0.19, 0.10 and 0.04 of the Sun's red,
green and blue at Earth; together the Stefan-Boltzmann law gives the paper's 0.43), from a disc 1.2° across; a real
red dwarf's visible light is less than a black body's (an assumption); its air scatters as Earth's does per kilogram,
half Earth's column under 1.87 g, with a height of 4.05 km and no dust. The exposure adapts to the brightness and not
to the colour, as on every world, so the snow is drawn as a camera balanced for the Sun shows it, orange-tan; an eye
there would adapt and see it whiter. The sound: nitrogen at 1 bar and 250 K (NIST: 322.33 m/s), +0.28 dB against
Earth's air. Measured on 2026-12-07 (`node tools/drive.ts --world lhs1140b`, each car set up for 1.87 g): the electric
car with the autopilot at 0.9 finishes every course with no reset and no damage in 1.11 to 1.14 times the pace, but on
north-cut, where landing a crest the body touches the snow once and takes 0.2% damage (`setUpFor` leaves the bump
stops as on Earth); with keys at 0.85 in 1.15 to 1.45, with one reset on frost-line; on col-descent its hottest brake
is 700 °C, past the fade (625 °C with keys); under a dome every car finishes with the autopilot with no reset, and
with keys with at most one. `test/super-earth.test.ts` and `test/land-drive-lhs1140b.test.ts` hold it. Checked in
headless Chrome by eye on north-cut, ridge-road, col-descent and crater-ring. The world's name is `Environment.name`,
which the page shows.

The islands at the ocean's edge (2026-12-14). The user asked for LHS 1140 b as an ocean planet, with water on the
horizon, and chose "snowy islands at edge" and to keep 1 bar. Looked up (WebSearch on 2026-12-14, summaries): with air
like Earth's, the climate models of Cadieux et al. 2024 give it a snowball with a "bull's-eye" ocean about 4000 km
across under the star, up to about 20 °C at its middle (the press release, as eurekalert and sciencedaily give it, and
Wikipedia's article; the paper not read). The courses are now on snowy islands at the icy edge of that ocean, 2000 km
from the point under the star: 10.4° round its 11,034 km radius, so the star stands 79.6° up (`Place.sunUp`,
`dayOf` in `light.ts`; every other world keeps SUN's 51°, and the low sun and night are as they were: LHS 1140 b does
not turn and has neither). There it gives 576 W/m², and snow that takes in half of it comes to 267 K, −6 °C (the half
is chosen; snow and ice reflect far less of a red dwarf's light than of the Sun's: Joshi & Haberle 2012 and Shields
et al. 2013, their abstracts read): a little colder than sea water freezes, as at the edge of the ice. Nitrogen at
1 bar and 267 K is 1.26255 kg/m³, 6.4% thinner than at 250 K, with sound at 333.144 m/s, a viscosity of
1.63324e-5 Pa s, a conductivity of 0.0235407 W/(m K) and heat capacities of 1041.45 and 742.847 J/(kg K) (the NIST
Chemistry WebBook, its table for 267 K read on 2026-12-14). Its air's height is 4.32 km. The ground stays snow.
Measured with `node tools/drive.ts --world lhs1140b --drivers auto,keys`, before and after: the electric car in the
open with the autopilot at 0.9 takes the same share of the pace (1.112 to 1.156) with no reset; with keys at 0.85
it was put back 5 times on the six courses and now once (north-cut 3 to 1, frost-line and mill-race 1 to 0). Its pack
starts at −6 °C, over the 263 K it is held at, and gives 0.73 of the current where it gave 0.67; its tyres run 20 °C
warmer (82 to 100 °C before, 101 to 118 after), its motors 19 to 21 °C, its brakes up to 25 °C. Under a dome nothing
changed. v20 of the best times. `test/super-earth.test.ts` (the density and the sound against the ideal gas at
267 K), `test/conditions-light.test.ts` (the star's height and way), `test/pack.test.ts` (the pack at 267 K, written
out again) and `test/atlas.test.ts` (the chart's colours, the sky's ring now #494b46) hold it.

The sea and the life (2026-12-14, the same request), in the picture only:

- The sea. Round the islands lies the sea, SEA_BELOW (25 m) under the lowest of the road (`seaLevel` in
  `far-land.ts`). The far land of an ocean world does not rise from the road as elsewhere. From 100 to 600 m past the
  road (`ISLAND`) it falls to 30 m under the sea. Where a noise is high, other islands rise out of it (`ISLES`, over
  2.2 km). Where a cell of the far land is under the sea, a flat cell of sea is drawn at its level (`buildSea`): a
  texture of dark water with floes of ice (`L.SEA`), tinted darker in the shallows, where the life's mats would be.
  It has a gloss: water's f0 of 0.02, its roughness 0.25 (chosen). Past the far land, at 6 km, the sky draws the sea
  under its horizon (`uSea`, half the horizon's light) and no ridges. The stage's own land rises 11 m from 95 to 170 m
  off the road, which hid the sea. So the picture lowers it there by up to 22 m (`SHORE`, `SHORE_FALL`, `shoreDrop` in
  `stage-mesh.ts`), with what stands on it. The stage's land is not lowered: the wheels' search for the ground goes by
  the land's steepest slope (`physics.ts`). Lowering it in the stage changed that slope on 8 of the 16 courses and
  ways (measured), and so would have changed the driving. No car is 95 m off the road, which puts one back at 38 m.
  That was not so behind the start until 2026-12-14: the user backed off the start of the day's stage (BLACK RUN) and
  drove over the sea, the car and its marks in the air over the lowered land. Past an end of the road its nearest
  point is that end, and the car's `d` is only the part of the way to it that lies across the road, so a car that
  backed straight off it was never put back. Reproduced in Node: 172 m behind the road's first point, `d` 3.9 m, the
  picture's land 22 m under the car. Now past an end a car is put back by its distance from that end (`run` in
  `race.ts`), and beside the road as before, so the reference is unchanged. `test/race.test.ts` backs a car off
  north-cut's start: it is put back within a metre of 38 m from the road, `d` under 19 m all the way; with the old
  rule it never was.
  A dome on LHS 1140 b shows the sea outside, through its glass. A world of the driver's own made from LHS 1140 b with
  no air has no sea (`view.ts`): water does not stay liquid in vacuum. All the numbers are chosen.
  Since 2026-12-17 ICE COAST (`stages.md`) runs round an island of its own shape, which goes on down under the sea: none of
  its land is lowered by `SHORE` or `ISLAND`, and the other islands begin at 1.4 times its radius (`ISLE_OUT`). From that road
  the sea is near enough to see its floes, and that its texture repeated every 60 m; so it is now laid without its repeat, as the
  land is (`layerKinds` in `theme.ts`), on every course there.
- The life. As the user asked: no intelligent life, only forms like plants, or like the life of Earth's Proterozoic
  eon, at 1.87 g. Looked up (summaries): under a red dwarf a photosynthesizer may absorb all the light it can and look
  dark or black (Kiang et al. 2007, Astrobiology 7, 252, as NASA's account gives it), or use the near infrared (Lehmer
  et al. 2021). No search found anything on life's shapes under a high gravity, so the shapes are chosen, from Earth's
  (`LifeKind`, `life` in `world.ts`, `buildLife` in `models.ts`):
  - mats, dark red-brown patches on the snow, as microbial mats were in the Proterozoic and as snow algae are on Earth;
  - cushions, low dark mounds banded at their sides, as stromatolites are;
  - fronds, short and stout, as the Ediacaran's were in the sea.

  Under 1.87 g nothing stands higher than 0.6 m. There are about 7 clusters to a kilometre, 5 to 40 m past the road's
  edge, clear of every obstacle. The life is no obstacle, as ferns are not. It comes from a stream of numbers of its
  own, placed last. There is none under a dome, on a test track or on open ground.

`node tools/drive.ts --world lhs1140b --drivers auto,keys` gives every column as it was before the sea and the life,
so the races are unchanged; v20 stays. `test/ocean.test.ts`:

- The life: on every open course both ways; past the road's edge and clear of obstacles; none elsewhere; no higher
  than 0.6 m.
- The sea: at its level and in its layer, none near the road, islands far out, and none elsewhere.
- The shore: the land mesh lowered by the law written out again, and Earth's as the grid.

It fails with the shore starting 20 m nearer, or the life 1 m off the road. The menu's eight pictures of LHS 1140 b
were taken again. Seen in headless Chrome at 1280×720:

- NORTH CUT at 1.2, 2.6 and 6.1 km: the sea on the horizon, a lagoon, and islands.
- RIDGE ROAD, MILL RACE and COL DESCENT.
- Two clusters of cushions, mats and a frond.
- The eight pictures beside the old.

The sea is 163,000 triangles on 83,000 points shared between its cells (NORTH CUT), where the far land it covers had
158,000 triangles. It costs 25 ms more to build there, 159 ms in all, measured in Node. How it draws on a weak
graphics card was not measured.

The floes, a pixel or two at the sea's distance from the other courses, are seen from ICE COAST. Not done: waves, a shore with surf, the floes
moving, the sea's own haze over its distance (it takes the air's), and sea life seen in the shallows (only their
tint).

## Cars made for each world (2026-12-15)

AL of `docs/PLAN.md`, as the user chose on 2026-12-09 and 2026-12-14: rally cars made for a world of their own.
`VEHICLES` stays the five cars that are offered everywhere they run; `WORLD_CARS` are those made for one world, each
with `home`, the world's id; `CARS` is both, in the page's order, for the choice, the menu, the chart and
`tools/drive.ts`. Chosen without the user: a world's car is offered on its world alone, in its open air and under its
domes, and not on a world of the driver's own based on it, nor in a rally with a stage on another world (`resolve`:
`Run.cars`); on a portal track, as built for its world on every world there, so only the high-gravity car runs them
since 2026-12-21, when the car there became one car throughout: the rovers' springs would not carry them on LHS 1140 b
(`portals.md`, One car through every portal); it is built for its world's gravity, so the setup has no "Built for" row for it, and its best times are
kept under one key whichever way the choice is set up. A car with `bare` is built with no aero kit (`withKit` leaves
it as it is), and the setup has no row for the kit. Each is the electric car made for its mass and its world's gravity
(`madeFor`: `withBuild`, then `setUpFor`), its power a share of what that gives it, on its own wheels with its motors
geared to the electric car's speeds on them, and since 2026-12-20 its motors' heat sized by their power, as the
electric car's is on every world (`driving.md`, A panel that faces the sky); then its own size and what else was chosen. The status line, the cars'
card ("Made for the Moon, and driven only here.") and the chart's "Cars" fact name them.

Each is made against what limits the electric car on its world (`tools/drive.ts`, 2026-12-15, the electric car set up
for the world, both drivers): on the Moon the grip, 15 m/s at most and the driver with keys off the road 6 times in
nine stages; on Mars the cold pack, which gives 0.67 at the start; on Titan the air, 13 m/s at most; on LHS 1140 b the
brakes, 627 to 734 °C on the long descents, past their fade at 650 °C, and up to 12 kWh of the 40. The figures below
are each car against the electric car set up for its world, on that world's courses (nine on Titan, eight elsewhere),
the time's median and its range over the stages.

The rovers' size is the Apollo Lunar Roving Vehicle's (its page on Wikipedia, read on 2026-12-15 through a summary: a
wheelbase of 2.3 m, wheels 81 cm across, 36 cm off the ground, 210 kg that carried 440 kg, four motors of 0.19 kW,
13 km/h; its track of 1.83 m from memory): wheels out beside the body, on arms and under fenders, and 10 cm more travel
to the springs' stops (chosen). Their centre of mass is as low as the electric car's. 11 cm higher, for the clearance,
the driver with keys left the road 3 times on the Moon where it now leaves it once, and on Mars, with a pack kept warm
too, 13 times where with the warm pack alone it left it twice.

Since 2026-12-17 the Moon rover has 1.3 times the electric car's power per tonne and not 0.7: the user found it a bit too
slow on CRATER RIM as laid for the Moon (`stages.md`). Two things held it: the power, and its pace's top speed of 53
km/h, which `withBuild` lowers by the cube root of the power, as the air's drag would; the Moon has no air, so it is now
the electric car's there, 76. The autopilot on CRATER RIM: 450 s before, 425 with the top speed alone, 414 with the power
per tonne of the electric car too, 411 with 1.3 times it and 409 with 1.6, where the electric car takes 409: past that the
grip sets the pace. Its pack goes with its power, 5.2 kWh for 3.8, and its mass stays 650 kg. On the other courses it is 2 to 3% quicker. Over every course on the Moon both ways the autopilot has no reset and
no damage in it; the driver with keys 2 resets in all, the electric car 8. What follows is the rover until then.

The Moon rover (`MOON_ROVER`): light and with less power, as the user chose on 2026-12-09 ("Less power makes a car
easier to hold, not quicker in a corner": the plan). As heavy as the Roving Vehicle full, 650 kg. Chosen: its power
per tonne 0.7 of the electric car's set up for the Moon (5.0 kW; the Roving Vehicle's 0.76 kW is no rally car's), its
wheels' inertia 1.1 kg m², foil gold, no aero kit and no exhaust. On the Moon: the autopilot 3.5% slower (2.4 to 5.7%;
13 m/s at most against 13 to 19), the driver with keys as quick (−4.6 to +4.9%), off the road once where the electric
car was 6 times, hurt 0.41 where it was 0.63. With the electric car's power per tonne it was 1.2% slower for the autopilot, the
driver with keys 0.7% quicker, off the road once too and hurt 0.22: with its centre of mass as low as the electric
car's, less power did not make it easier to hold. Raised 11 cm, the driver with keys left the road 18 times with all
the power and 3 times with 0.7 of it. Less power is the user's choice of 2026-12-09, and it stands (Decisions for the
user in `docs/PLAN.md`).

The Mars rover (`MARS_ROVER`): Mars's grip is low too, and its air too thin for an aero kit (`menu-recommend.md`), so
it is a rover: 900 kg, the electric car's power per tonne made for Mars, white, no kit (all chosen). On Mars: the
autopilot as quick (0 to 1.8% slower), the driver with keys 0.5% slower (−7.8 to +1.6%), off the road none of the times
where the electric car was 3, hurt 1.39 where it was 1.18. A pack kept warm, which starts a stage at 15 °C where the
electric car's starts at −10 °C and gives 0.67 of its current, made the autopilot no quicker, as the grip and not the
power sets its pace there, and the driver with keys left the road more often with it: in the rover twice where it
left it none, and with the electric car's size and wheels 8 times where it left it 4. The Mars rover has the electric
car's pack. Without the 10 cm more travel it left the road once. Since the tyres' wear (BA), whose last bits moved the
runs, the driver with keys left RIDGE ROAD 27 times in it, after a hit that flattened both front tyres (`driving.md`,
The tyres' wear), and its other stages as before.

The counts of the driver with keys behind these choices (the warm packs, the power, the height) are one run of each
stage, and one run can turn on a single hit: one such cascade is 27 resets. The choices rest on the sums over eight or
nine stages, and where those differ by a few they say little.

The Titan rover (`TITAN_ROVER`): made against Titan's air, 4.5 times as dense as Earth's, and its cold (94 K), which
starts the electric car's pack at −10 °C. Chosen: 0.57 of the electric car's drag area (0.4 m², a low closed body), a
pack kept at 15 °C or more while it stands in a case that lets out a third of the heat (`warmPack`: it starts a stage
giving all its current), wheels 1 m across for the sand of the dunes, which sinks them less (`soil.ts`), the rovers'
size, the electric car's mass (1350 kg) and power per tonne made for Titan, the aero kit, ice blue. On Titan: the
autopilot 2.6% quicker (0.3 to 3.3%; up to 16 m/s where the electric car reached 13 to 16), the driver with keys 1.0%
quicker (−4.7 to +4.0%), off the road 6 times as the electric car, hurt 0.90 where it was 0.14. Lighter or with more
power the driver with keys left the road more often: at 1000 kg with twice the power per tonne 29 times (the
autopilot 6.2% quicker), at 1000 kg with 1.4 times 20, at 1350 kg with 1.4 times 14. Each part alone was tried at
1000 kg with 1.4 times: with the electric car's wheels 40 times, with its drag 33, with its pack 47.

The high-gravity car (`HIGH_G`): the user's "special rally car for high gravity", for LHS 1140 b at 1.87 g, made
against the electric car's brakes and battery there. Chosen: discs 1.75 times as heavy with 1.4 times the area in
front and 1.8 and 1.7 behind, a battery of 60 kWh (150 kg more, so 1500 kg), its track 8 cm wider, the electric car's
power per tonne made for that gravity, the aero kit, deep green. On LHS 1140 b: as quick for both drivers (the autopilot
0 to 1.3% slower, the driver with keys 0.1% quicker), off the road once where the electric car was 3 times, not hurt;
its hottest disc 544 °C on COL DESCENT where the electric car's reaches 734 °C, and 427 °C against 627 on RIDGE ROAD,
under their fade on every course; 13.7 kWh of its 60 on COL DESCENT, where the electric car takes 12.4 of 40. With its
centre of mass 5 cm lower, and no more travel, it struck the ground on landing. At 1.87 g a landing at 1 km into NORTH
CUT scrapes the floor of either car (the electric car's damage 0.0037).

`test/worldcars.test.ts` holds where each is offered, the rovers' numbers, the Titan rover's pack, drag and kit, each
car's rest at its ride height on each surface of its world, a sprint driven on each one's world with no reset, and the
high-gravity car's brakes under their fade on COL DESCENT where the electric car's pass it. With a rover offered on
every Moon, the kit fitted to the Moon rover, the high-gravity car's discs the electric car's or the Titan rover's
pack the electric car's, a test failed. Their look: The cars' look, below. Not done: the Roving Vehicle steered its rear wheels too (from memory), and its wheels were
of wire mesh (BA).

## The motors and the battery as a setting (2026-12-17)

The user asked for "a setting to set the motor size/battery (measured in kW and kWh) for all electric vehicles, with
reasonable defaults for the world", each step "one reasonable combination of motor/battery", and the car's weight on
the setup's screen. Until then `setUpFor` gave an electric car on another world its motors' power by the gravity to
the power 1.5 and left its 40 kWh pack and its mass as on Earth: on Titan 11.2 kW in a car of 1350 kg, of which some
250 kg was a pack of which a stage took 3 kWh.

- **The rule** (`driveFor`, `withDrive` in `vehicle.ts`): a step `share` of `DRIVE_STEPS` (0.25, 0.5, 1, 2, 4) gives
  the motors that share of the power `setUpFor` gives them for the gravity, and the pack its share's square root times
  what it is built with, times the gravity's ratio. The pack goes with the gravity as a stage's energy does (set up,
  every force on the car goes with it, over the same road); with the power not in proportion, as the car is not flat
  out all the way: with a pack in proportion to the power (the first try), a quarter of the power took 0.45 to 0.52 of
  the energy and four times 1.4 to 2.7, so the smallest pack was too small for the fan car's two stages between
  services on Earth, Titan and LHS 1140 b, and the largest 4 to 24 times what they took. With the square root, the
  most that two stages between services take (the rallies' loops, each stage as `tools/drive.ts` drove it on that
  world) is about the same share of what the pack gives at every step, and never more than 58% for the electric car
  and 76% for the fan car (both on Titan). Each step's name is what it is there: "11.2 kW · 5.5 kWh" on Titan as built.
- **The mass**: the motors and their inverters at 2.3 kW/kg (`MOTOR_KG`: a motor of 3 kW/kg and an inverter of 10,
  chosen from the US DOE's targets for 2025 as an OSTI review gives them, through a search's summary) and the pack at
  160 Wh/kg (`PACK_KG`: a car's pack with its case, from BatteryDesign's and the IEA's figures, through a search's
  summary), in place of what the car had, so that the electric car of 1350 kg keeps it on Earth as built. Its springs,
  anti-roll bars, brakes, differentials and tyres are made for the weight (`forLoad`, as `setUpFor` makes them for a
  gravity) and the dampers by the mass too, so the car rests as high and settles as it did; its moments of inertia
  with the mass (chosen: the pack lies low in the middle, so less goes from them, and the centre of mass rises a little
  in a lighter car, both left out). A fan car's fans press with the share of the weight they did, as `setUpFor` makes
  them, but never with more than their most in the air they were built for (`Fan.most`): as built they are at it, so a
  heavier fan car's press as they did, a smaller share of it. The motors' heat as parts by their power, the pack's
  cells and heater by what it holds and its case by that to the 2/3 (`packOf`). The pace knows the power and the mass.
- **As built on each world** (the electric and the fan car; with the aero kit's 18 kg more, and the fan car's fans,
  skirts and stronger brakes and springs 65.9 kg more again, since 2026-12-17: `driving.md`, The fan car's mass):

  | world | motors | pack | car | against before |
  | --- | --- | --- | --- | --- |
  | Earth | 220 kW | 40 kWh | 1350 kg | the same car, to the last bit |
  | the Moon | 14.8 kW | 6.6 kWh | 1052 kg | 0.4% quicker |
  | Mars | 51 kW | 15.1 kWh | 1121 kg | 0.9% quicker, the fan car 1.6% |
  | Titan | 11.2 kW | 5.5 kWh | 1044 kg | 2.9% quicker, the fan car 3.1% |
  | LHS 1140 b | 562 kW | 75 kWh | 1715 kg | 1.5% slower, the fan car 5.8% |

  (`tools/drive.ts` on every course, the autopilot at 0.9 of the pace, the median.) The driver with keys was put back
  on the road as often but on Titan, 3 times in nine stages where it had been none. The fan car on LHS 1140 b presses
  with the 20 kN its fans can there, as before, now 0.61 of its weight where it was 0.81 (0.63 until its fans
  and its stronger brakes and springs had a mass, 2026-12-17). A stage takes 0.68 kWh at
  most on the Moon, 2.3 on Mars, 1.4 on Titan (the fan car 1.9) and 13.7 on LHS 1140 b (18.4).
- **The steps**, against as built, the autopilot: a quarter of the power 9.5% (the Moon) to 23% (Titan) slower, the
  fan car on Titan 39%; half of it 2.4 to 8.3%, the fan car on Titan 13%. Twice the power: 0.2 (the Moon) to 3.1%
  (Titan) quicker, the fan car on Titan 9.8% and on Earth 3.4%; four times 0 to 3.6%, the fan car on Titan 16% and
  on LHS 1140 b 1.5% slower, its 2.2 MW in a car of 2.9 t. The power pays where the air holds the car back, as
  Titan's does on the straights; elsewhere the tyres can use little more of it. The driver with keys, which drives
  by the same reference speeds, left the road far more with more power: on Earth 2, 31 and 43 times in eight stages
  at 1, 2 and 4 times the electric car's power, on Titan 3, 13 and 22.
- **The cars made for one world** keep the masses chosen for them, and their packs are sized by the rule for their
  power (`madeFor`): the Moon rover 3.8 kWh (5.2 since it has more power, later on 2026-12-17), the Mars rover 12.4, the Titan rover 5.5; the high-gravity car keeps the
  60 kWh chosen for it (the rule would give 79). They drive as before to 0.05%. The Titan rover was 2.6% quicker than
  the electric car on Titan; now they are within 0.2% of each other. The setting moves them from there as it moves the
  electric car: at home a step is the share of their own power and pack.
- **A charge that goes from one pack to another**, as through a portal, a change in the lab or a rally's stage on
  another world, goes as full as it was (`carryCar` in `physics.ts`, `chargeIn` in `rally.ts`; `Carried.full`).
- **In the choice**: `Choice.drive`, `?drive=2` (0.25 to 4; between the steps, ← → go to the next), part of a best
  time's key for an electric car (`+drive200`), of the preset (Stock and the recommendation are 1), of the lab's panel.
  The setup's screen has its row, Motors, under Power, and the car's mass under its title (`menu.md`).
  `tools/drive.ts --drive 2`.
- **Tests**: `test/powertrain.test.ts` holds each step's power, pack and mass on each world to the rule written out
  again, what is sized for the weight and the fans' force, the rest height at every step (the fan car where its fans
  can press what they are set up for), the heat of the motors and the pack, the charge into a pack of another size,
  and the setting's address, key and row with the mass under the title. With the pack at 170 Wh/kg, or the rally's
  charge carried as it was, a test failed. The school's lessons on the other worlds were measured again (`game.md`).
- **Not done**: the centre of mass moved by the pack; a pack that gives less power than the motors draw (a pack's
  C rate: at four times the power on Earth, 880 kW from 80 kWh, 11 times what it holds an hour, chosen as possible:
  cells built for power give that and more, from memory). The fans' own mass, 27.8 kg, and the stronger brakes' and
  springs', 38 kg, are in since 2026-12-17 (`driving.md`, The fan car's mass).

## The cars' look

Since 2026-12-15, as the user asked ("make the different types of vehicles also look more different. Maybe make the
rally rover look more like a rover ..., showing the fan in the fan car"). Before, all nine were one body in nine
colours. `src/render/car-body.ts` has each car's own (`LOOKS`: its outline, arches, lamps, tyres and colours; `DRESS`:
what is laid on it). It is look alone: the hull, the masses and the drag are as they were, the reference is unchanged
and `BEST_VERSION` stays.

- Four-wheel drive: a hatch with boxed-out arches, four yellow lamps, a roof scoop and vents. Rear-wheel drive: a
  saloon of the 1970s, with a black bonnet, round lamps, bright bumpers and gold wheels. Front-wheel drive: a small
  hatch, short at both ends, with a white roof and upright lamps. Electric: no grille, a strip of light at each end,
  covered wheels. All chosen, after no one car.
- The fan car: a wedge in front, skirts to the ground, and on a slab of a tail two fans 0.55 m across that turn. The
  Chaparral 2J had two fans at its rear and skirts (a search's summary, 2026-12-15, which gave 17 in, 0.43 m, from a
  forum alone); the size here is what the tail has room for. They turn by the picture's clock at 9 rad/s, slowed to
  what a picture can show, and do not stop when the battery is empty. Its card shows it from behind.
- The Moon rover: open, two seats in a cage on a frame, the crew in suits, with no glass and no wiper. The Apollo
  rover was so, with woven wheels, fenders against the dust and a dish on a mast in front (the same summary); the
  rovers that NASA chose for Artemis in 2024 are for a crew in suits too (from memory). The cage is a rally car's, and
  the dish is behind, clear of the driver's look: chosen. In the cockpit camera the driver sits in the open, and the
  sun lights the wheel.
- The Mars rover: a closed cabin that holds its air, high on a frame, as the pressurised rovers that are planned. Its
  radiators are on its sides, where a drawing of Toyota's Lunar Cruiser has one (a summary); the camera's head on a mast
  is Perseverance's idea; the solar deck, the stores and the spare wheel are chosen. The simulation knows none of them.
- The Titan rover: a closed body drawn out to a drop, fairings over its wheels and two fins, for an air 4.5 times as
  dense as Earth's. The high-gravity car: a bar at the nose, a cage outside, wide arches and tyres, a nose open for its
  brakes' air.
- What moves: a rover's arms, springs and fenders follow each wheel (`wheelGear` in `car-view.ts`), and the front
  fenders steer with it. The ghost has them at rest, and its fans stand still.
- On the Moon and Mars every electric car has a panel that faces the sky over its roof (since 2026-12-20): silver tiles
  in a frame on four posts, as large as the panel is, over the open rover's cage too (`driving.md`, Its mass, its size
  on the roof and its picture). Unlike the rest here the simulation knows it: its mass, and the heat it gives off.

Looked at in headless Chrome on 2026-12-15: every car from the front and the rear quarter, from the cockpit and the
bonnet, and at night from behind; in rain two on Earth; the ghost of three, put beside the car by a change made for the
picture and taken out again; six driven by the autopilot. `test/car-body.test.ts` holds that no two outlines are alike
with no paint, that each stays near the hull, that the lamps, the wheels and the fans are in sight, and that only a car
with an engine has a pipe. With the saloon's tyres as narrow as at first, or the Mars rover's lamps behind its stores, a
test failed.

Limits: the eight closed cars share one cabin, its windows and its dashboard (`glass.ts`: `GREENHOUSE`). The Titan
rover's front fairings hide some of the road's sides from its cockpit. The Moon rover has no roof, so on the portal
track, which it ran until 2026-12-21, rain would have fallen past its driver, but streaks are left out where a cabin
would be; not looked at. The sound in its
cockpit is a closed car's. Not seen on a real graphics card, nor the springs at work over a jump.

## A stage, a world and a car of the driver's own

Own, as the user asked on 2026-12-08 ("add option to run on custom world/track with custom parameters, and custom
vehicle settings"): the driver makes a stage, a world and a car, each additive (the reference is unchanged, and with
nothing changed every choice, address and best time's key is as it was). Each has its rows in `choice.ts`
(`trackRows`, `planetRows`, `buildRows`, with a line for each row, `trackWhy` and so on); the menu's screens are in
`menu.md`. A stage of the driver's own (`src/game/own.ts`: `Track`, `ownStage`, made as the stage of the day is): its
surface (`?track=gravel`, `tarmac` or `snow`; the key that chooses it), its length (`?km`, 1.5 to 12; the menu offers
2 to 12), its layout (`?layout`, 1 to 9999, a seed: each is another road; the menu offers 8), and six steps whose
middle is north-cut's numbers: `corners` (−2 to 2: the grades' weights and the longest straight; frost-line's,
north-cut's and ridge-road's in the middle, the ends chosen), `width` (−1 to 1: 2.6, 3.1 and 3.8 m to each side, about which it varies along the stage: stages.md),
`hills` (−1 to 1: flat land as the dune corridor's was until 2026-12-17, north-cut's, ridge-road's with its climb), `crests` (−1 to 1: none, 3
or 6 in 6 km), `extras` (0 to 2: more in the road, mill-race's at 2 and about half at 1, in proportion to the length,
drops only on a hilly stage; the road takes as many as it has room for) and `trees` (0 to 2: north-cut's forest, half
of it, open land with more rocks). It has no surface map and no change of surface. Its id holds every number
(`own-snow-7.3-42-2.-1.1.-1.2.1`), so each has a best time of its own; it runs in place of a course, a day's stage and
a landform's course, on any world's land and either way, and not in a rally; its numbers are kept in the choice while
a course is chosen, and written to the address only while it is. A world of the driver's own (`ownWorld(base, gravity,
airDensity, temperature)` in `environment.ts`, which `tools/drive.ts --gravity --air` now uses too; the tool alone
still gives a world with no air an air with no oxygen, as `--world moon --air 1.2` did before): the world chosen with
another gravity (`?gravity`, m/s², 1 to 25, `OWN_GRAVITY`; 0 or none is the world's) and its air thinner or thicker
(`?air`, a multiple of the world's, 0 to 4, `OWN_AIR_MOST`): the world's own gas with its oxygen in proportion, so a
combustion car runs in air twice as thick and not in a tenth of it, and a world with no air has none to change (the
Moon's air row is struck). Its id is the world's with the numbers (`earth-g5-a2.4`), which is in the best time's key
and the rivals' seed; what goes by the world finds it by the id's first part (the gas of the sound and the dust, the
dust's grains, the rivals' strengths by world). Its name, land and star are the world's, and its temperature unless
the driver gives it one (Cold and the hours, in `driving.md`); the panel says `Earth · changed`. The car is set up for
its gravity as for any world's. The light follows the air (`placeOf(world)` in `light.ts`, which `view.show` now takes
the world for): the optical depth goes with the air over a square metre, the density over the gravity, and the height
of the air against the gravity, so the extinction at the ground goes with the density; with no air the sky is black
and has no clouds. With no air nothing grows: an Earth with none has `BARE_EARTH_LAND` (`land.ts`; `ownWorld` gives
it, as the user asked on 2026-12-08, "remove vegetation from airless earth"), Earth's ground with `plants` false, so
by the rules of bare land there are no trees, brush, ferns or grass, boulders and stones lie on it (how many stones:
chosen), nothing off the road is grass, and no dip holds mud; its look is `LAND_THEMES.bare` (three texture layers
with no green: `L.BARE`, `L.BARE_ROAD`, `L.BARE_SHOULDER`). Snow still lies on it where a course is on snow (chosen,
so that a course keeps its surface; in a vacuum at 288 K it would not last), and with any air, however thin, the
forest stands. Not changed with the air: the body's radius, the temperature; and weather is not offered on a changed
Earth (`notOffered`; its hours are, see "Cold and the hours"). Under a dome the air is Earth's, under the driver's
gravity. A car of the driver's own build (since 2026-12-14 named by an address only, for testing: the menu offers
the four cars as built, as the user asked; `menu.md`, A simpler menu) (`withBuild(vehicle, build)` in `vehicle.ts`, `Build`: each a multiple of the
car as it is; applied before `setUpFor`): `?mass` (0.6 to 1.6: the body's mass and inertia, and in proportion the
springs, the anti-roll bars, the dampers, the brakes, the differentials' couplings and the load the tyres are rated
for, so the car rests at the same height and the pedal does as much; the engine, the bump stops and the heat parts
stay), `?power` (0.5 to 2: the engine's torque or the motors' torque and power, the pace's power, and the pace's top
speed by the cube root but no more than 0.97 of what the last gear or the motors reach, `limitSpeed`) and `?grip` (0.7
to 1.3: every tyre's peak grip and the pace's); `BUILD_RANGE`, all chosen. The pace knows the build, so the autopilot
and the rivals drive it (`Run.rivalCar` has the build and not the setup), and a best time with it is its own
(`+mass120+power150+grip85` after the car, the wing and the setup). Measured on 2026-12-08. The world, with `node
tools/drive.ts --drivers auto` on every course in every car that runs: at 1 m/s² on Earth and at 25 m/s², also in air
four times as thick, every race finishes with no reset and no damage (at 1 m/s² the rear-wheel-drive and the
front-wheel-drive car take 1.27 of the pace on basalt-yard; on Mars at 1 m/s² the electric car has one reset on
col-descent); Titan with its air four times as thick, and under 25 m/s² too, the same; on an Earth with no air, bare,
the electric car drives all eight courses with no reset (its brakes reach 976 °C on col-descent, past the fade; before
the land was bare, with its trees and mud, it left mill-race three times: the autopilot's line where no air slows the
car, see the plan's step 7; why it does not on bare land was not looked into); on a Moon of 25 m/s² the electric car's
brakes reach 946 and 1054 °C on frost-line and mill-race, past the fade, and it finishes. The stage: all 3645
combinations of the six steps build at 1.5, 5 and 12 km, to their length, in 0.08 to 0.34 s each with the land; the
autopilot at 0.9 drove 255 races on them (each step's ends alone and all together, three layouts, three surfaces, 1.5
and 12 km; the four-wheel-drive and the rear-wheel-drive car on Earth, the electric car on the Moon) and finished
every one, 252 with no reset in 1.10 to 1.18 of the pace, three with one reset. The build: the autopilot at 0.9 in 136
races (each car at each end of each number on north-cut, frost-line, ridge-road and mill-race, and the ends together)
finished every one, 129 with no reset and no damage in 1.09 to 1.20 of the pace; the front-wheel-drive car with twice
its power was wrecked on mill-race (5 resets, 2.03 of the pace), and on mill-race three more cars took a reset or
damage (the rear-wheel-drive car with twice its power, the electric car at the most grip, the front-wheel-drive car at
the least mass); the driver with keys at the ends is wrecked on north-cut more often than not, as it sometimes is
there in a standard car, and is clean on ridge-road in most. `test/own.test.ts` holds the world (its numbers, its id,
what finds it, the light's optical depth and extinction to 1e-12), the stage (its numbers, its ids, the roads at the
ends of every step built to their length and the other way and on every world's land, three races by the autopilot),
the build (what each number scales, the same height at rest to 0.1 mm, the pace, a short run on the pad, the autopilot
on crater-ring at each end of each, and north-cut under 25 m/s² in air four times as thick), the choice (the address
there and back, the keys, what is refused) and the rows. `npm run smoke` opens
`?track=tarmac&km=3&corners=2&gravity=5&air=2&mass=1.2&power=1.5&car=electric`, opens each screen with the keys, makes
the stage 4 km and drives it (`--own-shot out/own.png` takes the stage's screen, and the planet's as
`own-planet.png`; the build's screen, `own-build.png`, until 2026-12-14; since then it sees the hub say the build and
the cars' screen offer the four as built). Looked at in headless Chrome: the stage's screen, an Earth with no air (a black
sky over bare ground, on gravel, tarmac and snow) and snow at 3 m/s² in air four times as thick (a pale haze). Not
done: a surface map or a change of surface on an own stage, more of the car's numbers (drag, the battery), a name for
an own stage.
