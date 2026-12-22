# The car and the ground

The parts of the simulation that were added after the first car drove: the tyre's lag and the heap, what spins in
the car, the air, damage, grip along the road, soil, the tyres' heat and the battery, the brakes' and motors' heat,
and cold.

## Tyre lag and braking on loose ground

Relaxation: a tyre's sideways slip (`wheel.lagY`) follows the ground's over a rolling distance of the wheel's radius
(measured lengths are of that order, 0.12 to 0.45 m: Pacejka), with a third-order step (x / (1 + x/2) of the way, no
`exp`); the slip along the wheel does not lag, since the wheel's implicit step needs the force to answer within the
substep. Below 10 m/s times the speed scale, the tread builds its force as fast as at that speed: at low speed the
model measures the slip against 2.5 m/s, its side force is a damper, and lagged at the real rate it rang (a car shoved
sideways below 5 m/s changed the way it slid about three times as often, by more than twice as much; with the floor,
about as before). The heap: on loose ground a tyre that slides forward or sideways pushes up a heap in front of it,
which pushes back with up to `GroundZone.heap` of the wheel's load (`wheel.heap`, 0 to 1: of the patch's motion over
the ground, the fourth power of the share that slides, reached over 1 m of that motion; it fades in below 0.5 m/s of
sliding, and is left behind in the air). So on loose gravel a locked wheel stops the car shorter than one held at its
best slip: nine cars with anti-lock brakes stopped 27% longer on 5 cm of loose crushed limestone (SAE 1999-01-1287),
which a heap of 0.36 gives the four-wheel-drive car on a verge's gravel from 25 m/s (`test/tyre.test.ts`; with the
square in place of the fourth power, a wheel held at its best slip built 14% of a heap and no heap gave 27%). A swept
road has 0.18, and snow is taken to be as gravel; tarmac and grass have none (chosen). A wheel that spins under power
pushes up none. The brake aid knows the ground: on loose ground it lets the front wheels lock while the driver steers
less than a tenth of full lock, and lets go of them once they steer; it keeps the rear wheels rolling, though in the
four-wheel-drive car the centre coupling drags them down with the locked front ones. The pace knows nothing of the
heap. `test/tyre.test.ts` holds that the side force reaches 1 − 1/e of its value after the tyre has rolled its radius
and 1 − 1/e² after twice that, to 2%, at 8 to 30 m/s on Earth and the Moon (a rig that holds the body to its path);
the 27%, to 3%, and the same on the Moon at the speed by the square root of its gravity; that with no heap locked
wheels stop longer; the brake aid's front lock, and that a spinning wheel builds no heap. The spin on locked wheels in
`test/accuracy.test.ts` now takes 0.17% longer than its closed form (the lagged sideways slip turns the force a little
behind the slide), and its tolerance is 0.25%.

## Reaction torque in flight

What the engine, the motors and the brakes spin up or slow down takes its angular momentum from the body, which turns
the other way (the section "the spinning parts" in `carSub`): each wheel about its axle (`wheelI`; a steered wheel's
axle turned with it), and the crankshaft or the rotors about `vehicle.spinAxis` (along the car, turning clockwise from
the front, for `RALLY_CAR` and `CLASSIC`; across it, turning as the wheels do, for `FRONT_DRIVE` and the electric
motors). While the clutch holds, the crankshaft's change is the wheels' times the ratio; where it takes hold, the
model sets the revs at once, and that jump is left out. A part that spins also pushes on the body as a gyroscope does,
−(ω × L). So in the air throttle lifts the nose and the brake drops it, by exactly what the wheels and rotors gain or
lose over the pitch inertia (`test/accuracy.test.ts`, with the electric car in no air: the angular momentum of the
body and what spins in it is kept to 0.2% at the game's step, an error of the first order, as the body's own spin
already had). On the ground, the wheels lean the car outward in a corner by 4 I a / R more (2.8% of what the springs
carry), and a car whose engine lies along it yaws a little as it pitches: a car whose wheels spin or lock no longer
goes straight by itself, so the tests that pull away or brake with no one steering either steer to hold the line
(`straight` in `test/pad.ts`) or have an engine across the car. The autopilot lifts when it asks for more than full
lock (all of the throttle off at twice full lock): on the Moon the electric car at full throttle with traction control
held its wheels at the slip of best pull, its tyres had no grip left to turn with, and it ran wide off a straight at
frost-line's 1750 m.

## Air with a centre of pressure, and a wing

`vehicle.aero` says where the air pushes on the body: the drag along a line `dragY` above the centre of mass (about
the middle of the frontal area: it pitches the nose up and takes load off the front), and the share of the body's
downforce that the front axle carries (`downFront`). With no `aero` and no wing the air acts at the centre of mass as
before, which `RALLY_CAR` keeps so that the reference holds; `CLASSIC`, `FRONT_DRIVE` and `ELECTRIC` have one (giving
the four-wheel-drive car one is a change that records again). `vehicle.wing` is a rear wing (`WING_KIT`: 1.5 m by 0.33
m with end plates, lift coefficient up to 1.3, profile drag 0.04 and the drag that its lift induces, cl²/(π e AR) with
e = 0.85), fitted at a setting from 0 to 1 by `withWing(vehicle, setting)`; it pushes down with the air that comes at
it from in front, along the car's up axis, at 0.85 m above and 1.55 m behind the centre of mass (since 2026-12-21 by
the angle at which that air meets it: The wing meets the air at an angle, below). The driver fits it
from the menu's "wing" row or the address (`?wing=0.5`; a best time with a wing is kept apart for each setting), and
`tools/drive.ts --wing 1` fits it to every car; the car is drawn with it (`buildCarBody`). Its mass is left out (about
10 kg). The pace knows nothing of the air, so the autopilot and the rivals do not use the grip that a wing gives.
`test/aero.test.ts` holds, in closed forms: the deceleration and the pitch that the air gives a car thrown with no
gravity (each to 0.1% and 2%); the loads on the axles at a steady speed (the weight and the downforce to 0.3%, the
front axle's share, with the tyres' push at the ground against the drag, to 1%); and that the wing's downforce over
the car's weight on Titan is 4.5 times Earth's at speeds by the square root of the gravity (to 2%), and nothing on the
Moon. With the autopilot at 1.08 of the pace, over the limit, the electric car finished north-cut and basalt-yard on
Titan with the wing at 1 and did not without it. Since 2026-12-15 the wing is part of the aero kit, below, and the
menu no longer fits it alone.

### The aero kit (2026-12-15)

AV of `docs/PLAN.md`, as the user chose on 2026-12-14: an aero kit "based on real car aero, that improves aero
throughout" takes the wing's place, and every car is built with it. `withKit(vehicle, setting)` fits the wing above at
its setting with a floor (`vehicle.floor`: a splitter under the front bumper, a flat floor and a diffuser, drawn as a
splitter, two dive planes and four strakes); a setting below 0 fits neither. The setup's row is "Aero kit": Off, Low,
Medium (as built, `KIT_BUILT`, the wing at half) and High (the wing at its steepest). The address keeps its key: with
no `?wing` the kit is as built, `?wing=off` takes it off, and `?wing=0.6` is the kit with its wing at 0.6 (an address
of before that named no wing had none, and now has the kit). A best time with the kit at another setting is kept
apart ("+kitoff", "+kit100").

The numbers (`KIT_FLOOR`, in its comment). The one figure for a whole kit that was found is the Porsche 911 GT3 RS
(992)'s: 409 kg of downforce at 200 km/h, 2.1 m² of lift area, where the 911 GT3 makes 144 kg, 0.74 m² (Porsche's
launch release, in a search's summary of 2026-12-15). Its drag: the RS reaches 184 mph on 517 bhp and the GT3 199 mph on
502 bhp (a dealer's comparison, in a search's summary), so the RS drags (517 / 502)(199 / 184)³ = 1.30 times as much;
with the GT3's drag area 0.70 m² (its power at the wheels taken as 0.85 of the engine's and its tyres' rolling as 1.2%
of its 1435 kg, chosen), the RS's kit adds 0.21 m² of drag area for 1.36 m² of lift area: it presses down with 6.5
times its drag. So the floor has 1.15 m² of lift area, which with the four-wheel-drive car's body (0.3 m²) and the wing
at its steepest (0.65 m²) makes the GT3 RS's 2.1 m², and 0.19 m² of drag area, which with the wing's 0.09 m² at its
steepest gives the kit 6.4 times its drag. No rally car's figure was found in two searches (a reader's guess in a
comment was not taken). The kit's mass was left out until 2026-12-17: see The kit's mass, below.

Where it presses. The floor's centre of pressure is put, car by car, where with the wing at half the downforce of the
body, the wing and the floor together is shared between the axles as the weight is (Σ clA z = 0 about the centre of
mass): so as built the car keeps its balance as the air presses harder, which the wing alone did not (it put all of
its downforce behind the rear axle and lifted the front, and the car ran wide: `menu-recommend.md`). For the
four-wheel-drive car the floor presses 0.44 m ahead of the centre of mass. With the wing at High the kit's centre
moves 0.24 m behind the centre of mass, and at Low 0.34 m ahead of it: more on the rear, or on the front, as on a real
car. The floor presses only while the car is on its wheels, by the share of them on the ground: a floor presses down by
the air it speeds up between itself and the ground, so in the air it does nothing, while the wing still presses. Its
drag acts at the centre of mass. A floor presses more the nearer it runs to the ground, which the ride height does
not change here (a limit).

What it gives, as built at Medium: 0.5 × 1.2 × 1.775 m² = 1.07 v² N on the four-wheel-drive car (1180 kg) in Earth's
air, 8% of its weight at 30 m/s and 15% at 40 (the body alone: 1.4% and 2.5%). At speeds that go by the square root of
the gravity, as the pace's do, the share goes as the air's density: on Titan 4.5 times Earth's, 37% and 66%; on Mars a
sixtieth of it; on the Moon nothing.

The pace knows the kit (`kitAir` in `pace.ts`): its downforce adds to the weight the tyres grip with in a corner
(v² κ = μ 0.86 (g + kD v²)), under the brakes, and under power, and its drag slows the car and takes from the push; with
no kit, or no air, the loops are the old ones, to the last bit, so the reference holds. Only the kit's air is in it,
not the body's own, with which the pace's shares of the grip were set. So the autopilot and the rivals use the grip
that the kit gives, as a driver does.

Off, the kit leaves the car as it was: `tools/drive.ts --wing off` on Earth and Titan, every car, the autopilot and the
keys driver, came out the same as before the kit to the last figure; and `npm run record -- --check` unchanged (the
reference's `RALLY_CAR` has no kit). `test/kit.test.ts` holds: the lift area at the steepest to the GT3 RS's and the
kit's lift over its drag to the RS kit's, each to 2%; Σ clA z = 0 as built for every car, behind with High and ahead
with Low; at a steady speed on the pad the floor's downforce to ½ ρ v² clA, the weight with the downforce, and the
front axle's share with the floor's moment, to 1%, on Earth and Titan; thrown in the air, no floor's downforce, the
wing's, the deceleration with all three drags and the pitch with the wing's moment; and the pace through a long corner
to √(μ 0.86 g / (κ − μ 0.86 kD)), and the Moon's pace the same with the kit. With the floor pressing in the air, or
the pace without the floor's downforce, a test failed.

### The kit's mass (2026-12-17)

Asked for by the user on 2026-12-17 ("make aerodynamic kit affect total weight"). Looked up, through a search's summary:
a carbon swan-neck wing for a Porsche 981 GT4 is under 9 lb (Verus Engineering, its maker), and a carbon kit of seven
parts for a Lamborghini Revuelto about 18 kg, its splitter about 3.2 kg (Duke Dynamics, through a blog); no rally car's
figure. Chosen from those (`KIT_PARTS` in `vehicle.ts`): the wing with its stands 5 kg, where its lift acts (0.85 m up,
1.55 m behind the centre of mass); the splitter 3 kg, 0.75 m ahead of the front axle and 0.35 m below; the flat floor
and the diffuser 10 kg, a plate 1.5 m wide, as long as the wheelbase and 0.8 m more, 0.35 m below. 18 kg in all, and
their moments of inertia (`kitInertia`): on the electric car 38, 35 and 7 kg m² in pitch, yaw and roll, 2.1%, 1.7%
and 1.4%. `withKit` adds them once: set again it changes the wing, and off takes the kit and its mass away; a car built
with no kit (the Moon and Mars rovers) has none. Where the parts move the centre of mass (1.3 mm back in the electric
car) and how far the springs settle under them (1 to 2 mm) is left out, as a spare wheel's is. The pace knows the mass,
as it knows the car's.

Measured with `tools/drive.ts` on every world, every car, the autopilot at 0.9 and the keys driver at 0.85, before and
after: the median race 0.02% to 0.16% slower, and the fan car's 0.3% to 0.4% (its fans press with the same force on a
heavier car, a smaller share of its weight); the keys driver's resets changed as they do from one run to the next: on
Earth 31 before and 10 after (15 of them before the electric car's on NORTH CUT), the Moon 7 and 8, Mars 9 and 5,
Titan 4 and 4, LHS 1140 b 2 and 5. The reference is unchanged (its `RALLY_CAR` has no kit). The driving school's
figures moved with it (`par` in `school.ts`: the quarter mile 13.34 to 13.39 s, the boxes 0.02 to 0.17 s, the jumps
0.01 to 0.03 s, the gearing 21.92 to 22.22 s), and three of the worlds' boxes' bars, set so that the rule passes them
with 5% to spare, by 0.1 s: the Moon's 31.8 s, Mars's 23.2 s, Titan's 39.1 s. In THE WING, at High held to 40 km/h,
the car now passes with 2.3% to spare where it had 2.9%. With the electric car on Titan's ridge-road the keys driver at
High is now 4.9 s quicker than as built, where it was 5 s slower, and still goes 5 m off the road
(`test/recommend.test.ts`). `test/kit.test.ts` holds the mass and each moment to the parts summed again over a grid, the
kit added once and taken away whole; with the splitter 0.1 m further forward, it failed.

The driving school's jumps were measured without the kit: held to 97 km/h the car passed with 0.022 of damage; with
the kit as built it lands with 0.057 (and at 93 km/h with 0.53, at 90 with 0.013): in the air the floor no longer
balances the wing, whose downforce behind the rear axle lifts the nose. `test/school.test.ts` holds it to 90 km/h now.
(Since 2026-12-21 the wing lifts the nose only until the air comes up at it at its setting's angle: below.)

### The wing meets the air at an angle (2026-12-21)

The user asked whether the damage from the driving school's jumps is realistic ("it seems a bit harsh, but maybe its
realistic"), and on the answer asked for this and for the third jump to be made a bit more lenient (`game.md`, The
jumps made more lenient). The answer: the blow was right for the jump. At 90 km/h the third jump threw the car 1.6 s
and some 38 m, to come down on the flat falling at 9 m/s at its centre of mass, as from a drop of 4 m. With 0.2 m of
travel to the bump stops a stop from 9 m/s averages some 13 g, and the car peaked at 16 to 20 g. Real jumps land on a
downslope, and the FIA studies the spinal injuries that heavy landings give in cross-country rallies (its news of a
crash simulation, through a search's summary; no measured figure of a landing's g was found). What was not right was
the wing: it pressed by the car's speed along its own axis whatever the air's angle, so in the air it pressed the tail
down all the way and the car lifted its nose the faster it went, and came down on its tail.

The law (`wingSlope` and `Wing` in `vehicle.ts`, the step in `physics.ts`). The air at the wing is the car's speed at
the wing's own place (the body's turn adds to it there), taken in the car's plane of pitch: f along the car, u up it.
It comes up at the wing at α = atan2(−u, f), and the wing's lift coefficient is c = cl − a α, held to ±clMax, with
a = 2π / (1 + 2 / (e A)): a thin aerofoil's 2π (thin-aerofoil theory) less what the ends of a wing of aspect ratio A
take (the lifting line), with the span efficiency e that its induced drag already has, from memory. For the kit's wing
(A 4.5, e 0.85), 4.13 a radian, 0.072 a degree. It presses with ½ ρ (f² + u²) area c, along the car's up axis as
before, and its induced drag goes by c². So:
- Along the car, as on the road, it is as it was: α is the body's pitch against its path, a degree or less.
- At its setting as built (cl 0.65) it presses nothing with the air 9.0° below its path, and past that it lifts the
  tail: it turns the car towards its path as a tail plane does, and damps the car's turns in pitch. A car falling level
  meets the air from below, so in the air the wing turns the nose down as the path falls.
- Held to clMax (1.3) either way: chosen as the stall, past which a real wing loses lift; the wing used upside down
  against its camber stalls sooner, so the lift that it gives the tail is the most it could be. With f ≤ 0 (the car
  going backwards) it presses nothing, as before.
- A wing bent with the tail (Damage by face) gives what is left of it, (1 − loss) c, at every angle, so that one torn
  away gives nothing; before, the loss took its share of the setting's cl alone.

What it did, the four-wheel-drive car as built held to a speed over the school's jumps, steered as the autopilot
steers (`school.test.ts`), the third jump's landing:

| held to | the wing as it was | at an angle, the third jump as it was (12 m) | at an angle, the third jump 16 m |
| --- | --- | --- | --- |
| 90 km/h | 8° nose up | 1° nose up | |
| 100 km/h | 18° nose up | 5° nose up | |
| 110 km/h | 27° nose up | 6° nose up | 4° nose up |
| 130 km/h | 61° nose up | 2° nose up | 9° nose up |
| flat out | 69° nose up | 7° nose down | 9° nose up |

and the body's damage over the run (the lesson's bar 0.03): with the wing as it was 0.017 at 90 km/h, 0.071 at 100,
0.095 at 110, 0.19 at 130 and 0.33 flat out, the dampers and the gearbox wrecked; at an angle 0.001, 0.034, 0.063,
0.078 and 0.22. With the kit off, which has no wing, the landings were 0 to 9° nose up up to 110 km/h, as at an angle
(steered straight ahead, as the first runs of the wing as it was were, 6°, 17°, 28° and 61° nose up from 90 to 130 km/h).
A level landing hurts the body less, but the whole car stops at once: the peak was 20 g at 90 km/h where it was 16.

Measured with `tools/drive.ts` on the five worlds, every car and course, the autopilot at 0.9 and the keys driver at
0.85, before and after: the autopilot's 172 races within 0.1% (the median the same), with no reset either way. The
keys driver's scatter as it does from any change: the median the same on each world, its resets on Earth 13 and 23 (of
them 11 in the electric car's NORTH CUT and MILL RACE), Titan 10 and 7, LHS 1140 b 4 and 4, Mars 10 and 16, the Moon's
domes 9 and 9. On those two courses in the electric and the four-wheel-drive car at 0.8, 0.82, 0.85, 0.87 and 0.9 of
the pace: the same at 0.8 and 0.82, and past them the edge, both ways, 87 resets before and 108 after on Earth, in
8317 s and 8205 s, and on Mars, whose air gives the wing a sixtieth of Earth's force, 26 and 25. The driving school's
figures moved (`par` in `school.ts`: the jumps 30.48 to 30.37 s, with the third jump 16 m; the electric car's jumps on
Earth 33.55 to 33.42 s and on Mars 37.63 to 37.70 s; the box on Titan 34.88 to 34.82 s and on LHS 1140 b 10.83 to
10.82 s; the gearing 22.22 to 22.21 s), and with the electric car on Titan's ridge-road the keys driver at High is now
14 s slower than as built (966.6 s, 4.9 m off the road), where it was 4.9 s quicker (`test/recommend.test.ts`). The
reference is the same to the last bit (its car has no wing); `BEST_VERSION` v48.

`test/aero.test.ts` holds, thrown at 40 m/s with no gravity and falling at 40 tan θ: the wing's force to the law
written out again at −8° to 30° and at its angle of no lift (to 0.1%), the pitch rate after a step with its drag's
moment (2%), the tail lifted and held to clMax at 30°, a wing half bent and one torn away at 0° and 15°, and the air
of the body's turn at the wing (to 0.1%); with the angle's sign turned, the air taken at the centre of mass, or the
loss taking its share of the setting alone, it failed. `test/kit.test.ts` takes the angle at which a
car on the pad meets the air into the wing's downforce (with its nose wrecked the car rides 0.16° nose up, and the
wing pressed 1.8% less than the level car's closed form).

Not done: the body's own lift, the floor's and the fans' know no angle; the wing's force is across the car, not across
the air (at α its lift leans the air's way by α, which is left out); the wing does not stall past clMax (it holds
there); the body falling flat drags by its frontal area (0.72 m²), where its underside is some 7 m² (at 9 m/s that
would take some 3% off the landing's speed); the pace does not know the wing's angle. What breaks on landing stays as
chosen (Damage by part): the body by its underside's speed, not by the load the suspension takes.

### The fan car (2026-12-15)

AZ of `docs/PLAN.md`, as the user chose on 2026-12-14: a car of its own whose fans draw the air from under its floor
and press it to the ground. `FAN_CAR` is the electric car with two fans at its tail and skirts along its sills
(`vehicle.fan`, drawn with them in red), so it runs on every world and its fans draw on its battery; it has the aero
kit as every car does. Looked up (the pages on Wikipedia, read on 2026-12-15): the McMurtry Spéirling's two fans press
it down with 2,000 kg from a standstill, on a car of 900 kg with 100 kWh and 745 kW; the Chaparral 2J's fans, driven by
a two-stroke engine of their own, pressed it with 1.25 to 1.5 times its weight, skirts sealed it against the ground,
and its downforce did not fall at low speed; the Brabham BT46B's one fan was driven from the engine through clutches.
No page gives a fan's power.

The model (`Fan`, `fanPress`, `fanPower`). The fans press with `force` at the centre of mass, whatever the speed, by
the share of the wheels on the ground (skirts seal only there): the Spéirling's 2,000 kg, which on the fan car's
1416 kg is 1.41 times its weight on Earth, within the 2J's. In other air: at full speed a fan makes a pressure that goes
with the air's density, and draws a power that does too (a fan's law, from memory), so in thinner air they press with
`most` ρ / 1.2; in thicker air they reach their power first, and since the air they move leaks in under the skirts at
√(2 Δp / ρ), the power Q Δp goes as Δp^1.5 / √ρ and the pressure at full power as ρ^⅓. Their power is chosen from
that leak: 3 m² of floor (6.5 kPa under it), a gap of 5 mm along 7 m of skirt, a discharge coefficient of 0.6 and fans
of 60% efficiency give 24 kW, taken as 25 kW; on Earth they draw 25 kW whatever the car does, about 2 kWh in a stage of
five minutes, from the electric car's 40 kWh. They never press with more than `force`, which `setUpFor` sets to the
same share of the car's weight under the other gravity: so set up, the fan car presses down with the share of its
weight that it does on Earth, on Titan (where the air would allow far more), under every dome and on LHS 1140 b; on
Mars its fans at full speed press with a sixtieth of Earth's force, 327 N against its 5 kN of weight; on the Moon they
do nothing and draw nothing. Built for Earth's gravity on another world (the setup's "Built for"), they press with
Earth's force there, as the air allows. With its fans pressing, the car carries 2.5 times the electric car's weight,
so it is the electric car made by `setUpFor` for a gravity 2.53 times Earth's, but for its motors and its speeds
(chosen): its springs and anti-roll bars 2.53 times as stiff, its dampers √2.53 and by the square root of its mass
over the electric car's, its brakes and its differentials' most 2.53 times as strong and their locking √2.53, its
tyres rated for that load and their heat's window as wide; its springs are as long as rests it at its ride height
with the fans at their force (`makeCar`), so in thin air, and on the Moon, it stands higher. Until 2026-12-17 the fans,
their motors and the skirts were left out, and it weighed what the electric car does (see The fan car's mass, below).
The pace knows the fans: the gravity
in its corners, its brakes and its traction is g + F / m. So do the numbers that a car takes from its world's gravity
(`makeCar`): the speeds at which the aids, the steering's rate and the drivers do what they do on Earth (`speedScale`),
the lock (`lockAcc`), and the share of the brake that the anti-lock keeps (`brakeRelease`, by the load over the load
the brakes are made for) go by g + F / m. With the lock sized for g alone, the driver with keys left the road 25 times
on COL DESCENT and 34 on RIDGE ROAD; with the speed scale for g alone, 18 times on SWITCHBACKS: the car went into a
slide on all four wheels at 33 m/s in a corner that it could take at 36, its steering past the lock that the speed
allowed.

Measured with `tools/drive.ts`, the autopilot at 0.9 and the driver with keys at 0.85, the fan car's time over the
electric car's (median of the stages, both with the aero kit as built): on Earth 0.73 and 0.68, and the driver with
keys left the road no time where the electric car's did 32; on Titan 0.78 and 0.74; on LHS 1140 b 0.80 and 0.78; on
the Moon and on Mars the same but under their domes (0.73 and 0.74), on the Moon's airless courses 0.2% slower (built
for the fans' load, which is not there; not looked into further). It uses 8.4 kWh on NORTH CUT where the electric car uses 4.4: 1.5 kWh for its fans in 214 s and
the rest for going faster.

`test/fan.test.ts` holds: the Spéirling's force; the fan's law in thinner air (the force and the power as the density)
and the leak's in thicker air (the force as the cube root, the power its own), and the force set up for Titan's and
Mars's gravity and under Mars's dome; standing on the pad on Earth, Titan, Mars and the Moon, the wheels carrying the
weight and the fans' force, each axle its share, the car at its ride height where the fans press as set and higher
where they press less, and the energy drawn beside the electric car's, to 1%; nothing pressed in the air; the pace
through a long corner to √(μ 0.86 (g + F / m) / κ) on Earth and under the Moon's dome, and the electric car's pace on
the Moon; and the speed scale, the lock and the brakes' release by g + F / m on Earth, Titan, Mars and the Moon. With
the fans pressing in the air, a pace that knows them not, or the speed scale by g alone, a test failed. Until
2026-12-18 the skirts did not leak more over rough ground, and the fans pressed by the share of the wheels on the
ground (see The skirts, below). Since 2026-12-15 the fans are heard, have a button and a force in the setup (below).

### The fan car's mass (2026-12-17)

As the user asked ("electric and fan car has the exact same weight, shouldnt they be slightly different?", and then
"Include fan car stronger brakes and springs in weight count"): the fan car carries 65.9 kg that the electric car does
not, 1416 kg in all, 1434 kg with the aero kit, and as much more on every world with the motors and the battery sized
for it (`withDrive` starts from its mass).

- **The fans and the skirts**, 27.8 kg (`FAN_PARTS`, `FAN_MASS`, `FAN_INERTIA` in `vehicle.ts`). Two searches, of the
  Spéirling's and the Chaparral 2J's fans, gave no figure for a fan car's fans. The fans' two motors with their
  inverters are by `MOTOR_KG`'s rule, 25 kW at 2.3 kW/kg, 10.8 kg; the rest is chosen: the two rotors 0.55 m across
  with their hubs 2 kg each, the ducts and the frame that holds them on the tail 6 kg, the skirts and their runners
  1 kg a metre along the 7 m that the leak counts. The motors, the rotors and the ducts sit at the fans' middles as
  `car-body.ts` draws them, 1.95 m behind the centre of mass and 0.15 m above it, so they add 4.7% to the moment in
  pitch and 4.6% in yaw; the skirts are two rods along the sills.
- **The stronger brakes and springs**, 38.0 kg (`LOAD_PARTS`, `LOAD_MASS`, `LOAD_INERTIA`, `FAN_LOAD_MASS`). Looked
  up, through a search's summary: AP Racing's four-piston calipers for rally cars weigh 2.0 to 2.7 kg without pads;
  an Eibach coilover spring 300 mm long at 80 N/mm, 2.55 kg; a road car's hollow front anti-roll bar 7 to 9 kg (an
  owner's word on a forum). Chosen from those, the electric car's: a front caliper with its pads 2.5 kg and a rear one
  as much less as the rear brake is weaker (1.43 kg), four springs of 2.5 kg, bars of 4 and 3 kg; 24.9 kg in all. The
  fan car's are made 2.53 times as strong for its load, and weigh in proportion (chosen: a caliper that clamps harder
  on the same disc, its body as much stiffer; a spring or a bar of one steel at one stress weighs as the energy it
  stores at its travel, from memory, and the fan car's keep the electric car's travel; Eibach's springs of one length,
  which lose travel as they stiffen, go as the square root of the rate: 0.97, 1.54 and 1.92 kg at 120, 300 and 451
  N/mm, 140 mm long). As they weigh on the load they are made for, the load's ratio r solves m = m_e + fans + 24.9 kg
  (r − 1) with r = (m g + F) / (m_e g). They sit at the wheels' middles, the bars as rods across, at the axles. The
  discs are the electric car's: their size is held by the wheels, and the heat they take is as before. What the
  stronger dampers, differentials and tyres would weigh more is left out.
- With both, the fan car's moments are 8.0% greater in pitch, 8.3% in yaw and 5.3% in roll than the electric car's.
  Where they move the centre of mass (2.5 cm back: the fans' parts 2.9 cm back, the brakes and springs, more in front,
  0.4 cm forward) and how far the springs settle is left out, as a spare wheel's is. What is sized for the load is
  sized for the heavier car with the fans (above), and the dampers by its mass too, as `withDrive` has them.
- **Not counted**: the setup's fan force (`withFans`) makes the brakes and springs stronger or weaker for another
  load, and another gravity (`setUpFor`) every car's, and their mass stays as built; so do the driver's setup's
  springs and brakes (`withTune`).

Measured with `tools/drive.ts`, every course of each world, the autopilot at 0.9 and the driver with keys at 0.85,
against the car before (the median): 0.58% slower on Earth and on Titan, 0.37% on LHS 1140 b, 0.21% on Mars and 0.04%
to nothing on the Moon, where on its airless courses the fans press nothing. The electric car is unchanged. The driver
with keys was put back on the road twice on Mars's MILL RACE where it had been none; at 0.83 to 0.87 of the pace it
was put back 6 times there in five runs before and 6 after, so that is its noise. `BEST_VERSION` v37.

With the stronger brakes and springs too, the same, against the fans' parts alone: 0.74% slower on Earth (the driver
with keys 0.71%), 0.85% on Titan, 0.48% on LHS 1140 b, 0.29% on Mars and 0.05% on the Moon; against the car that
weighed what the electric car does, 1.3% on Earth, 1.5% on Titan, 0.8% on LHS 1140 b, 0.5% on Mars and 0.1% on the
Moon. The hottest disc 4 to 12 °C hotter. The electric car is unchanged. The driver with keys left the road as often
(on Mars 1 time where 2, and 0 hits where 7, on MILL RACE). `BEST_VERSION` v38.

`test/fan.test.ts` holds the fans' parts and the electric car's brakes and springs summed again, the car's mass to the
load's ratio it gives, the moments over points (2000 on each skirt and each bar), and the brakes, springs, bars and
dampers against the electric car's for the load. It failed with the fans 0.1 m further back, the ducts 0.5 kg heavier,
the dampers not made for the mass, the front bar 0.5 kg heavier, the rear calipers as heavy as the front, the bars
counted as points and not rods, and the brakes and springs not weighing on the load they are made for. The reference
is unchanged.

### The fans' button, their speed and their force in the setup (2026-12-15)

Asked for by the user on 2026-12-15, after "no strong difference when driving the fan car in a dome on Titan": a button
that sets the fans off, to half and to all of their force, their sound, and their force as a setting of the setup.

**The button** (`carFans`, `raceFans`; H, or the gamepad's right stick pressed, R3: the one button no mode uses, and the
stick that only looks, where a click while cornering is less likely than on the left one). It goes from all (the car as
it starts) to off, to half, and to all again (`FAN_LEVELS`); in the countdown and the race. The HUD shows the setting
and what the fans press with, always for the fan car ("Fans · Max · 19.6 kN"), and the press says "Fans off".

**Their speed** (`fanSpin`, `fanSpinOf`, `FAN_SPOOL`). The fans now turn at a speed of their own, a share of their full
speed, which comes to the setting's as a first-order lag of 0.5 s (chosen: no figure was found). A fan's pressure goes as
ρ n², so they turn at √(press / most · air / ρ): at full speed on Earth at all their force, √½ at half, at full speed in
thin air (Mars) where they press with all the air lets them, and slower in thick air, where their power holds them. What
they press with goes as the square of their speed (`fanNow`); at the setting's speed it is exactly the setting's share of
`fanPress`. They draw `fanPower` of what they press with while they come up to speed or hold it, and nothing as they slow
(they coast). With no charge they stop at once, as before. The rotors in the picture turn as fast as they do (slowed, as
before), and stand still when they are off.

**What they press with goes into the car as it changes** (`fanTrim`). makeCar took the gravity and the fans together, g +
F / m, for the speeds the aids and the drivers go by, the lock and the anti-lock's release, and sized the springs' rest
for the weight and the fans. With the fans off the car's grip is the electric car's on stiffer springs: a lock sized for
2.5 times the grip let the keys driver turn the front tyres past their peak. So each change of what the fans press with
makes those again for g + press / m, and the ride height and each wheel's rest (where a reset puts it) for the weight
and the press; at all of the force they are makeCar's own, exactly (`test/fan.test.ts`). Carried into another car or
world (the lab), the fans keep their setting and the same share of their speed at full force, which in other air is
another speed: carried as a speed, a fan at full speed on Earth carried to Titan pressed with 88 kN, and the car lost
2 m/s.

**Their force in the setup** (`Choice.fans`, `withFans`, `FAN_FORCES`, `fansIn`; "Fan force" on the setup screen and
the lab's panel; `?fans=2`). The force the fans are held to, as a share of the stock force: 50%, 75%, Stock, 150%, 200%,
300% and 400% (chosen). The car is built for it, as the fan car is built for the Spéirling's force: its springs and
anti-roll bars as much stiffer as the load (its weight and the fans) is greater, its dampers by the square root, its
brakes, differentials and tyres' rating alike (`forLoad`, which `setUpFor` now uses too, to the same bits). Its motors
stay. A force past what the fans can press with in the run's air (`fanReach`: at full speed, or at their power) is not
offered, and a choice that asks for more is held to it (`fansIn`), so on Earth, where the stock force is all the fans can
do, only the lower steps are there; under a dome off Earth, and in Titan's open air, more of them (under Mars's dome up
to 300%, under the Moon's and Titan's and in Titan's air all). The rivals' car has it too, as it has the aero kit, and a
best time with another force has a key of its own (`+fans200`). The recommendation was Stock everywhere until
2026-12-20; since then it is the strongest step the air allows on a car set up for the gravity (`menu-recommend.md`, The
fan force, with every step measured on the five worlds).

Measured with `tools/drive.ts` (`--fans`, `--fan-level`), the fan car under Titan's domes (CRATER RING, BASALT YARD), the
autopilot at 0.9 and the keys driver at 0.85, no resets in any:

| Fan force | CRATER RING auto / keys | BASALT YARD auto / keys | Energy (keys, CRATER RING) |
|---|---|---|---|
| 50% | 286.5 / 303.9 s | 240.2 / 252.2 s | 0.38 kWh |
| Stock | 259.8 / 272.1 s | 218.4 / 227.0 s | 0.48 kWh |
| 200% | 233.9 / 238.4 s | 197.7 / 202.5 s | 0.68 kWh |
| 300% | 225.1 / 220.9 s | 188.3 / 190.3 s | 0.90 kWh |
| 400% | 224.2 / 210.9 s | 184.4 / 184.4 s | 1.13 kWh |

So 400% is 19 to 23% quicker than stock there, for 2.3 times the energy; the gain falls off as the car's top speed, 16
m/s, holds it on the straights. With the fans off and half, the drivers, whose reference speeds know the fans at all of
their force, left the road: the keys driver on Earth 19 times on NORTH CUT with them off, 25 at half and none with them
on; on Titan 15, 2 and 0. That is how
much they hold the car: a person who switches them off in a corner taken on them goes off. With its fans at all of
their stock force the car drives as before to the last bit: the same times on all nine of Titan's courses, and the
reference is unchanged. Not done: the drivers and the rivals do not use the button.

### The air the fans move (2026-12-16)

Asked for by the user on 2026-12-16, after asking whether fans at the tail would leave a low pressure behind the car.
They do not: the low pressure is under the floor, before the fans; behind them is their jet, which blows into the
wake of the blunt tail and so, if anything, fills it. The fans stand as the Chaparral 2J's and the Brabham BT46B's did,
at the tail, blowing out behind. What was left out, and is in now: the air the fans move comes in under the skirts
from the air at rest, and the car gives it its own speed before the fans throw it out behind (a momentum drag, as an
engine's intake has).

**The flow** (`fanFlow`, `fanJet`; `Fan.floor`, `leak`, `ducts`). The air that leaks in under the skirts at the
pressure under the floor, with the numbers the fans' power was chosen from: Δp = most spin² (ρ / air) / floor and
ṁ = ρ leak √(2 Δp / ρ), with 3 m² of floor and a gap of 5 mm along 7 m at a discharge coefficient of 0.6. It leaves the
ducts, the two rotors' discs round their hubs as drawn (2 π (0.275² − 0.08²) = 0.43 m²), at Q / A. On Earth at full
speed 2.6 kg/s, out at 5.0 m/s; Q Δp / 0.6 is 23.9 kW, the fans' 25 kW within 5%. The flow goes as ρ spin, so in
thicker air at a lower speed: on Titan's open courses, set up for its gravity, 2.1 kg/s, out at 0.9 m/s.

**The force** (`physics.ts`). −ṁ V, along the car's velocity in the air, sideways too, plus ṁ v_jet along its line, at
the centre of mass, while the fans turn: with the wheels off the ground too, where the skirts seal nothing and a fan at
that speed would move more air against less pressure (not modelled). On Earth at full speed 92 N at 40 m/s, about a
tenth of the car's air drag there with its kit; standing, the jet pushes with 13 N. The testing mode's Drag counts it,
negative standing. With its brake off the car then creeps on flat gravel at 3 mm/s (2.7 cm in 10 s), as the rolling
resistance fades to nothing at a standstill (`physics.ts`: it goes as the speed under 1 m/s): a slope would do the
same. **The pace** knows it, as it knows the aero kit's drag: ṁ (v − v_jet) / m more on the brakes, less under power;
`brakeTo` with the fans at a share of their force takes √share of the flow and share of the jet's push.

Measured with `tools/drive.ts` on every course of Earth, Titan, LHS 1140 b and the Moon, before and after, the
autopilot at 0.9 and the keys driver at 0.85: the fan car 0.1% slower on Earth and LHS 1140 b (median, 0.0 to 0.16%),
0.5% on Titan's open courses (its dense air) and 0.1% under its domes; no reset more or less. Its time over the
electric car's on Earth is 0.736 and 0.682 (0.735 and 0.682 before); on NORTH CUT it uses 8.40 kWh where it used 8.34.
The table of the fan force above was measured before: under Titan's domes the stock times are now 0.1% longer.
Every other car drove its races as before, to the last bit, and the reference is unchanged. `test/fan.test.ts` holds
the flow and the jet to the leak written out again; the force, two fan cars flying side by side with no gravity and no
drag of their own, the one sealed (no gap), to m Δv = ṁ (v − v_jet) t within 1% on Earth, under the Moon's dome and on
Titan; and the pace's braking to its sum, the fans' term written out. With the jet left out of the force, or the term
out of the pace, a test failed. The dust that the air carries out of the ducts is in `picture-and-sound.md` (Conditions).

### The skirts (2026-12-18)

As the user asked ("for fan cars, can we simulate the decrease suction force if underside of car leaves the track?"):
the fans press with less where the skirts leave the ground, in place of the share of the wheels on the ground.

Looked up (a web search, read in its summary on 2026-12-18): the Chaparral 2J's Lexan side skirts hung from levers and
were tied to its suspension by Bowden cables, to hold about an inch off the ground whatever the car did (its Wikipedia
page, the Revs Institute, supercars.net); on the Brabham BT46B a bump could break the skirts' seal and take the
downforce away at once, and its drivers had a gauge of the suction (Hackaday, F1 Racing).

**Where the skirts are** (`skirtLeak`, physics.ts). Linked to the wheels as the 2J's: each side's skirt is straight,
along the line through the bottoms of that side's two wheels, where they meet the ground or, off it, at the end of
their travel; 3.5 m long (the leak's 7 m), centred on the centre of mass, at the wheels' track (chosen); its gap of
5 mm held over that line. Where the ground as the wheels feel it (`feltAt`, with its bumps) stands above the line the
skirt rides over it and seals; where it falls below, the air comes in through the gap and that depth (since the
flexible skirts, below, the depth beyond their reach of 15 mm). So a wheel off
the ground lifts its end of the skirt, a hollow under the car, the ground falling away past a crest and a jump open
it, and the bumps of rough ground leak. The body moving on its springs does not, as with the 2J's linkage. Read at 9
points along each side (chosen: three or so to each of the felt ground's bumps, some 1.25 m across) and summed as a
trapezoid: the leak as a share r of the leak over level ground, exactly 1 where the ground is nowhere below the lines.
On its side or its roof (the car's up less than 0.25 up, where the wheels meet no ground) and where there is no ground,
a gap of 10 m (chosen).

**What the fans press with** (`fanSealed`, vehicle.ts), the less of two:

- The fans' curve at their speed: a fan makes less pressure as it moves more air, here Δp = Δp₀ (1 − (Q / Q₀)²) (a
  parabola, chosen), with the leak's Q = A √(2 Δp / ρ): Δp = Δp₀ / (1 + (A / A_free)²), whatever the fan's speed and
  the air, where A_free = ducts φ / √ψ, ψ = 0.5 the pressure coefficient of `FAN_RPM` and φ = 0.4 the flow coefficient
  into the open (chosen: an axial fan's at the end of its curve), 0.25 m², a gap of 59 mm. Drawn through the pressure
  over level ground, so that the fans press there as before.
- Their power: Q (Δp + ½ ρ v_jet²), the jet's energy too (the advisor's point: the curve alone would have the fans blow
  more than their 25 kW into the open), at most what it is at full power over level ground. On Earth at all of their
  force they are held by their power over level ground already, so any leak costs them pressure: Δp as r^−⅔ while the
  jet's energy is small (a gap of 10 mm, 63%; 20 mm, 40%), then as 1 / r². High in the air they press with 0.3 N and
  blow 20 kg/s out of the ducts at 38 m/s, all of their power.

The power they draw is the leak's (`fanDraw`), and the air they move goes through the leak (`fanFlowAt`), so the air
taken in under the skirts drags the car and the jet pushes it by that air. What the speeds the car goes by take from
the fans (`fanTrim`: the speed scale, the lock, the brakes' release, its ride height) and the pace stay with what the
fans press with over level ground, so they do not follow every bump.

**Seen.** The HUD's "Fans · Max · 19.6 kN" shows a gauge of the pressure under the floor (`fanGauge`), as the BT46B's
drivers had: what the fans press with, behind it by 0.25 s (chosen, so that the figure can be read over rough ground).
The testing mode's Fans line shows what they press with in the step and "skirts leak ×1.8" while they leak.

**Measured** with `tools/drive.ts`, the fan car, the autopilot at 0.9 and the driver with keys at 0.85 (`--trace` for
the force), on Earth: the fans press with 87% of their force on NORTH CUT (gravel; the median 88%, a tenth of the time
under 75%), 90% on FROST LINE and COL DESCENT (tarmac; the median 94%) and on CRATER RING under its dome, at the least
13% of it; before, by the share of the wheels on the ground, 99% to 100%. The car was never off the ground on all
four wheels in those runs: what it loses is the ground falling below the skirts, over bumps, through dips and past
crests, more than a wheel off it. Its times: on Earth 0.13% slower (the median of the stages, both drivers; at most
1.2%, the autopilot on CRATER RING), on Titan and LHS 1140 b 0.1%, on Mars and the Moon the same (the median; there the
fans are not held by their power, and the curve is flat near the gap of level ground); no reset more (on Mars the
driver with keys had one before and none after). The drivers go
by the pace, which they do not reach the grip of: a driver at the grip's limit loses more. The fan car's step costs
some 20% to 30% more in Node (18 reads of the ground).

`test/fan.test.ts` holds: what the fans press with where the skirts leak, against the curve and the power solved by
halving, on Earth at all and half of their force, on Mars and on Titan, from 1.2 to 2000 times the leak, and at the
leak `free` half; never more than their power, all of it where it holds them; the air through the leak; lifted off
the pad, the skirts at the wheels' bottoms at the end of their travel, front and back, and the force; on rough ground,
the leak as the line through the wheels' contacts and the bumps under it say, written out again; the body pressed down
and rolled on its springs with the leak 1 and all of the force; high in the air next to nothing; the gauge's lag; and
the drag of the air in flight with the air the fans move into the open. A skirt read off its centre, a wheel's bottom
by its compression, the curve not through the level ground's pressure, the power without the jet's energy or as
r^−⅓, a gauge of the force over level ground, a force not sealed, no leak, and a skirt that leaks where the ground
stands above it each failed a test.

**Flexible skirts** (later the same day, as the user asked: "add flexible skirts"). Looked up (a web search, read in
its summary on 2026-12-18): the BT46B's skirts were of polythene with a PTFE rubbing strip, pressed to the ground by
adjustable leaf springs, and wore fast (Gordon Murray in Motorsport Magazine); the Lotus 79's slid down between the
sidepods' walls on springs, against the low pressure under the floor that pulls them up; the Williams FW07's sliding
skirts had a useful range of some 75 mm, its flexible skirts after the ban some 15 mm (Motorsport Magazine's X-ray of
the FW07). Here each skirt's edge gives: it follows the ground down to 15 mm below the line through the wheels
(`SKIRT_REACH`, vehicle.ts; the flexible skirts' range), and seals there as over level ground; ground further below
leaks by the rest of its depth, taken at each read before the trapezoid. Level ground is as before, so what the
speeds and the pace take from the fans is too. It follows at once (the advisor's point: a bump of 10 mm at 24 Hz, 1.25
m across at 30 m/s, asks 227 m/s² of the skirt; how fast one drops, which its mass and springs would say, is not known
here, so this is the best a skirt can do).

Measured (the fan car, the autopilot at 0.9, on Earth; the share of the fans' force over the stage, its median, its
least, and the time under 75%):

| Reach | NORTH CUT | FROST LINE | COL DESCENT | CRATER RING | BASALT YARD |
|---|---|---|---|---|---|
| none (rigid) | 0.869 · 0.883 · 0.44 · 9.5% | 0.899 · 0.911 · 0.47 · 3.3% | 0.899 · 0.941 · 0.13 · 10% | 0.895 · 0.940 · 0.17 · 11% | 0.853 · 0.883 · 0.31 · 15% |
| 15 mm | 0.999 · 1 · 0.70 · <0.05% | 1.000 · 1 · 0.74 · <0.05% | 0.982 · 1 · 0.15 · 2.7% | 0.974 · 1 · 0.17 · 4.5% | 0.983 · 1 · 0.35 · 2.8% |
| 25 mm | 1.000 · 1 · 0.91 · 0% | 1.000 · 1 · 0.96 · 0% | 0.989 · 1 · 0.17 · 1.7% | 0.983 · 1 · 0.19 · 3.0% | 0.990 · 1 · 0.40 · 1.6% |
| 50 mm | 1 · 1 · 1 · 0% | 1 · 1 · 1 · 0% | 0.997 · 1 · 0.24 · 0.5% | 0.994 · 1 · 0.26 · 0.9% | 0.998 · 1 · 0.55 · 0.3% |

RIDGE ROAD, MILL RACE and SWITCHBACKS are as NORTH CUT (at 15 mm 0.995 to 1.000, under 75% at most 0.1% of the time).
So at 15 mm the bumps of the roads leak nothing to speak of, and what is left is the stages' crests and dips (COL
DESCENT, CRATER RING, BASALT YARD), down to 15% of the force. The times against the rigid skirts (both drivers, every
stage of each world): on Earth 0.14% faster (the median; at most 1.0%, the autopilot on CRATER RING), on LHS 1140 b
0.10%, on Titan 0.04%, on Mars and the Moon the same; no reset more but one, the driver with keys on MILL RACE on
Mars, 7 resets in place of none after a landing at 1132 m. That stage is at the edge for that driver: with the rigid
skirts it had 20 resets at a skill of 0.9 in place of 0.85, and with a reach of 14 mm or 16 mm one reset; the same at
0.8, 0.83 and 0.87 with or without the reach. `test/fan.test.ts` holds the car lifted 2 cm (within the reach all
along: sealed), 3 cm (beyond it at one end only) and higher, and on ground as rough as grass the hollows within the
reach and beyond it, each written out again; the reach not taken, taken twice, taken on the sum and a hollow within it
sealing more each failed a test.

Not done: how fast a skirt drops, by its mass and springs (it follows at once); the rubbing of the skirts on the
ground (a drag of the springs' force and the rubbing strip's friction) and their wear; skirts that stick; the skirts'
front and back; the pressure under the floor as a chamber that takes time to fill; the force where the floor leaks,
at the centre of mass still; the fans' sound as they unload; the drivers and the pace knowing the leak.

## Damage by part

`car.damage` stays the summary and is the bodywork: every hard hit adds to it as before, and it adds up to 30% to the
drag; nothing breaks below the hits that raise it (2.5 m/s on an obstacle, 6 m/s on the ground), so `damage === 0`
still means nothing is broken. The rest is `car.parts` (`Parts` in `physics.ts`, one plain object that stays through a
reset, for step 10 to carry from stage to stage and repair part by part). A hit on an obstacle lands somewhere on the
car (`struck`): on the nose between the wheels it holes the radiator; within 0.6 m of a wheel along the car, on its
side, it bends that wheel's arm (a front one is the steering: `car.pull`, as before, which no longer comes from a hit
anywhere; a rear one toes that wheel, `rearToe`, up to 6°), above 4 m/s it blows its damper (`damper`, the share of
damping lost) and above 6 m/s it punctures its tyre (`flat`: the corner sits 5 cm lower on the rim, the tyre loses
half its grip and drags with a tenth of its load; its rolling radius is kept, so that traction control, the brake aid
and the gearbox do not see slip that is not there). A landing that bottoms out (`landed`) wears the dampers of that
end and the gearbox: as the wear passes each third, the gear in use loses its teeth (`lost`), the car is put in the
next gear down, and the gearboxes, the automatic and the driver's shifts, pass over lost gears; the last forward gear
is never lost. A holed radiator lets an engine's coolant out (all of it in 40 s at 1), and an engine with less than
half its coolant gives less power, half with none (`coolantShare`); it cools the electric motors' coolant less, so
they get hot sooner (the radiator's air, not their housings': Motors that cool standing), and in no air it changes
nothing. The engine's sound follows the coolant. Every number of the damage is chosen, not measured. The HUD shows the damage once there is any (`src/ui/damage.ts`), and the car is drawn with its
flat tyres on their rims and its rear wheels toed. `test/damage.test.ts` holds a closed form for each part (the flat's
drag to 1%, the blown damper's push to 1%, the toed wheel's slip to 0.2%, the coolant to 1e-9 and the engine's push
with a quarter of it to 0.5%, the motors in air and in none, the lost gears), which hit breaks what, and the HUD's
words. Measured with `node tools/drive.ts`: the driver with keys finishes everything, but on north-cut on Earth, where
it takes hits, its first puncture now costs it dearly, since it drives on at its pace.

What a hit costs, in numbers: the bodywork takes (v − 2.5 m/s) × 3.5%, at most 50% a hit, so it is full after two
hits at 17 m/s (61 km/h) or more; a hit within 0.6 m of a wheel blows its damper from 4 m/s (all of it at 12.3 m/s)
and flattens its tyre above 6 m/s (22 km/h). The user's playtest of 2026-12-09 (`docs/PLAN.md`, 6): on COL DESCENT,
in rain, in the electric car, one or two hits in the first 100 m gave body 100%, both front tyres flat, the steering
and both front dampers. Measured again on 2026-12-14 with `tools/drive.ts --cars electric --stages col-descent
--weather rain --drivers keys --hits`, the driver with keys too fast for the road: at 1.15 of the pace its first hit
was 15.2 m/s (55 km/h) at 145 m (body +44%, flat front right, its damper +100%, the steering −1.1°, the radiator
+76%) and its second 12.6 m/s at 154 m (body +35%); at 1.3, 9.3 m/s at 129 m (body +24%, flat front right, its
damper +64%, the radiator +41%) and 17.8 m/s at 271 m (body +50%, flat front left, its damper +100%). So what the
user saw is what the damage does with hits of 9 to 18 m/s into trees, which the car reaches 130 to 270 m from the
start. The same races on the code of the morning of 2026-12-10, before the simulation's blow-up there was fixed
(A wheel that met the ground far off, below), gave the same first hits: 15.9 m/s at 144 m (body +47%) and 8.8 m/s
at 129 m (body +22%, flat front right); that blow-up came 9 km into the stage. So it was not the cause, as the plan
had guessed it might be. Whether the damage is too harsh is left to the user: a hit into a tree at 55 km/h ends a
real rally car's stage, and every number of the damage is chosen. It was not changed.

Since 2026-12-18 the picture shows the damage: each blow that hurts the bodywork is kept where it landed
(`Parts.dents`), and the body is crushed there by Campbell's line, a flat tyre is drawn flat on its rim, a holed
radiator steams and an engine held back for want of coolant smokes, and a hard blow cracks the screen
(`picture-and-sound.md`, Damage in the picture). The step reads none of it: the reference is the same to the last bit.

### Damage by face (2026-12-18)

As the user asked ("Split the HUD body into zones, and make body damage directional in the physics"), the bodywork
is also kept by face (`Parts.faces`, `FACES`): the nose, the tail, the left side, the right side and the underside.
Each blow's share is split between the faces it pushed in by the squares of the way it pushed the car (`hitFaces`), so
a blow square on the nose is all the nose's and one at 37° off it (0.6, 0.8) is 64% the nose's and 36% a side's, and
the faces add up to the blow. Pushed back is the nose, forward the tail, to the right the left side, up the underside
(the ground bottoming the hull, a landing). A blow from above, a roll onto the roof, is on no face ahead of the rear
axle and the tail's behind it, where the wing stands as high as the roof; so the faces add up to `damage` but for
those (and for what pushed down as the car pitched or rolled against a post: under 0.1% in the tests). Each face is
held to 1 on its own, so once `damage` is held at 1 the faces can add up to more. `damage` stays the whole and its drag, as before. A face loses what is on it by its crush, its share times
1.32 m (Campbell's b1 of 21.6 s⁻¹, as the picture crushes the body): nothing under 5 cm, all of it at 40 cm, a hit at
11 m/s (40 km/h) on one face (`faceLoss`, `FACE_SPARED` and `FACE_WRECKED`, chosen). The HUD's car from above shows
each face (`hud.md`). A rally's service of the bodywork mends the faces with it.

What a face breaks, since the same day (`BEST_VERSION` v44): the parts of the aero kit and a fan car's skirts that
are on it, each by that face's loss, so that where a blow lands says how the car will handle at speed.
- The wing stands on the tail deck: its lift coefficient is what the tail's loss leaves of it, and its induced drag
  follows (its profile drag stays: a bent wing still drags).
- The floor (`floorParts`): the underside's loss takes that share of all of it; of the rest, the splitter makes 0.3
  of its downforce, on the nose, 0.75 m ahead of the front axle; the diffuser 0.3, on the tail, at its throat over
  the rear axle; and the flat floor's two halves 0.2 each, on the sides, a quarter of its width out from the middle
  and along the car where they put the floor's downforce at its own z with the other two (Σ share z = z, as Astra
  advised before the work: so a floor all lost presses and turns the car by nothing). Each lost share is taken back
  where its part pressed. The shares and places are chosen; no figure was looked for. The front-wheel-drive car's
  halves come at its front axle, its floor's z being far ahead of its centre of mass.
- A fan car's skirt is torn with its side, or with the underside (1 − (1 − side)(1 − under) of it), and along the
  torn share the air comes in under the body's lowest edge at rest, 0.23 m up (`skirtLeak`). On Earth a tenth of one
  side torn leaves the fans 45% of their force, half of it 16%, all of it 7%: a skirt is what a fan car lives by.
- The body's own lift and drag stay, and `damage` still adds its drag. On a car with no kit (the reference's, the
  rovers) and in no air, the faces change nothing in the driving; the HUD still shows them, as they are crushed.

Measured on 2026-12-18 (`test/kit.test.ts`, the electric car with its kit as built, at 35 m/s on the flat pad): the
nose wrecked takes 334 N (4.6%) off the front axle, the floor's downforce from 847 N to 593 N; the tail wrecked
532 N (7.1%) off the rear axle, the wing's 239 N and the diffuser's; the underside wrecked 591 N off the front and 256
N off the rear. So a crushed nose pushes wide in fast corners and a crushed tail lets the rear go, both more the
faster the car goes, and the axle loads hold to N_f a − N_r b + D H + the air's moment = 0 to 1%. A fan car's skirt
torn on one side is told from one torn on the other on a car rolled with one side higher, where that side already
leaks (`test/fan.test.ts`; with the sides swapped it failed). The words name a
part from 30% lost ('splitter', 'wing', 'diffuser' with no wing, 'floor') and a skirt from a tenth (`hud.md`).
`node tools/drive.ts --world earth`: the autopilot's 40 races, which hit nothing, are the same; of the driver with
keys' 40, the 7 whose car was hurt went otherwise, from 4.5 s quicker to 11.8 s slower, the hits after the first
being others. The reference is the same to the last bit (its car has no kit). Not done: the wing drawn bent or gone
(the picture crushes it only where a blow's press reaches it), drag that is more on a crushed side and turns the car,
a shell bent by a side blow that crabs the car, a crushed wheel arch that rubs its tyre or stops the steering's lock,
and the pace and the rivals knowing any of it.

### Damage as a setting (2026-12-14)

The user chose on 2026-12-14 (`docs/PLAN.md`, AY): Realistic, as above, or Gentle. At Gentle a hit hurts the car as
one at half its speed would (`Options.harm`, `DAMAGE_HARM` 0.5 in `assists.ts`, chosen): the bodywork takes
(v / 2 − 2.5 m/s) × 3.5%, so a hit at 55 km/h costs it 18% where it costs 45%; a tyre at the wheel goes flat only above
12 m/s (43 km/h), and a damper goes from 8 m/s; a landing hurts only past 12 m/s of sink, where it hurts past 6. The
push of the hit is all of it either way: Gentle changes what breaks, not how the car bounces. `harm` multiplies the
hit's speed where it hurts (`meet`, the landing in `carSub`); left out it is 1, and x × 1 is x, so Realistic is the
same to the last bit (`npm run record -- --check`: unchanged), and `BEST_VERSION` stays. `test/damage.test.ts`: on
the nose at 9 m/s the body takes the closed form with v and with v / 2, a share of 1 is the same car to the last bit,
and a wheel's tyre goes flat by the hit's own speed over 6 m/s, and at Gentle over 12; with the parts struck at the
whole speed at Gentle, it failed. Where it is set and what a best time says: `game.md`, Damage as a setting.

### Walls

Since 2026-12-14 (`docs/PLAN.md`, X, for the houses and the stone walls by the road). A wall is a segment with a
thickness either side of its line (`Walls` in `stage.ts`, five numbers each). The car meets it with the three circles
it meets trees with (`collideWalls` in `physics.ts`, after `collideObstacles`): each wall is met as a circle of its
thickness at the point of its line nearest the circle's middle, so it pushes straight out of the line and its ends
are round, and the blow is the obstacles' own (`meet`, the part of `collideObstacles` after it finds a contact, moved
into a function of its own with its arithmetic as it was: the reference held). The walls are listed in cells of 8 m,
each in every cell that holds a point within its thickness and `WALL_REACH` (1.5 m, more than any car's 0.8 m
circle) of its line, so a circle reads the one cell its middle is in and meets each wall once. A thin wall can be
crossed in a tick by a car fast enough to go further than its circle and the wall's thickness, as a post can: at 60
m/s a car goes 1 m in a tick, so a wall 0.25 m thick, met from 1.05 m, holds. The houses and the stone walls of a
village are such walls (`stages.md`, Zones and villages).

Until 2026-12-15 neither a wall nor an obstacle had a height: a car met a tree, a post or a wall at any height, so one
thrown 15 m over a fence's post was stopped by it, and none could be jumped over a stone wall 0.9 m high (below,
Obstacles with a height). It was so for the trees before; the fences in the fields made it show: the car on its side over COL DESCENT's mountainside at 9.2 km
(`test/wheel-ground.test.ts`) was over a fence there, and the test now keeps the forest it was taken in.

`test/walls.test.ts`: every car's circle within `WALL_REACH`; the index against a brute force over 200 walls and
20,000 points; a car hit square on by a wall at 12 m/s struck on the same step and with the same blow (to a
millionth of the damage and a millimetre a second) as by a post of the wall's thickness straight ahead; and a car
sent at a wall at 90° and 30 m/s, 45° and 40, 20° and 46, 5° and 46 never comes through it (no circle more than 0.15 m
into it). It fails with the walls taken out of the step, with each met at its middle, or with each listed only in the
cell of its middle.

### Obstacles with a height (2026-12-15)

The user chose on 2026-12-14 (`docs/PLAN.md`, AW): each tree, post and wall gets a top, so that a car thrown high
enough clears a fence's post and jumps a stone wall. Every obstacle has a top (`Obstacles.top` in `stage.ts`, one for
each, absolute y), and every wall one at each end (`Walls.top`, two for each), between which its top runs. The heights
are as the things are drawn (`TOPS` in `stage.ts`, which `render/roadside.ts` and `render/stage-mesh.ts` now read): a
fence's post 1.2 m, a pole 8 m, a chevron 1.7 m (its board's top), a kilometre post 1.0 m, a stone wall 0.9 m, a
gate's posts 5.1 m (the banner's top: a car that clears a post clears the gate), and a rock, a spruce and a birch
the model's highest point at a scale of 1 (0.944, 12 and 11.3 m), times the instance's scale and its height's scale, from
the foot it was put at. A house's walls have no top: inside a house nothing stops a car, so one over it would fall
into it. Each top is read from what world.ts put, after it put it, so no number of the stream moves: every stage is
built as before to the last number (`npm run record -- --check`: unchanged).

What a car meets (`lowestOver`, `over` and `land` in `physics.ts`): each of its three circles meets a thing only
where the car's lowest point over that circle is below the thing's top. That point is the lowest of the line through
the wheels' lowest points, each wheel hanging at its spring's full length, taken at the circle's two ends along the
car, and of the body's points (`Vehicle.hull`) over the circle: so a car on its wheels is never over anything that
stands on the ground, since a wheel on the ground is higher than at its full length, and a car on its roof is as low as
its roof. A circle over the top passes; one that was over it at the last step (taken back by the speed it comes
down at, within `FROM_ABOVE`, 5 cm, chosen, for the turn of the car in a step) and has come below it lands on it, as on
ground that does not give: pushed up out of it, and struck as a hit is, with the way out up, at the circle's middle
at its lowest point (chosen); one that was below it meets its side as before, to the last bit. A car can rest on a
wall's top or a rock's, and comes off where the top ends. Reasoning, not measured: on Earth a car leaves the ground
on the stages' crests by a metre or two at most, so it is on the Moon, Mars and Titan, and under a dome on them, that
a car clears much.

`test/tops.test.ts`: each thing's top against the model's highest point, drawn alone (the rock, the spruce near and
far, the birch, each roadside kind, a stone wall's stretch, the gates); every obstacle and wall of every course on
Earth and the Moon has its top, over the ground at its foot, each roadside thing's exactly its foot and its height,
a village's stone walls 0.9 m over their ends' ground and its houses' with none; a car in no air thrown so that its
lowest point is 6 cm and twice the axles' spread (2.4 mm) over a wall 0.9 m high at either end of the crossing (the throw a
parabola, its least at an end) passes at 15 m/s untouched, and one thrown 6 cm under it at the front circle's reach
strikes it and does not come through, level and across a slope (the wall's top from 0.5 to 1.3 m, 0.9 at the car's
line); a car on its wheels at 12 m/s meets a rock 0.25 m high; and a car let go 0.3 m over a broad rock 1 m high
rests on it, within 2 cm of its top and 5 cm of where it was let go, moving by less than a centimetre over its last
half second. With a circle never over a top, the throw and the landing fail; with no landing, the landing fails.

`tools/drive.ts --hits` on every course on Earth, the Moon, Mars, Titan and LHS 1140 b, the four cars, the autopilot
and the driver with keys, before and after: the same to the last figure on every world. No car that drives a stage
is ever above a top: the things beside the road stand off it, and a car that leaves the road low meets them on its
wheels. So the change shows only where a car is thrown high near them, which no driver here does. Not seen in a
browser: a car over a wall, or one resting on a top.

### Fences' posts that give way (2026-12-15)

The user chose on 2026-12-14 (`docs/PLAN.md`, Z), of the things that give way, the fences' posts alone: no hay bales,
rails, tape or small signs. Until then a post stopped a car as a tree does, where a real one would break, and since
the fields have fences all along (`stages.md`, Zones and villages), they were what a wild driver met most: on MILL
RACE the electric car with keys struck 29 posts along the fields. Now a post (`Obstacles.gives` in `stage.ts`: each
fence's post, to its place among the things beside the road) struck faster than `POST_HOLDS` (3 m/s, chosen) breaks
(`breaks` in `physics.ts`). It is gone for the rest of the car's run (`Car.broken`), and it takes from the car, along
the way out of it at the point struck, J = W / v + m v: the work W to break it spent over the way the car goes, and
the momentum of the post, thrown at the car's speed; never more than stops the car there. It is not pushed out of the
post, which is gone. Slower, the post stands and the car meets it as before. A post that breaks hurts the car as a
hit at a quarter of the speed it came at (`POST_HURT`, chosen; harm as the damage setting has it): at 20 m/s as a
hit at 5, 8.75% of the body; at 12 m/s 1.75%; slower than 10 m/s nothing.

The numbers. FHWA's safety eligibility letter SS-46 accepted a single western red cedar post of 102 by 152 mm,
unmodified, struck by a bogie in weak soil; the change of speed was 1.6 and 1.0 m/s, with no stub left above the
ground (two search summaries of 2026-12-15; the letter's page refused to be read, 403). NCHRP Report 350 allows a
breakaway support 5 m/s at most, 3 m/s preferred (the same searches). The bogie is taken as NCHRP 350's, 820 kg at 35
and 100 km/h (from memory; the letter SS-50 had 839 kg at 36.3 and 100.4 km/h, a search's summary), and the slower test
as the one that lost more: that is what this law says (the work counts most at low speed), and it gives the post a
mass that such a post has, where the other pairing does not. Then 820 × 1.6 = W / 9.7 + 9.7 m and 820 × 1.0 = W /
27.8 + 27.8 m give W = 11.3 kJ and m = 15 kg (the other pairing, 4 kJ and 42 kg). A fence's post here is 14 cm across
(its radius as an obstacle, 0.07 m), the cedar post's section of 0.0155 m², and about 1.8 m long with its foot in the
ground: 14 kg of wood at 500 kg/m³ (from memory). So `POST_WORK` is the cedar post's 11 kJ and `POST_MASS` 14 kg. For the rally car of 1180 kg at 20 m/s a post
takes 830 N s, 0.70 m/s; at 10 m/s 1240 N s, 1.05 m/s; at 5 m/s 2270 N s, 1.9 m/s.

The rails go with it: the picture leaves out a broken post and the rails on it, those to the next post and those from
the post before (`breakPosts` in `render/stage-view.ts`, by the spans of the roadside's mesh that `buildRoadsideMesh`
keeps for each post, its indices set to triangles of no area). The rails are no obstacle, so the physics has nothing
of them. Nothing lies on the ground where it stood (chosen). The race's events say which broke (`broke`, with its place
in the obstacles' list and the speed), the record keeps them, and a replay leaves out the posts broken by its moment
(`cameras-replays-ghosts.md`, The replay). A reset puts the car back with the posts it broke still broken; a run
driven again has them whole. A ghost and the rivals break nothing: they are recorded places and times.

The reference was recorded again: of its races only NORTH CUT's trouble race changed, whose car, placed 40 m before
the first split and driven flat out, since AX ran into a fence's post at 16.6 m/s: now it breaks it and one more at
9.1 m/s, and its splits are again those it had before the fields (55.62 and 60.55 s). `BEST_VERSION` v28.

`tools/drive.ts --hits` on every course on Earth and the Moon, the four cars, the autopilot and the driver with keys,
before and after: the autopilot the same to the last figure, and the Moon (which has no fences) too. Of the keys
driver's 36 runs on Earth five changed, each one that left the road by a field: the rally car on MILL RACE had
struck a post at 17.2 m/s at 4.5 km and was wrecked there (body +48%); now it breaks six posts along that fence at 17
to 26 m/s (+47% of the body in all, and the radiator), runs on into the field and meets more there (21 hits where it
had 4, a time of 1.51 of the pace where it had 1.32); the classic and the electric car on NORTH CUT had more resets
(12 and 13, where they had 7 and 9), and the electric car on MILL RACE one more; the front-wheel-drive car on NORTH
CUT fewer (8 where it had 12, 1.96 of the pace where it had 2.49). A driver who goes through a fence now ends up in
the field behind it, where before the post threw the car back onto the road. Each post broken faster than 4 m/s counts as
a hit. Seen in headless Chrome on 2026-12-15 at NORTH CUT's field at 2.3 km, with the posts 8 to 30 m ahead put into
the car's broken set from the page (17 of them): they and their rails are gone from the picture, the post before them
stands with its rails ending at it, and the fence goes on past them. Not seen: a post breaking under a car, at speed,
or the replay of it.

`test/posts.test.ts`: a car in neutral at 6, 12, 20 and 30 m/s on the pad into a post straight ahead breaks it, the
speed it is struck at the car's, and loses J / m against a twin with no post, to a millionth of that, and later
between 0.85 and 1 of it (its wheels, which turned on, give a little back); the damage as a hit at a quarter of the
speed, at harm 1 and 0.5; a car at 2.5 m/s is stopped by it; every fence's post of every course gives way and
nothing else does; a post's span of the mesh is its post and its rails' span runs to the next; and a replay of a race
on NORTH CUT in which a post breaks shows it whole the tick before and broken from that tick. With J without the work,
or a post that never breaks, a test failed.

## Grip that changes along the road

A `StageDef` may ask for a surface map (`patches`, a `PatchDef`); the three stages do not, so with no map nothing in
the physics, the pace or the meshes runs another way, and the reference holds. The map (`PatchMap` on the road,
`buildPatches` in `stage.ts`, from a random stream of its own) has, sample by sample: the swept line (`line`, the
offset that the curvature over 15 m each way asks for, cutting the inside of a corner, short of the edge); beside it,
from `LINE_HALF` (1.1 m) out and fully a metre further, loose stuff that grips as the verge does and heaps as a
verge's gravel (`loose`, its share); two ruts along the line, `RUT_APART` (0.75 m) either side of it, of a depth
`ruts`, shaped (1 − u²)², whose sides tilt the wheel's contact; patches of ice 8 to 30 m long (`ice`, the share of the
road's length), where the tyres grip `MU_ICE` (0.2) whatever they grip elsewhere; mud in the dips 0.2 m deeper than 20
m either side (`mud`, the share of such dips), with `MU_MUD` (0.35), the drag of a snow course's verge (until 2026-12-14: see Loose stuff, mud, fields and moor), more roughness
and a heap; and damp under the trees (`damp`, the grip lost in full shade; the shade is counted from the trees within
12 m of the road once they stand, `shadeOf` in `world.ts`). Ice lies only on land where snow can lie, mud only where
plants grow, shade only where trees stand. Rubber on ice grips about 0.1 near melting and up to about 0.3 colder, mud
about 0.3 to 0.4: the two numbers are chosen within those, and the rest of the map's numbers are chosen. `underfoot`
gives a wheel what is under it (a share of its grip, added drag, roughness and heap, and the rut's depth and slope);
the physics takes it into the tyre's grip and the contact. The pace counts on the grip that is left on the swept line
(`lineGrip`), and the autopilot keeps to that line. The courses that ask: `col-descent` has ice on 5% of its length
(536 m of 10 km) and is damp under its trees (15%), as the Turini is in January; `crater-ring` has a little grit
beside its line (0.3); `basalt-yard` has loose gravel beside its line (0.7), ruts of 4 cm and mud in half of its dips
(84 m), as the dome's floor is watered for its plants. Mud's drag, as a deep ground's, is in N per m/s and holds a
light car more (no pressure-sinkage set for mud could be checked in step 6) (until 2026-12-14: see Loose stuff, mud, fields and moor). The road is drawn lighter beside the
swept line, darker on it, pale on ice and dark in mud and in damp shade (`patchTint` in `stage-mesh.ts`, which leaves
the road of the three stages as it was); the ruts are narrower than the ribbon's vertices and are not drawn, and the
co-driver does not call the ice. `test/patches.test.ts` holds the map's arithmetic, the ruts' shape (their slope
against the difference of their depth) and that a car standing in them sits lower by their depth at its wheels (to
5%), that a car braking on locked wheels on the mountain stage's ice slows by the grips' ratio (0.191 against 0.190,
held to 1%), that the pace is slower over the ice, that none lies on the Moon, that the autopilot keeps within 0.5 m
of the line on average on basalt-yard, and that it drives the mountain stage and basalt-yard with no reset and no
damage. `test/mountain.test.ts` holds the brakes on the descent without its map: over the ice the pace is slower, and
the rear-wheel-drive car's hottest brake stayed at 297 °C, under the 300 °C the test asks. Measured with `node
tools/drive.ts` on the five worlds, on the three courses with a map: no reset, no hit and no damage for any car or
driver; the autopilot, which now takes the line and cuts the corners, on crater-ring in 1.08 to 1.15 times the pace,
on col-descent (up to 1.12), and on basalt-yard in 1.12 to 1.24: the front-wheel-drive car on the Moon, Mars and Titan
runs wide onto the loose gravel (on Titan 1.21 with the ruts alone, 1.23 with the mud alone, 1.24 with both); the
driver with keys in 1.15 to 1.17 on crater-ring and col-descent and 1.19 to 1.28 on basalt-yard. Checked in headless
Chrome by eye at the start of basalt-yard and col-descent.

## The ground of each world, as physics

Off the road, the Moon, Mars and Titan have a soil (`Land.soil`, `src/sim/soil.ts`), which `groundOf` puts in the zone
off the road (the road and its verge are graded, and are as on Earth; off a course on frost on Mars the deep frost
stays (until 2026-12-14: see Loose stuff, mud, fields and moor)). The laws are terramechanics', for a rigid wheel: Bekker's sinkage with Reece's pressure-sinkage relation, p =
(kc / b + kφ g / g_soil) zⁿ, in which the ground's own weight holds it up, so that the frictional modulus goes with
the gravity (J. Y. Wong, Journal of Terramechanics 49 (2012) 49-61, equations 3 to 10, read in full); the compaction
resistance, (kc + b kφ') z^(n+1) / (n + 1), as a force against the wheel's rolling, by the load and not by the speed;
and the most the ground holds as it shears, A c + W tan φ over the patch b √(D z), which sets the tyre's grip there
(the tyre's own law gives the shape of the slip curve). A wheel sinks by its load of the last substep, over a rolling
distance of its radius, as the tread relaxes (`wheel.sink`; the same at 1/240 s and 1/480 s); it rises at once off the
soil and in the air. The tread is 0.2 m wide for every car (`TREAD`, chosen). A tyre is a rigid wheel to a ground
while the pressure under it is below its inflation pressure (Wong): under 27 kPa on these grounds, against 2 bar. What
was looked up: the Moon's is the Lunar Roving Vehicle's design soil, Soil Type B, which matched it best on Apollo 15
(Lunar Sourcebook table 9.14, as W. D. Carrier's "Lunar soil simulation and trafficability parameters", 2006, gives
it, read in full: n 1, kc 1.4 kN/m², kφ 820 kN/m³ under the Moon's gravity, c 0.17 kPa, φ 35°); it comes from
Surveyor, not from a plate pressed on the Moon. Mars has no measured pressure-sinkage set, so it sinks as Earth's dry
sand (Wong's table: n 1.1, kc 0.99 kN/m^2.1, kφ 1528.43 kN/m^3.1, c 1.04 kPa, φ 28°, as NASA TM-20250006958 and a
paper in J. Phys. Conf. Ser. quote it), with the cohesion and friction that Spirit and Opportunity measured in seven
wheel trenches, 0 to 2 kPa and 30 to 37° (Sullivan et al. 2011, J. Geophys. Res. 116, E02006, from a summary of its
abstract): 1 kPa and 33.5°. Titan's ground where Huygens landed was sand of grains about 2 mm, damp and wetter with
depth (Atkinson et al. 2010, Icarus 210, 843), bearing 50 to 500 kPa under the penetrometer (Zarnecki et al. 2005,
Nature 438, 792; neither paper could be read on 2026-12-12, Nature's behind its paywall and the manuscript's hosts
refused the fetch: the figures are as the code had them), and how much it grips cannot be told from the probe's slide
(arXiv 1702.00667). Until 2026-12-12 it was Earth's dry sand, which under Titan's gravity bears 4 to 14 kPa 2 to 5 cm
down under the penetrometer's tip of 1 to 2 cm², softer than the lowest of those, and the two-wheel-drive cars were
nearly stuck on it. Now it is the damp granular ground of Wong's table that has a set: sandy loam at 15% moisture (n
0.7, kc 5.27 kN/m^1.7, kφ 1515.04 kN/m^2.7, c 1.72 kPa, φ 29°; table 1 of NASA TM-20250006958, which quotes Wong's
Theory of Ground Vehicles, read in the PDF on 2026-12-12; the TM also says b is the radius of a circular plate). Under
Titan's gravity it bears 56 to 141 kPa there, within what Huygens met, at its low end; no set in the table is damp sand
itself, and LETE sand, whose moisture the table does not give, bears 320 to 600. What it does: at rest the cars sink
2.5 to 3.4 cm on the Moon, 6.6 to 9.1 cm on Mars and about 3 cm on Titan; rolling through, the ground takes about a
sixth of a wheel's load on the Moon and on Titan and a quarter on Mars. On a soil the tyre's own rolling resistance is
what it loses on a sealed road (its `tarmac` road grip's `rr`, 0.013), and the soil's give is its compaction: until
2026-12-12 the zone's `rr` of 0.07, chosen for the give of grass, was added to the compaction, counting the ground's give
twice. The plan said a wheel would sink less under a low gravity:
Reece's law says otherwise, as Wong shows: in a ground with no cohesion, a car of the same mass sinks the same under
any gravity, since the ground is held up by its own weight; only the cohesion holds a light car up a little more. No
pressure-sinkage set for snow could be checked (the numbers that are quoted for Wong's snow were found in no source),
so LHS 1140 b's snow stays a snow course's, with the drag of deep snow in N per m/s (until 2026-12-14: see Deep snow); nor for mud (basalt-yard's mud
keeps its drag in N per m/s, step 5) (until 2026-12-14: see Loose stuff, mud, fields and moor). `test/soil.test.ts` holds the laws written out again, Wong's equation 10 (to
1e-12), that the ground off the road is each world's soil and Earth's as it was, that every car at rest sinks by its
load at each wheel (to 0.2%) and sits lower by it (5%), with the pressure under the tyre below 2 bar, that a car
rolling in neutral slows by the rolling resistance and the compaction (to 3%, the Moon and Mars), and that on locked
wheels it slows by what the soil holds as it shears (to 3%, the Moon and Titan's gravity without its air). Measured
with `node tools/drive.ts` on the Moon, Mars and Titan: the driver with keys, who leaves the road, has a reset in 4 of
its 12 races on the open courses (it sinks and is stuck beside the road).

Off the road under a dome, as the user found it on 2026-12-12 ("hard to accelerate above 5 to 10 km/h" on the Moon,
in a car with an engine, so under a dome). A first answer measured the wrong ground: the Moon's soil, on the flat pad
(`test/pad.ts`), whose tyre had the road's grip under every zone. Under a dome the floor was then Earth's planted land
(`DOME_FLOOR`), so off the road was grass, with no soil and no sinkage, though it looks like regolith. Measured again,
each car set up for the gravity, full throttle with the aids, km/h at 5 and 10 s:
- On the pad with each zone's own grip, under the Moon's dome: grass 6 to 7 and 12 to 13 for the two-wheel-drive cars,
  13 and 26 for the four-wheel-drive; the Moon's soil 5 and 8 to 10 (two), 13 and 24 (four); the Moon's tarmac 14 to
  16 and 27 to 31 (two), 22 and 36 (four).
- On CRATER RING's floor itself, 20 m beside the road (the median of 8 starts, its bumps and slopes with it): on the
  grass 4 and 8 to 10 (two), 10 and 21 (four), what the user felt; on the Moon's soil now 4 and 6 to 8, and 10 and 21,
  the wheels 4.8 cm deep at most. On Mars's floor the two-wheel-drive cars made 11 to 13 and 23 to 26 on grass and 4
  to 5 and 4 to 10 on its soil, 14.6 cm deep (Mars's soil sinks as dry sand, above: a car with two driven wheels bogs
  in it, as on Earth's dry sand, where the rear-wheel-drive car is stuck at 3 km/h); on Titan's 3 to 4 and 5 to 7 on
  either.
So off the road under the Moon's gravity it is slow, and that follows from the laws: grip goes with the weight, a sixth
of Earth's, and on grass the tyre grips 0.55 of its load and loses 0.07 rolling, on the soil at most tan 35° = 0.7 and
about 0.17 to its rut. With two driven wheels about half the weight pushes. Not followed: the sinkage that slip adds and
the bulldozing in front of the wheel, which would make soft ground harder still; a tread wider than 0.2 m or a tyre let
down, which would sink less.

Since 2026-12-12, at the user's word, under a dome the ground off the road is the world's soil (`domeFloor` in
`land.ts`: the floor still planted, Earth's dome still grass), so a wheel sinks there as outside; and the drag of deep
ground (the verge's 8 N per m/s at a wheel, deep snow's 260, mud's; none is left since 2026-12-14: see Loose stuff,
mud, fields and moor) goes with the gravity, `gravity /
CALIBRATION_GRAVITY`, the same share of the weight at the same speed, as the soil's resistance and the tyre's grip go
by the load: before, on the Moon it held a car back six times as much against its weight as on Earth. On Earth the
factor is 1 and the reference holds. `BEST_VERSION` v13. With `node tools/drive.ts` on both dome courses on the Moon,
Mars and Titan, before and after (48 races, 6 the same): the autopilot at 0.9 within 1% on CRATER RING and 0.3 to 3%
quicker on BASALT YARD, whose mud now holds less under a low gravity; the driver with keys at 0.85, who leaves the
road, 4% quicker to 3% slower, with a few more hits off the road. On LHS 1140 b's mountain stage the autopilot takes
1.157 of the pace where it took 1.112, as its snow verge holds 1.87 times as hard (`test/super-earth.test.ts`).
`test/soil.test.ts` holds the drag on the Moon and on Earth to D g / 9.81 times the speed (3%), Titan's soil to the
Huygens range under the tip, the floor under a dome, and the rolling in neutral on a soil to the sealed road's `rr`
and the compaction.

## Grass

The user found on 2026-12-12 that off the road on Earth (NORTH CUT) a car hardly picks up speed. Measured on the
straight with its road made Earth's ground off the road (grip 0.55, rolling resistance 0.07 of the load, bumps of
5 cm, and a drag of 45 N per m/s at each wheel, chosen), with full throttle and the aids: the rear-wheel-drive car
topped out at 33 km/h, the front-wheel-drive at 43, the four-wheel-drive at 85 and the electric at 101 (on the gravel
road they reach 100 km/h in 7.9, 8.8, 5.5 and 4.4 s). The drag grew with the speed: at 72 km/h it held the
rear-wheel-drive car back by 0.37 of its weight, more than loose sand does (car tyres roll at 0.010 to 0.015 on
concrete and 0.30 on sand: Gillespie, Fundamentals of Vehicle Dynamics, p. 117, as Wikipedia's table of rolling
resistance coefficients quotes it, read on 2026-12-12; the book itself was not read). With two driven wheels at 0.55 the
drive could not pass it. Cars race on grass at well over 80 km/h (autograss; from memory).

So grass has no drag now (`GROUND` in `src/sim/stage.ts`): what holds a car back is the rolling resistance, 0.07,
between concrete's and sand's (chosen), which does not grow with the speed. The verge's gravel keeps its 8 N per m/s,
deep snow its 260 (until 2026-12-14: see Deep snow) and mud its own (until 2026-12-14: see Loose stuff, mud, fields and moor). `test/soil.test.ts` holds a car rolling in neutral on the grass (its bumps taken
away, no air) to its rolling resistance alone, the same at 5 and at 20 m/s (to 3%); with a drag of 2 N per m/s it
failed. The reference changed only in the runs that leave the road (north-cut's and ridge-road's post, keys,
keys-no-aids and manual runs, and north-cut's race in trouble, from where they leave it); `BEST_VERSION` is v11. With
`node tools/drive.ts` on north-cut, mill-race, ridge-road, switchbacks and col-descent: the autopilot's 20 races are
within 0.4% of what they were; the driver with keys, who leaves the road, now reaches the trees faster, so its races
went either way (the electric car on north-cut 1.44 to 2.45 of the pace, with 11 resets in place of none; the
rear-wheel-drive car there 1.59 to 1.23). Three tests drove off the road and leant on the grass to stop the car: the
driver's reset now stops 6 m off the road (`test/race.test.ts`), the hits drive on a quarter of the lock until a tyre
goes flat (`test/telemetry.test.ts`: on 0.3 the car went so far that it was put back first), and the Moon's car with
keys at 0.85 on north-cut now takes 1.30 of the pace with two resets (`test/worlds.test.ts`). Not done: grass in rain keeps its grip's wet share (0.81) and nothing else.

## Deep snow

The user found on 2026-12-14 that off the road on LHS 1140 b the electric car crawled at 8 to 10 km/h, and asked
whether that was real. It was not the gravity: on the flat pad at full throttle in the deep snow off a snow course's
road, the electric car made 8.6 km/h on Earth and 8.4 on LHS 1140 b, the four-wheel-drive car 7.5 and the
two-wheel-drive cars 2 to 3 on Earth. Deep snow held each wheel by 260 N per m/s (chosen), which goes with the gravity
as the tyre's grip does, so the drive could not pass (μ − rr) m g₀ / (4 · 260), about 9 km/h, on any world. A drag
that grows with the speed made the deep snow a wall: a car that left the road at 80 km/h was stopped at 1.7 g.

Looked up (P. W. Richmond, "Motion Resistance of Wheeled Vehicles in Snow", CRREL Report 95-7, 1995, its pages read
as text taken from their scans on 2026-12-14, so a sign or a subscript may be lost; its tests, of military vehicles and
an instrumented car, in snow 10 to 37 cm deep at 110 to 250 kg/m³): a wheel presses the snow under it to a final
density, 500 kg/m³ under up to 210 kPa, so its rut is h (1 − ρ / ρf) deep (equation 1); the snow holds a leading
wheel by 68.083 (ρ a b)^0.9135 N (equation 4, a the arc of the tyre in the snow), and a wheel that follows in its rut
by about 0.017 of its load; none of its equations has the speed in it, and the test speeds were not found.

Now (`DEEP_SNOW` in `stage.ts`, the plough in `physics.ts`) the deep snow is 25 cm at 200 kg/m³ (chosen, within
Richmond's tests), and its rut 15 cm. Pressing it is the deep-snow tyre's rolling resistance, 0.12 of the load, kept:
Richmond's equation 4 gives 700 N at a leading wheel of the electric car, 0.21 of its load, and with a trailing wheel's
0.02 that is 0.115 a wheel. At speed the tyre also sets the snow in its way moving: a rolling wheel turns about where it
meets the ground, so its front at y over the rut's floor goes forward at v y / R, and the snow it takes up, ρ b z a
metre, leaves at v z / (2R) on average, which holds a leading wheel by ρ b z² v² / (2R), 1.45 N per (m/s)² with
R = 0.31 m. The front wheels lead going forward and the rear ones backing; a wheel that follows meets fresh snow only
as it slides across it. That force is the snow's momentum, so it does not go with the gravity; the rolling resistance
does. The cars' bodies clear the snow (29 to 32 cm over the ground at rest, against 10 cm of snow left over the rut's
floor), so nothing ploughs under them. Not followed: snow deeper than the body clears, which would beach a car, the
snow thrown up by the tyres as a sight, and a snowbank of the plough's harder snow. (Until the next paragraph: since
then the snow is 37 cm, the wheels sink into it, and the body ploughs it.)

Measured on the pad, full throttle with the aids and no bumps, km/h at 60 s: on Earth the four-wheel-drive car 94, the
rear-wheel-drive 32, the front-wheel-drive 47, the electric 100; on LHS 1140 b the electric 137, where its grip, 1.87
times as much, meets snow that holds it as on Earth. With `node tools/drive.ts` on FROST LINE both ways on Earth and on
every course of LHS 1140 b, the autopilot at 0.9 and the driver with keys at 0.85, before and after: the autopilot the
same in 21 of 22 races, and on LHS 1140 b's COL DESCENT 1.096 of the pace where it took 1.156; the driver with keys,
who leaves the road, the same in 12 of 22, quicker in 8 (FROST LINE: the four-wheel-drive car 1.313 to 1.171, the
rear-wheel-drive 1.346 with 2 resets to 1.182 with none, the electric 1.258 to 1.178; the other way the
four-wheel-drive car 1.207 to 1.178; on LHS 1140 b NORTH CUT 1.310 with a reset to 1.171 with none, FROST LINE 1.279
to 1.169, MILL RACE 1.182 to 1.171, RIDGE ROAD 1.151 to 1.150) and slower in 2: FROST LINE the other way, the front-wheel-drive car 1.283 with one reset
to 1.544 with three, the electric 1.232 to 2.117 with eight, wrecked. There it leaves the road fast and now reaches the
trees at 17 to 22 m/s, where the old drag had stopped it short of them. The reference changed only in frost-line's
short runs that leave the road (post, keys and keys-no-aids): in post the car now shifts up in the deep snow, where it
stayed in first, and meets the gate's post at 3.0 m/s where it met it at 10.7. `BEST_VERSION` v22.
`test/soil.test.ts` holds a car rolling in neutral in the deep snow, forward and backing, on Earth and on LHS 1140 b,
to its rolling resistance and ρ b z² v² / (2R) at the two wheels that lead (to 3%); with the plough at every wheel it
failed, and with a rut 10% deeper.

Sinking in (2026-12-14, later, as the user asked: "make the cars sink the actual distance into the snow ... Maybe also
make the snow deeper"). Until then a wheel rode on the snow's top, as the picture showed it, while the plough reckoned
with a rut under it. Now the deep snow is 37 cm (chosen: the deepest of Richmond's tests), its rut h (1 − ρ / ρf) =
22 cm, and a wheel sinks that far into it whatever its load (`DeepSnow.rut` in `stage.ts`, through the wheel's `sink`,
as on a soil, so the picture and the replay show it as they show a soil's): in as it rolls, over about a tyre's
radius, and out of it the same way where it rolls onto firmer ground (it leaves a soil's rut at once, as before). The
rut's end is not a step that pushes the wheel back. The rolling resistance is the deep-snow tyre's `rr`, now 0.16:
Richmond's equation 4 with the tyre's arc in 22 cm of snow, 0.39 to 0.40 m, holds a leading wheel by 840 to 850 N,
and with a trailing wheel's 0.017 of its load that is 0.14 to 0.18 of the four cars' weight. The plough at a leading
wheel goes with z²: 3.2 N per (m/s)² where it was 1.45.

The bodies clear the snow at rest by 9.5 cm (the electric car by 6.5) over the wheels sunk 22 cm, and reach it as they
pitch and over bumps. A point of the body in deep snow meets the rut's floor as ground (it presses the snow under it as
a wheel does), and over that floor, where it leads (it is ahead of the centre of mass in the way the car goes), it is
held back by (e + ρ v²) w p v / (v + 0.1): p how deep it is in the snow, w = 0.8 m of the body's width that it stands
for (chosen), e = 19 kJ/m³ the work to press a cubic metre of the snow (Richmond's equation 4 for a wheel of 0.31 m,
over the section b z it presses), ρ v² the momentum of the snow it sets moving at its own speed, and 0.1 m/s so that
the snow does not push a car that stands (chosen). From 8 m/s with its lowest points 12 cm in the snow, the
four-wheel-drive car slows at 0.8 g and its nose comes down onto the rut's floor in 0.4 s. The body's points are its
corners: a belly between the wheels is not followed.

On the pad at full throttle with the aids and no bumps, km/h at 30 s (before, at 60 s): on Earth the four-wheel-drive
car 53 (94), the front-wheel-drive 15 and still gaining (47), the electric 61 (100), the rear-wheel-drive 3 (32); on
LHS 1140 b the electric 85 (137). The rear-wheel-drive car's rear tyres grip 0.32 of their load, 0.15 of its weight,
less than the snow holds, so it does not get through 37 cm of snow on the level. Up a slope steeper than about 0.16 no
car gets through: the snow takes 0.16 of the weight and the tyres grip 0.32.

With `node tools/drive.ts` on FROST LINE both ways on Earth and on every course of LHS 1140 b, before and after: the
autopilot the same in 21 of 22 races (COL DESCENT on LHS 1140 b 1.096 of the pace to 1.103). The driver with keys,
who leaves the road, the same in 12 of 22, quicker in 2 and slower in 8. Quicker: FROST LINE the other way, where it
had reached the trees, the front-wheel-drive car 1.544 with three resets to 1.217 with none, the electric 2.117 with
eight, wrecked, to 1.206 with none. Slower: on Earth FROST LINE the four-wheel-drive car the other way 1.178 to 1.270
with a reset, the rear-wheel-drive 1.182 to 1.278 with a reset, the front-wheel-drive 1.182 to 1.193, the electric
1.178 to 1.322 with a reset; on LHS 1140 b the electric on NORTH CUT 1.171 to 1.633 with a reset, FROST LINE 1.169 to
1.326 with a reset, RIDGE ROAD 1.150 to 1.205, MILL RACE 1.171 to 1.181. On NORTH CUT it left the road 5 m to the side, on a slope of 0.15 to
0.33 along its way, and crawled on at 1 to 3 m/s for 80 s, its wheels spinning, before it stood for the 4 s after
which this driver presses R; a player would press it sooner. The reference changed in frost-line's three short runs
that leave the road, as before (post, keys and keys-no-aids): in post the car stays in first gear in the snow and meets
the gate's post at 3.4 m/s where it met it at 3.0. `BEST_VERSION` v23. `test/soil.test.ts` holds a car standing in
deep snow on Earth and LHS 1140 b to the rut's depth (its contact points, and the car lower by that than on firm
snow), its wheels climbing out over a few ticks, and a car whose lowest points reach into the snow to the body's law,
forward and backing (4%); with the following points ploughing too, with no strength or 15% more, with a rut 5% deeper,
or climbing out at once, one of them failed.

Since the same day, later, pressing the deep snow is its strength at the wheels that lead, about 850 N each whatever
their load, and the deep-snow tyre's `rr` is 0.017 (see Loose stuff, mud, fields and moor): the front-wheel-drive car
is now stuck in it as the rear-wheel-drive car is.

Not followed: a road cut down into the snow, with snowbanks beside it (here the snow's top is the land's, level with
the road); the snow thrown up by the tyres as a sight; the rut's walls in the picture, which a mark only darkens.

## Loose stuff, mud, fields and moor

As the user asked on 2026-12-14 ("Do all of them", of the grounds where a wheel should sink and did not): the verges
of every course, the mud in the road's dips, ploughed fields and moor off the road, and the frost off a course on
Mars. Until then a verge and mud held a wheel by a drag in N per m/s (chosen: 8 on a gravel verge, 40 on a snow
verge and in mud), and the wheel rode on their top; off the road on Earth was grass whatever stood there; and off a
course on frost on Mars lay Earth's 37 cm of deep snow. Now no ground holds a wheel by its speed.

- Loose stuff over a firm floor (`Layer` in `stage.ts`), as deep snow is (above): a wheel presses it to `pressed`
  kg/m³ and sinks to the floor of a rut h (1 − ρ / ρf) deep whatever its load; a wheel that leads is held back by the
  layer's `strength` (J/m³, the work to press a cubic metre of it) times b z, and by the plough, ρ b z² v² / (2R); one
  that follows rolls in its rut at its tyre's `rr`; the body's points meet the rut's floor and plough what they reach.
  None of it goes with the gravity: pressing it is work against its bonds, and the plough is its momentum.
- The snow verge (`VERGE_SNOW`): 15 cm at 200 kg/m³ (chosen, within Richmond's tests: no measure of the snow at a
  ploughed road's edge was found), pressed to 500, a rut of 9 cm; its strength 30 kJ/m³ holds a wheel that leads by
  540 N. The snow tyre's `rr` on the verge is 0.017, Richmond's trailing wheel's, where it was 0.06.
- The gravel verge (`VERGE_GRAVEL`), beside the gravel and tarmac courses: 5 cm (a gravel road's wearing course is 4
  to 5 cm: Alzubaidi, VTI meddelande 852A, 1999, read in full) at 1510 kg/m³, dry gravel as it lies loose
  (Caterpillar's tables of earthwork volumes, read on its page), which traffic and rain shrink by 20% at least
  (Skorseth & Selim, Gravel Roads Maintenance and Design Manual, 2000, appendix C, read in full): a rut of 1 cm.
  Pressing it stays the verge's tyre's `rr`, 0.035 (chosen), so its strength is none; the layer adds the centimetre
  and a plough of 0.05 N per (m/s)² at a wheel that leads. No measure of a tyre's sinking or rolling in loose gravel
  was found.
- Deep snow: pressing it is now the layer's strength at a wheel that leads, 850 N whatever its load, and the
  deep-snow tyre's `rr` is 0.017, a trailing wheel's; until now it was 0.16 of every wheel's load, under every gravity.
  On Earth that holds the four cars by 0.15 to 0.19 of their weight (0.14 to 0.18 before), on LHS 1140 b by the same
  newtons, 0.08 to 0.10.
- Mud (`MUD_SOIL` in `land.ts`): the wettest ground of Wong's table, clayey soil at 55% moisture (n 0.7, kc 16.03
  kN/m^1.7, kφ 1262.53 kN/m^2.7, c 2.07 kPa, φ 10°; NASA TM-20250006958, table 1, read in full), `MUD_DEPTH` 10 cm deep
  over the road's bed (chosen: a gravel road is let rut 25 to 50 mm, Skorseth & Selim; no measure of a dip's mud was
  found). A wheel sinks into it by its load, 3 to 4 cm, and pressing it takes 0.17 to 0.19 of its load, as much as
  the map's share of mud there; its grip stays `MU_MUD`, 0.35. Only on the road and the verge: the mud is the road's.
- Fields (`ZONE_FIELD`): where a stage's zone is farmland, from the fence, `FIELD_EDGE` 6 m past the road's edge (the
  fence stood there already: `FENCE_BESIDE` is now that number). Ploughed sandy loam (`TILLED_SOIL`: Massah &
  Noorolahi, International Agrophysics 22 (2008) 143, table 2, read in full: kc 1.42 kg cm^-(n+1), kφ −0.036 kg
  cm^-(n+2), n 1.62, measured dry and loose as the plough left it, with plates 10 to 20 cm wide; its cohesion and
  friction, which they did not measure, are Wong's damp sandy loam's, 1.72 kPa and 29°). A car's wheel sinks 9 to 10
  cm, pressing it takes 0.32 to 0.33 of its load, and it holds 0.58 of the load as it shears.
- Moor (`ZONE_MOOR`): off the road where the zone is moor. Peat under a mat of roots (`PEAT`: the undrained peat of
  Sepang, Rahman et al., IIUM Engineering Journal 6 (2005), table 1, read in full: kp 224.38 kN/m³, mm 27.07 kN/m³,
  c 1.36 kPa, φ 23.78°), held up by Wong's law for muskeg, p = kp z + 4 mm z² / Dh, Dh = 4 A / perimeter (He et al.,
  J. Terramechanics 81 (2019), equations 25 and 26, read in full); `sinkage` solves it by halving, as it has no closed
  form. It is tropical peat, where a moor's is a blanket bog's: no measured set for a blanket bog was found. A wheel
  sinks 19 to 22 cm, pressing it takes 0.40 to 0.43 of its load, and it holds 0.47 of the load as it shears. The mat
  tearing past 10 cm is not followed.
- Fields and moor lie only on Earth's land where things grow, on a course not on snow (`softZones`), and only in the
  zones of stages that have them: the three of `STAGES`, the domes and the courses on a world's land have none, so the
  reference's off-road ground is as it was. `Car.ground` and the tyres' `grip` have up to six zones (`Zoned` in
  `stage.ts`: road, verge, off, the road past a change, field, moor); a tyre's grip in a field and on moor is its
  grass grip, under the soil's shear.
- The frost off a course on Mars: water frost 10 to 200 µm thick (Viking Lander 2 at 48° N: Svitek & Murray, JGR 95
  (1990) 1495, read in full), far thinner than a tread, so the ground off the road is Mars's soil, which a wheel sinks
  into as off any course there, and its verge is the gravel verge's layer. Phoenix, at 68° N, saw 30 cm of carbon
  dioxide frost only late in winter, near the cap (from a summary). It looks as before.

The rumble of a gamepad reads the new zones as off the road (`rumble.ts`); the replay records each wheel's zone as a
number of its own, as six do not fit the flags it had (`replay.ts`); the land is drawn as ploughed furrows in a field
and as tawny grass and heather over peat on moor (`textures.ts`, `stage-mesh.ts`: `softShares`).

On the pad at full throttle with the aids and no bumps, km/h at 30 s on Earth (before in brackets), the
four-wheel-drive car, rear-wheel, front-wheel and electric: on the snow verge 141 (86), spun at 48 (29), 77 (38), 159
(97), and the electric on LHS 1140 b 210 (101); on the gravel verge 207 (171), 197 (155), 194 (155), 201 (195); in
deep snow 52 (53), 3 (3), 3 (15), 64 (61), and the electric on LHS 1140 b 104 (85); in a field 113, 3, 4, 128; on
moor 35, 2, 2, 18. The two-wheel-drive cars are stuck in a field and on moor: their driven tyres grip about half the
weight at 0.58 and 0.47, less than the ground takes, 0.33 and 0.43. The front-wheel-drive car is stuck in deep snow
now: the snow holds it by 0.19 of its weight, and its front tyres grip 0.32 of their load.

With `node tools/drive.ts` on every course on Earth both ways, on LHS 1140 b and on Mars, the autopilot at 0.9 and the
driver with keys at 0.85, before and after: the autopilot within 0.3% in 85 of 92 races, never slower by more than
0.2%, and quicker by 8 to 9% in two on MILL RACE the other way, where it had been put back once (the front-wheel-drive
car 1.258 to 1.159, the four-wheel-drive 1.266 to 1.154); its resets 2 to none. On COL DESCENT it has a wheel on the
moor for 13 to 20 s of each race, cutting the insides of corners, and is as quick as it was. The driver with keys, who leaves the road, the same in 40 of
92, quicker in 27 and slower in 25; its resets 90 to 78. Most changed: on Earth the electric car on MILL RACE 3.067 of
the pace with 8 resets to 1.299 with 2 and on NORTH CUT 2.626 with 13 to 1.262 with one, and on LHS 1140 b's NORTH CUT
1.633 with one to 1.178 with none (the snow verge no longer holds it); the rear-wheel-drive car on NORTH CUT 1.641
with 2 resets to 2.435 with 8, the front-wheel-drive on NORTH CUT the other way 1.230 to 1.687 with 3, both stuck on
grass up slopes of 0.05 to 0.15 after leaving the gravel verge faster than it let them, and the four-wheel-drive car
on BASALT YARD 1.197 to 1.370, put back once for the spectators. On the three courses with fields and moor (COL
DESCENT, MILL RACE and SWITCHBACKS, both ways), 4 of the keys driver's 35 resets came with a wheel in a field, all on
MILL RACE the other way (the electric car and the front-wheel-drive car, which were put back 10 and 14 times there,
12 and 9 before); the fences stand before the fields.

The reference was recorded again: every race and run changed (all three stages have verges), but little: the autopilot
finishes north-cut on the same tick, frost-line one tick and ridge-road two ticks sooner. Frost-line's post run, from
30 m before the gate, no longer hit the post: through the verge's snow, which no longer held it by its speed, it came
too fast to turn onto it and passed 1.4 m off, so the run starts 25 m before the gate on all three (`test/record.ts`):
it hits at 16.1, 4.2 and 16.4 m/s. `BEST_VERSION` v24. Tests: `test/soil.test.ts` holds each layer's rut and strength to
Richmond's equations written out again; a car's wheels sinking to the rut of the snow verge, the deep snow and the
gravel verge, on Earth and LHS 1140 b; a car rolling in neutral there to the hold at the wheels that lead and the
plough (forward and backing); the muskeg law at rest to the integral written out again; a car at rest on the field
and the moor to the sinkage by its load; a car rolling in neutral through both to the compaction (from 8 m/s for 0.6
s, over which it stays above 1 m/s); a car standing in BASALT YARD's mud to its sinkage, and one rolling through it
losing what the mud's compaction takes over the same road with its mud taken away (6%); the frost off a course on
Mars as its soil; `test/zones.test.ts` that fields and moor lie where the zones and the fence put them. With a field
from 5 m, the mat's integral wrong, mud that does not sink or holds nothing or 10% more, the gravel shrinking by 25%,
the verge's snow 16 cm deep, deep snow off a course on Mars, a layer holding every wheel, or mud in the fields, a
test failed. `test/recommend.test.ts`'s steep wing on RIDGE ROAD no longer gets the keys driver put back (365.6 s,
no reset, where before it was put back at least once): it now holds that the car goes more than 3 m off the road (5.3 m) and is slower.

Not followed: grass in a wet winter, a field wet from rain (it was measured dry), the mat of the moor tearing, a
moor's ditches and pools, and a wheel's slip digging it deeper (in every ground here).

## Tyres and energy

The tyres' temperature: `vehicle.tyreHeat` (`TyreHeat` in `vehicle.ts`: `CLASSIC`, `FRONT_DRIVE` and `ELECTRIC`;
`RALLY_CAR` has none, so that the reference holds, as with its centre of pressure) makes each tread a part that heat
goes into (`wheel.tyreTemp`), cooled as the brakes are (`warm` in `physics.ts`: by the moving and the still air, and
by radiation, so in vacuum by radiation alone, and in Titan's thick air at 94 K hardly warming at all). The heat into
a tread is `slide` (half, chosen) of the work of its sliding, the tyre law's force against the patch's slip, and all
of the work of its rolling resistance; on soft ground the sliding is the ground's shearing and is left out, and the
heat that goes into the ground under the patch is left out. The numbers: 4 kg of rubber at 1.9 kJ/(kg K), 0.85 m² of
tread and sidewall at 70 W/(m² K) at 30 m/s and 5 still, emissivity 0.95 (rubber's heat capacity and emissivity; the
rest chosen). How a compound grips by its temperature (`TyreWindow`, one for each surface, `tyreShare`): all of its
grip between `warm` and `hot` kelvin above the air it is made for, less below in a straight line to `cold` of it at
the air's temperature, and less above to `least` at `limit` (tarmac: 30 K, 0.9, 90 K, 140 K, 0.8; gravel: 20 K, 0.95,
100 K, 150 K, 0.85; snow: 10 K, 0.97, 60 K, 110 K, 0.85; chosen from the temperatures that the tyres reached with the
window not yet in force). The compound is made for the world's air (`car.tyreBase`, the environment's temperature,
under a dome the dome's), as a team fits tyres for the cold or the heat as it sets the car up for the gravity;
`?setup=earth` keeps the world's compound. The tyres start a stage at the air's temperature, cold, and a reset keeps
their temperature. The battery: `ElectricVehicle.battery` (40 kWh, chosen: about a small electric car's), whose charge
(`car.charge`, J, which stays through a reset, as the parts do, for step 10) gives what a driving motor draws, its
work over its efficiency, and takes back what a braking one gives, its work times its efficiency (`drawn`, with the
same work as the motors' heat, `motorLoss`); below 10% of its capacity it lets the motors draw less, in a straight
line to none when empty (`batteryGive`), and above 95% it takes back less, to nothing when full (`batteryTake`): both
exactly 1 between, and the car starts each stage at 90% (all chosen). The sound follows both (`motorVoice`). The
HUD shows the coolest and the hottest tyre while they are cold (blue) or too hot, and the battery's share, and warns of tyres too hot
and of a low battery (`src/ui/heat.ts`). What was measured with the window not yet in force: the hottest tyre on Earth
rose 24 to 37 K above the air on tarmac and up to 139 K on gravel (the driver with keys on north-cut, sliding most);
in the Moon's vacuum 10 to 17 K above its 330 K; on Mars up to 58 K; on Titan 1 to 2 K; on LHS 1140 b, under 1.87 g,
up to 129 K. A stage takes 0.3 to 1.1 kWh from the battery on the Moon and Titan, 0.7 to 2.2 kWh on Mars, 1.7 to 7.6
kWh on Earth and up to 13 kWh on LHS 1140 b (col-descent). The driver with keys, at its share of a pace that counts on
warm tyres, loses on cold ones at the start, most on tarmac. A compound's window scaled by the gravity (`warm`, `hot`
and `limit`, which `setUpFor` now scales as it scales the rest; chosen: a compound made for the heat that the car's
load puts into its tyres there) gives a cold start on the Moon and Titan at most one reset. The driver with keys at
0.85, from cold, on each world's land, on north-cut, frost-line and ridge-road: on the Moon 1, 1 and 0 resets (with
Earth's compound 2, 0 and 1; the tyres never reached its window), on Titan 0, 0 and 1 (2, 1 and 0; in Titan's cold
thick air they reach neither window). `test/worlds.test.ts`'s run on the Moon now starts cold, and
`test/tyre-heat.test.ts` holds the scaling and a cold start on Mars's north-cut (on Titan's until 2026-12-15, when
Titan's tyres became springs, which have no window: The tyres' wear, A tyre made for each world). Earth is unchanged (the reference
is). Over all courses on the four other worlds the autopilot's races are within 0.01 of the pace but for mill-race on
Mars and Titan, where it now stops off the road once and is put back (1.17 and 1.16 of the pace): the autopilot
already left mill-race there with Earth's compound (by 4.2 m beyond the edge on Mars and 3.2 m on the Moon, at s 255,
and on Mars again by 1.4 m at s 1130, in the right-hander at 1044 to 1114; by 0.9 m on Titan at s 1139), and came
back; with the new compound, which grips a few per cent more, it came back too far and stopped in the soil. Looked at:
the first excursion is at the end of mill-race's long left-hander (145 to 250 m, 123 m across), where the pace slows
the car for the right-hander at 269 m; the car drifts out without sliding, on a steady lock that the autopilot does
not add to, and it is the air, not the gravity, that holds it in: on Titan it drifts out by 2.0 m with its thick air
and by 7.3 m without it, on the Moon by 5.8 m, and by 5.3 m with Earth's air. Where no drag slows the car, its motors
do, in the corner; the autopilot steers at a point ahead with no correction for how far off the line it is. Its line
where there is little air is a limit to look at; the tests' autopilot (`test/support.ts`) now presses R after four
seconds of going nowhere, as the driver with keys does, so that `tools/drive.ts` counts such a stop as a reset and not
as an hour at a standstill. On the mountain stage from 15% of its charge, the electric car with its motors taking back
gets down in 524 s, and with motors that take back nothing in 541 s, with less left; from 90% the car that takes back
nothing is quicker (502 s against 512 s), with its brakes at 582 °C against 395 °C. The pace knows neither.
`test/tyre-heat.test.ts` holds that the heat into the tyres is the energy the car loses at their patches (sliding on
locked wheels to 0.5%, rolling to 1%), cooling by radiation alone in vacuum (to 1e-6), Titan's tyres within 3 K of its
air, the window and that the compound is made for the world's air, that the battery's charge and the motors' heat
close (to 1e-9, driving and braking), the battery's shares, that an empty battery moves nothing and a full one takes
back nothing, and the mountain stage from a low charge. The pad (`test/pad.ts`) keeps every car's tyres at their law,
as warm tyres.

## The tyres' wear (BA, 2026-12-15)

A tread wears by the work of its sliding over the ground, as rubber wears by the energy that its friction gives up
(Schallamach's and Grosch's energy law of abrasion, which a review of 2025, arXiv 2503.19494, discusses; read through a
search summary, not in full: it doubts that the law holds in general, as Grosch saw the rate grow faster than the energy
where the rubber heats). `Vehicle.wear` (`TyreWear`): `life`, the work that wears a tread from new to its wear bars,
and `lost`, the share of its grip that a tread so worn has lost on the surface that the tyre is made for: a tread worn
the share t of the way has lost `lost · t²` of it (chosen: little until the tread is low; tarmac 0.05, gravel 0.15,
snow 0.25, as a dry tarmac tyre loses little and a gravel tyre's blocks and a snow tyre's sipes and studs bite less as
they wear; all chosen). The work is the one that heats the tread (`physics.ts`: the tyre's force against the patch's
slip), all of it, and none on soft ground, where the ground shears and not the tread. `Parts.tread` holds each
tread's wear, so a reset keeps it, as it keeps a flat, and a rally carries it from stage to stage; a new set at each
loop's tyres has new treads, and the spare that goes on in place of a flat is new.

`life` is 33 MJ (`WEAR_LIFE`): with it the driver with keys at 0.85 on Earth's three gravel courses (14.2 km), in the
electric car, wears its most worn tread 0.43 × 10⁹ / 3.3 × 10⁷ = 13% of the way, so to its bars in about 110 km of
stages. That is chosen against what tyre makers say: Michelin's engineer at Rally GB told of 68 stage miles (109 km) in
a day without a change of tyres (evo), and Pirelli has its gravel tyres keep their grip through stages of up to 50 km
(both through a search summary; no figure of the kilometres a set lasts, nor of a tread's depth, was found). It is
about 0.08 mm³ of rubber for each joule, if a tread is 3 kg of rubber at 1.15 g/cm³ (both chosen), which is within
what is told of the abradability of tread rubber on rough ground. Under less gravity the load and so the work are
less, and a tread wears less for each kilometre; `setUpFor` leaves `life` as it is.

The four-wheel-drive car does not wear, as it does not heat its tyres: `RALLY_CAR` has no `wear`, so that the
reference holds. Within one stage the wear takes little. `tools/drive.ts` on every world before and after (2026-12-15,
every car offered, both drivers): the most worn tread after a stage is up to 6.3% of the way on Earth, 9.7% on LHS 1140
b (the fan car, at 1.87 g), 1.4% on Mars, 0.7% on Titan and 0.6% on the Moon; the time's median, car by car, within
0.1% of what it was. At 13% worn a gravel tyre has lost 0.3% of its grip. The driver with keys changed by more on some
stages, and in the Mars rover it left RIDGE ROAD 27 times where it had left it none: a hit at 1908 m flattened both
front tyres, and the car, damaged to the full, left the road again and again. Such a run was there before the wear too
(the electric car on Earth's NORTH CUT, 12 times with 76 hits), and which stage has one moves with the last bits. Over a rally's loop, a few stages, it is a few hundredths of the grip at
most; a set of tyres lasts a loop, as on Earth. The pace counts on new tyres. The HUD shows the most worn tread once it
is a quarter worn (`WORN_SHOWN`, chosen: a gravel tyre has lost a hundredth of its grip there), red from three
quarters; the rally's tyres screen says how worn the last set's most worn tread was. `tools/drive.ts` prints the most
worn tread and the stage's length. `test/wear.test.ts` holds that a car stopped on locked wheels, with no air and no
rolling resistance, wears its four treads by its motion's energy over their life (within 2%), that a tread worn to its
bars slows a car on locked wheels by its surface's `lost` less and a half worn one by a quarter of it, that the
four-wheel-drive car does not wear, and when the HUD shows it; `test/rally.test.ts`, that a loop carries the treads
from its first stage to its second, that a new set has new treads and that the spare is new. With a tread that wears
by half its sliding work, a grip lost in a straight line and not as the square, or a new set that keeps the old
treads, a test failed. Not done: a worn tread in the rain, where its depth matters most; a tread that wears on soft ground.

### A tyre made for each world

As the user chose on 2026-12-14 (BA): a tyre of its own on each world, which looks made of what it is. A world's tyres
are made for its coldest hour, as their compound is made for its air (`tyreBase`), and under a dome for the dome's air,
which has no hours of its own (`underDome` leaves them out now). `tyreMaterialOf(env)` in `vehicle.ts`: rubber where
the coldest hour is 30 K or more above natural rubber's glass transition, about −65 °C (208 K); rubber for the cold,
mostly polybutadiene, 30 K above its transition, about −105 °C (168 K); and below that a spring tyre (both
transitions from patents for tread compounds, read through a search summary; the 30 K chosen, as a winter tyre works
some 30 K above its tread's transition, from memory). So rubber on Earth and LHS 1140 b (267 K) and under every dome,
rubber for the cold on Mars (203 K at night), and springs on the Moon (80 K at night) and Titan (94 K). A spring tyre
is woven springs of a superelastic alloy, as NASA Glenn's, which came from the Apollo Lunar Roving Vehicle's wheel of
woven wire with treads of titanium in chevrons (the Smithsonian's page of that wheel and NASA's of its superelastic
tyre, both through a search summary). NASA's alloy, nickel and titanium, is superelastic by the Moon's day and not at
its night nor on Titan: one made for those does not exist yet, which the rules allow.

What each does: rubber and rubber for the cold grip by their temperature (`TyreWindow`), and a spring tyre does not, so
it grips as well cold (`car.tyreWindow` is none for it), on the Moon and Titan, where the tyres started each stage cold
and on Titan never warmed. Its treads of titanium wear a tenth as fast (chosen: no figure was found). Its grip is
rubber's otherwise: NASA says its tyre grips at least as well as a pneumatic one, without a figure; the reports on the
Roving Vehicle's wheel that the search named (Boeing's, the Waterways Experiment Station's of 1971) measure its pull in
soil, which the soil sets here (`soil.ts`), and were not opened; and no figure of a spring tyre on a sealed road was
found, so on every world a tyre grips a surface as much as before (a decision for the
user). Rubber for the cold wears and grips as rubber (chosen). Drawn: a spring tyre's tread is its own texture
(`L.SPRING`, `textures.ts`), two sets of wires woven on the diagonal and chevrons over them, on the car and its ghost;
rubber's is the rubber tread. `tools/drive.ts` on the Moon and Titan before and after (2026-12-15, every car
offered, both drivers): the cars in the open, on springs, 0.03 to 0.3% quicker (the time's median, car by car), as
their tyres no longer start cold; the driver with keys left the road on Titan twice in the electric car where it left
it 7 times, and 4 times in the Titan rover where 7, and on the Moon 6, 4 and 2 times in the electric car, the fan car
and the Moon rover where 5, 4 and 1; the cars under the domes, on rubber, as before. `test/wear.test.ts` holds the law of the materials, written again, on
every world and hour, under the domes and on a world of the driver's own at 50 K; that a spring tyre has no window and
its treads wear a tenth as fast, by a stop's energy; and that the wheel is drawn with the spring's layer.

## Heat of the brakes and the motors

Heat, as the user asked on 2026-12-07. `Environment.temperature` (K) is the air's, or with no air that of what a
part sees: Earth 288, the Moon 330 (by day: half the 390 K ground, half the black sky), Mars 250, Titan 94, LHS 1140
b 250 (an assumption); `underDome(world)` keeps its air at `DOME_TEMPERATURE` (293 K). Each brake disc
(`brakeHeatF`, `brakeHeatR`) and each electric motor (`heat`, `efficiency`) is a `Thermal` (`vehicle.ts`) with `cap`
(J/K), `hA` (forced convection in air of 1.2 kg/m³ at 30 m/s, scaled by (ρv)^0.8), `still` (natural convection,
scaled by √ρ·g^¼), `eA` (radiation against the world's temperature), and `hot`, `limit` and `least` (`hotShare` in
`physics.ts`: exactly 1 up to `hot`, falling in a straight line to `least` at `limit`). A brake takes in the work of
its friction; a motor (1/η − 1) of the power it drives with and (1 − η) of the power it takes back. There is no
engine heat. `setUpFor` leaves the heat parts as they are. Pads fade from 923 K to 0.6 of their torque at 1073 K
(the pedal, the handbrake and the start-line hold); a motor's inverter holds back its current, driving and
regenerating, from 423 K to nothing at 453 K (windings of class H; the motor and its coolant are one temperature).
The Doc gives the law of cooling (convection by density to the power 0.8, then radiation alone in vacuum), not these
limits. The state is `wheel.brakeTemp` and `car.motorTemp` (`[front, rear]`, the world's temperature in a combustion
car); a reset keeps it. The tyres are a `Thermal` of the same kind with a grip window in place of `hotShare` (the
plan's step 7). Measured on 2026-12-07 (the autopilot at 0.9 and the driver with keys at 0.85, whole races, each car
set up for the world): no brake came near fading and no motor near being held back. The hottest brake: 325 °C on
ridge-road on Earth (the electric car), 177 °C on the Moon in vacuum, 247 °C on Mars, −167 °C on Titan, 62 °C under
the Moon's dome; the hottest motor 75 °C. With no air the brakes cool only by radiation, but a car under a low
gravity is slower by the square root of the gravity, and each stop has much less to lose; a car set up for Earth
hardly warms its brakes on the Moon, because its engine or its motors brake it. Why no brake fades on these stages,
measured on 2026-12-07: they do not ask for it. They are nearly flat (north-cut falls 70 m in all, at most 19 m in a
kilometre; ridge-road 41 m and 8 m) and slower than a real stage (the autopilot at 0.9 on Earth: top speeds of 120
to 147 km/h, means of 65 to 78 km/h, the largest slowing 16 to 22 m/s, one of more than 10 m/s every 12 to 23 s).
The model can fade: on the flat pad with the road's grip under every wheel, a full stop from 45 to 15 m/s every 10
to 13 s takes the front discs to 574 °C (`RALLY_CAR`), 586 °C (`CLASSIC`) and 637 °C (`ELECTRIC`) in four minutes,
just short of the 650 °C where the pads fade; on gravel 424 °C. A disc has one temperature, so the face that the
pads touch, hotter than the mean in a hard stop, is not modelled, and every car has the same discs on every surface
(about 300 mm, a gravel rally car's; on tarmac rally cars fit 370 mm discs). `test/heat.test.ts` holds Newton
cooling, cooling by (ρv)^0.8, radiation alone as 1/T³, brake heat as the energy of motion lost, a motor's loss by
its efficiency, the fade, the derating and the page's reading of them; 25 of 25 errors put in on purpose failed a
test.

### Motors that cool standing (2026-12-20)

As the user asked ("change the game so a car whose motors are too hot to drive can cool down while it stands still"),
after the run in `portals.md` in which the high-gravity car stood on ICE COAST with its radiator holed to 0.98 and its
motors at 174 °C, put back 156 times. A car that stood cooled its motors by still air and radiation alone, and the
hole took its share of the still air too: from the windings' limit (180 °C, where they give no current) a car took
4.3 minutes standing on Earth to give half its current again and 9.1 to give all of it, with the radiator whole; 14
and 31 minutes with it holed to 0.98.

- The radiator has an electric fan and the coolant an electric pump, as a road car's have (`RADIATOR_FAN_AIR`,
  `RADIATOR_FAN_ON` in `physics.ts`): while a motor is warmer than 60 °C (chosen) and the car slower than 10 m/s, the
  air comes through the radiator as it would at 10 m/s, in the air of the world. That speed is from Verus
  Engineering's note on radiator fans, read through a search's summary: a car needs its fan up to about 20 to 30 mph,
  where the air of its speed takes over (10 m/s is 22 mph). One fan for both motors: either warm motor runs it. In
  vacuum it blows nothing, and on Mars little. What the fan and the pump draw from the battery is left out.
- A motor's `hA` is the radiator's, and its `still` and `eA` are its housing's, in still air and radiating: a hole
  in the radiator takes its share of the radiator's air only. The numbers are as they were (all chosen).

Standing, from the windings' limit to half the current / all of it (the electric car held on the first course; the
cars made for one world have the same motors' heat; before, the old law integrated; after, the car stepped):

| world | whole, before | whole, after | holed 0.5, after | holed 0.98, before | holed 0.98, after |
| --- | --- | --- | --- | --- | --- |
| Earth | 4.3 / 9.1 min | 37 / 79 s | 65 / 137 s | 14 / 31 min | 3.8 / 8.1 min |
| Titan | 1.8 / 3.7 min | 6 / 11 s | 11 / 22 s | 11 / 23 min | 1.3 / 2.7 min |
| LHS 1140 b | 3.4 / 7.1 min | 31 / 65 s | 54 / 113 s | 13 / 28 min | 3.0 / 6.4 min |
| Mars | 10.5 / 22.6 min | 6.3 / 13.3 min | 7.9 / 16.8 min | 13 / 29 min | 10.4 / 22.3 min |
| Moon | 17 / 39 min | as before | as before | as before | as before |

Whole races (`tools/drive.ts`, every electric car offered on each of the five worlds, the autopilot at 0.9 and the
driver with keys at 0.85): 246 of 248 went the same to the last bit; the other two, each with its radiator holed by a
crash, had a motor 1 °C cooler at its hottest, in the same time. No motor of a car that hits nothing came near being
held back but on the Moon, where in vacuum nothing here changes (the electric car to 152 °C on COL DESCENT with keys).
WORLD LINE: see `portals.md`.

The HUD: a car that has stood stuck on the road (within 0.8 m of its edge, `STUCK_EDGE` in `race.ts`) while a motor is
held back by its heat is told "The motors are too hot: wait for them to cool", not to press R: a reset keeps their
heat and costs 10 s (`warningOf` in `src/ui/hud.ts`). Off the road the reset is still what helps.

`test/heat.test.ts` holds Newton's law for the motors standing with the fan, the radiator whole and holed, in
Earth's air and Titan's, below and just above the fan's temperature, with one motor hot and the other cool; moving
slower and faster than the fan's air; radiation alone in vacuum; and that on Earth the motors give half their current
again within a minute and all of it within two. `test/hud.test.ts` holds the warning. 15 of 15 errors put in on
purpose failed a test (three only once tests for the fan's temperature and for one motor hot were added).

Not done (the Moon and Mars, and the high-gravity car's motors, were done later that day: below): the windings are one
with the motor and its coolant (`WINDINGS`): a real motor's windings come down to its coolant's temperature far
sooner than the whole cools. The test's driver with keys still presses R when it has gone nowhere for four seconds
(`test/support.ts`), where a player is now told to wait.

### A panel that faces the sky, and the motors of the cars made for one world (2026-12-20)

As the user asked next ("Fix high-gravity car radiator slow cooling. Can we create a Moon/Mars specific radiator that
would actually help?").

The cars made for one world (`madeFor` in `vehicle.ts`) had the electric car's motors as parts that heat goes into,
whatever their power, where the electric and the fan car, set up for each world, have them sized by their power
(`withDrive`: 304 J/K of the rear motor's for each kW of its power on every world). The high-gravity car's 625 kW
had a third of that, 107 J/K per kW, and heated 2.8 times as fast; the Mars rover's 34 kW had 1961, the Titan
rover's 11 kW 5955 and the Moon rover's 9 kW 7237. Now `madeFor` sizes them as `withDrive` does (`sizedHeat`). As
all of a motor's numbers for heat go up or down together, the times to cool standing stay as they were (on LHS 1140
b 65 s, and 6.4 minutes with the radiator holed to 0.98): what changes is how fast the motors heat as they drive.

A radiator for a world whose air cannot carry the motors' heat (`SKY_PANEL`, `skyPanelOf`, `skyIn` in `vehicle.ts`):
a panel on the car that faces the sky, which the motors' coolant goes through on a loop of its own while a motor is
warmer than 60 °C (as the radiator's fan runs), and which gives off their heat as light to the sky, as a spacecraft's
radiator does. It is fitted as each world's tyres are, to every electric car on a world whose air is thinner than
0.12 kg/m³ (chosen, a tenth of Earth's): on the Moon and Mars, and on a world of the driver's own with air that thin,
not under the domes. Each motor's share of it gives off, W, its area times 0.8 σ T⁴ less what it takes in: the sky's
light, as from a black body at the air's temperature where there is air (Mars) and none where there is not (the
Moon: the black sky's 3 K left out), and 0.08 of its star's light at the hour's height (`Environment.star`,
`STAR_UP`: 51° by day, 7° low, none at night, as the picture has them); the loop shuts where it would take in more.
- Its coating is an optical solar reflector's, silver behind glass: emittance 0.8 and solar absorptance 0.08 (the
  typical values of a patent for one, through a search's summary). The Lunar Roving Vehicle's radiators took in
  about 7% of the sunlight, under dust covers that were opened between the drives (Creel, TFAWS 2006, through a
  search's summary). Each world's star: the Sun's 1361 W/m² at 1 AU (the IAU's nominal value) on Earth and the Moon,
  Mars's mean 590 (NASA TM-103623, Appelbaum and Flood), Titan's 15 (Saturn's mean), LHS 1140 b's 0.43 of Earth's.
  For Mars's sky no figure was found (Perseverance measured less of its light than the models give), so it is
  taken at the air's temperature, which is more than it gives.
- Its size goes with each motor's power: it gives off what the motor loses at half its power (chosen: about what a
  motor gives for long, against its peak) with the coolant at 120 °C (chosen: under the 150 °C where the motors are
  held back), by day on Mars, where it does less than on the Moon. The electric and the fan car have 0.64 m² on the
  Moon (14.8 kW set up there) and 2.22 m² on Mars (51 kW), the Moon rover 0.40 and the Mars rover 1.48.
- A hole in the radiator does not drain it, and nothing hurts it. The dust that settles on it, what Mars's thin air
  takes from it and its drag there are not there. Its mass and its picture: below.

Standing from the windings' limit (180 °C), the cars as the page sets them up, the radiator whole or holed to 0.98: to
half their current / to all of it.

| world | before | now, by day | now, at night |
| --- | --- | --- | --- |
| Moon | 17 / 39 min | 58 s / 2.1 min | 55 / 117 s |
| Mars | 6.3 / 13.3 min (holed: 10.4 / 22.3 min) | 57 s / 2.0 min (holed: 60 s / 2.2 min) | 52 / 111 s (holed: 56 / 120 s) |

Whole races (`tools/drive.ts`, every electric car offered on each of the five worlds, both drivers, against the runs
of the morning's change): all 248 in the same time; 148 the same to the last bit; in 100 only the motors' heat
differed. The hottest motor: the electric and the fan car on the Moon 78 °C where it was 151 and 152 (COL DESCENT,
the driver with keys, where they had begun to be held back); the Moon rover 86 °C where it was 62, the Mars rover 39
where it was 23, the Titan rover 47 where it was 21 (now as small as their power); the high-gravity car 28 °C where
it was 42. On Mars the other cars never warm their motors to 60 °C, so the panel does nothing there in a race that
hurts nothing. WORLD LINE: `portals.md`.

`test/heat.test.ts` holds where the panel is fitted and its area, written out again; for the Moon by day and with
the sun low, and Mars by day and at night, the closed form of a body that gives off k (T⁴ − b⁴), the radiator whole
and holed, with the panel alone; that the loop shuts below 60 °C; that on the Moon and Mars, standing, the electric car
as set up gives half its current within a minute and a half and all of it within three; and that each car made for
one world has its motors' heat by their power. 18 of 18 errors put in on purpose failed a test.

#### Its mass, its size on the roof and its picture (2026-12-20)

As the user asked ("Yes, do that", to drawing the panel on the car and giving it its mass). The panel is now a part of
the vehicle (`SkyPanel`, `withSkyPanel` in `vehicle.ts`), fitted where the car is made for a world as its kit is
(`choice.ts`: `resolve`, for the car and its rivals' alike, set up or not; the menu's car card and the setup's table;
`tools/drive.ts`), and `makeCar` takes its areas from it: a vehicle that is not fitted with one has none.
- Its mass: 6 kg a square metre with its frame, its lines and its posts (chosen between Space Station Freedom's
  pumped loop for its solar arrays, 7.8 kg/m², SAE 932151, and a panel of heat pipes, 3.1 to 3.3 kg/m², a NASA
  report: both through a search's summary). A plate 0.95 m over the centre of mass, over it, in the moments of
  inertia; where it raises the centre of mass (1 cm on Mars) and how far the springs settle under it are left out,
  as the kit's are. The electric car carries 3.8 kg of it on the Moon and 13 kg on Mars.
- Its size: as much as each motor's power asks, square while it is narrower than 1.5 m, and at most 2.5 m² in all, 1.5
  by 1.67 m (chosen: what the roof carries, as it is drawn). Every car set up for its world, as the setup's Motors
  has it, fits but the electric and the fan car on Mars with twice or four times their power (4.4, 8.9 m² asked) and
  on the Moon with four times (2.56); the Mars rover with twice or four times (3.0, 5.9). A car not set up for the
  world keeps Earth's 220 kW, which asks 9.5 m², where the change before this one gave it all that.
- Its picture (`render/car-body.ts`: `skyPanel`): tiles of about 20 cm, silver behind glass as an optical solar
  reflector's, in a dark frame on four posts, 1.45 m from the ground over a closed car's roof, its middle over the
  roof's or as far forward as what stands behind it asks (the Mars rover's camera mast), and over the cage of the
  open Moon rover. The tiles face up; seen from the driver's seat it is under the roof. Seen in headless Chrome on the
  graphics card at the start of NORTH CUT: the electric car on the Moon (0.8 m square) and Mars (1.49 m) from the
  chase camera and the side, the Mars rover, the Moon rover (its dish behind hides some of it) and the cockpit on
  Mars. Not on a weak graphics card, Safari or a phone.

Standing from the windings' limit, by day, the radiator whole (holed to 0.98 the same on the Moon and some 15% longer
on Mars): to half their current / to all of it.

| car | Moon | Mars |
| --- | --- | --- |
| set up for the world (all three cars, as before) | 58 s / 2.1 min | 57 s / 2.0 min |
| not set up, 220 kW, 2.5 m² of the 9.5 asked | 3.2 / 7.0 min (no panel: 17 / 39 min) | 2.5 / 5.5 min (no panel: 6.3 / 13.3 min) |
| set up, four times the power, 2.5 m² | 60 s / 2.1 min | 2.4 / 5.2 min |

Whole races (`tools/drive.ts`, the electric car, the fan car and the world's rover on the Moon and Mars, set up and
not, both drivers, nine courses: 216, against the change before): with the autopilot, on the Moon 47 of 54 in the
same time and the sum of their times the same to the second; on Mars 18 of 54, the median 0.2 s slower and the sum
21 s more over 23038 s. The driver with keys goes otherwise in many runs as a few kilograms move where it lands and
resets, both ways (the sum 1.2% less over all four). The hottest motor: the same in every group, 75 °C with the
autopilot and 86 °C with keys; a car not set up on the Moon 64 °C where it was 60.

`test/heat.test.ts` holds its areas, the roof's limit and its share between the motors, its mass and its moments of
inertia as a plate's, written out again, and that every electric car offered on the Moon and Mars has it, and its
rivals' car too, and none under the domes or elsewhere; `test/car-body.test.ts` that its tiles cover 80 to 100% of its
area, face up, on every car that has one and on no other, and that it keeps within the hull and off the brake lamps;
`test/menu.test.ts` that the car card and the setup's table give the mass with it. 15 of 15 errors put in on purpose
failed a test.

## Cold and the hours

Cold and the hours, as the user asked on 2026-12-08 ("With heat simulation, can cold and heating from star also affect
performance", then "Implement 1-3" of what was offered: the battery's temperature, the temperature by hour, and a
temperature of the driver's own).

The battery's pack (`BatteryHeat`, `PACK` in `vehicle.ts`; `Car.packTemp`, `packGive`, `packTake` in `physics.ts`):
a thermal part as the brakes are (`cap` 250 kJ/K, an insulated case), warmed by 3% of the power through it either
way (not taken from the charge, which is counted where the motors draw it: chosen, so that Earth by day is as it
was) and by a 5 kW heater from the charge while it is below 15 °C. It starts a stage at the world's temperature
within what it is held at while the car stands, −10 to 40 °C (`packStart`); a rally carries it from stage to stage
within that (`Carried.pack`), and a reset keeps it. Cold cells give the motors less current (all from 10 °C, 2/3 at
−10 °C, none at −50 °C) and take back less (all from 15 °C, 1/6 at −10 °C, none at −15 °C); above 45 °C both fall,
to nothing at 60 °C. All chosen from what is commonly said of electric cars, none from a measured cell. The pace
takes the share that the pack gives as it starts (`packPace`, as it takes an engine's `breath`), so the rivals and
the autopilot's target are slower with it (in a rally the pace takes the standing share on every stage, though the
pack that is carried is warmer: the driver gains a little on the rivals there). The HUD shows the pack's
temperature after the charge, blue while it is cold and orange when too hot, and the driver is warned only of a hot
one. No radiator for the pack in a stage, and no engine heat: a car with an engine feels the temperature only in how
its brakes and tyres cool.

Measured (the autopilot at 0.9; `node tools/drive.ts`, which now prints the time, the pack from start to end and the
least it gave; `--pack none` drives the car as it was): on Mars, Titan and LHS 1140 b the pack starts at −10 °C and
ends a stage at −3 to 8 °C; times are within −2.3% to +1.6% of before (the pace is slower too, and little of a stage
is set by power under a low gravity), top speeds 2 to 9% lower, and the brakes hotter for the lost regeneration (LHS
1140 b north-cut 158 to 334 °C, col-descent 674 to 699 °C, past the fade as before). On the flat with no air the
cold car gains two thirds of the energy of motion that the warm one gains (`test/pack.test.ts`). The Moon by day
holds 40 °C and gives all; in Titan's air the case loses less than the heater gives.

The hours (`Environment.hours`, `inConditions`, `notOffered`, `offered`): a low sun and a night on every world that
turns under its star, each with its temperature: Earth 283 and 278 K (chosen), the Moon 194 and 80 K (what a part
sees, half ground and half sky, with the ground at 95 K before sunrise, Diviner, and at 230 K under a sun 7° up, in
balance with it), Mars 210 and 203 K (Curiosity's REMS: 0 °C by day to −70 °C at night; the morning chosen), Titan 94
K at every hour. LHS 1140 b has one hour (it keeps one face to its star) and a dome none. The weather stays Earth's as
it is. Of a weather and an hour asked for, each is offered by itself (`offered`): a night stays a night where it
cannot rain. Rain and fog leave the temperature. The night's light (`Place.night` in `light.ts`): Earth's full moon as
it was; the Moon's is the full Earth, 45 full moons from a disc 3.67 times as wide ("Earthshine as an illumination
source at the Moon", arXiv:1904.00236, gives 43 to 55 times, of power, not weighed by the eye; read as a search's
summary); Mars has the stars, 0.0002 lux, and Titan a tenth of that through its haze (chosen), neither with a disc, so
there the lamps are all the light. Looked at in headless Chrome: the Moon and Mars at night and with a low sun, Titan
with a low sun (on the Moon a low sun burns out what faces it, as the exposure is the level ground's).

A temperature of the driver's own (`?temperature`, K, 50 to 400, `OWN_TEMPERATURE`; the third row of the planet's
screen, in °C; `ownWorld`'s fourth argument, id `earth-t250`): the day's; the other hours keep their share of it
(`hours` scaled). Under a dome the air is the dome's 20 °C, also on an Earth with a temperature of its own
(`underDome`). The world's line in the panel shows the temperature now. Measured on Earth (electric and
four-wheel-drive, four stages each at 50, 263, 273, 330, 350 and 400 K): all finish with no reset; at 400 K the
motors reach 144 °C (held back from 150 °C) and the pack 46 °C, giving 0.93 at the end of col-descent. The corners,
in the electric car on every course: LHS 1140 b at 400 K (the motors to 157 °C and held back, the pack to 50 °C,
giving 0.66 at the end of col-descent, the brakes to 756 °C) and Titan at 50 K in air four times as thick, under its
own gravity and under 25 m/s² (the heater holds the pack at −9 to −11 °C): all finish with no reset. Limits: the
swing between the hours is the home world's whatever air the driver gives it (an Earth with no air keeps Earth's
mild night); the tyres' compound is made for the world's temperature, so cold costs them nothing; nothing freezes,
melts or boils with the temperature (the snow, the land and the air's density stay).

Tests: `test/pack.test.ts` (7), `test/conditions.test.ts` (the hours of every world, `offered`),
`test/conditions-light.test.ts` (finite light on every world at every hour, the Moon's earthlight),
`test/own.test.ts` (the own temperature, the dome, the address, the planet's rows). Two tests of
`test/worlds.test.ts` held the pace to the gravity alone: they now take the pack at Earth's temperature for that,
and hold the cold pace within 3% of it.

## A car whose numbers went wrong was put back for ever

Found on 2026-12-08 while measuring setups: `node tools/drive.ts --world earth --cars electric --stages mill-race
--drivers keys --ride -2` never finished. At 5431 m the car left the road where the land falls 6 m to the stream and
slid down the bank with its rear wheels on it. The ground under them was far inside their travel, and the bump stop's
force has no limit: they threw the car 54 m/s up, tumbling at 13 rad/s. In 5.9 s in the air the spin grew until the
terms w × Iw of Euler's equations overflowed, and the car's numbers were NaN. The race put the car back; but a reset
keeps the heat and the charge, which were NaN, so the first step after it made everything NaN again: 167,580 resets in
200,000 ticks.

Fixed: `placeCar` puts back every number of the car that is not finite, wherever it is, as `makeCar` makes it (the
world's temperature, a stage's starting charge, a whole part), and leaves every finite one. A reset still costs time
and mends nothing of a car whose numbers are finite, so no run that finished before drives differently: the reference
is unchanged, and this alone left the best times' version as it was. The command above then finished in 585.1 s with
7 resets.
`test/reset.test.ts` holds it.

## A spin that fed itself

Why the spin of the car above grew: the body's own spin turns its angular momentum about the centre of mass in the
car's axes and does nothing else; the momentum keeps its size and the energy of turning stays. The substep, along a
straight line, makes the momentum's square grow by g = (dt |L × w| / |L|)² of it, and the energy with it, and g grows
with the spin. On the ground the tyres and the body take out far more. In the air nothing does, and the spin feeds
itself: from the same state at the launch, with a substep ten times smaller, it stayed between 11 and 15 rad/s. In no
air and no gravity a car tumbling at 13 rad/s went to NaN after 15 s, and one at 5.4 rad/s gained 58% of its momentum
in 30 s.

The fix (`SPIN_GAIN`, in `carSub`), on `main` since 2026-12-08 as the user asked: where g is more than 1e-4, the
substep takes the spin by the implicit midpoint rule, which keeps the momentum's size and the energy (it keeps every
quadratic invariant: Hairer, Lubich and Wanner, Geometric Numerical Integration, from memory): the torques' impulse,
then a Cayley rotation by the mean spin, taken again until it stops moving (6 to 12 times). Elsewhere the substep is
the old one, to the last bit. 1e-4 is chosen: the reference reaches 7.9e-5 (on the ground) and is unchanged; the
accuracy test's 0.2% in half a second is about 3e-5 a substep. Below it the old error of the first order is left, and
no longer feeds itself: a tumble that turns slowly enough for the old substep still gains 8 to 11% of its momentum
in 30 s, where before it gained 58 to 280% or went to NaN. The command above now finishes in 594.3 s with 5 resets
(585.1 s with 7 with the reset's mending alone): the midpoint first acts at 3092 m, in a crash with the body on the
ground, and from there the race goes another way.

`test/tumble.test.ts`: tumbles of 30 s in no air and no gravity keep the momentum's size and the energy to 1e-9
where every substep is the midpoint's, and never gain more than 1e-4 of the square a substep; a fast tumble with the
wheels rolling, on the throttle and on the brake, keeps the angular momentum of the car with its wheels and rotors to
an error of the first order. With `SPIN_GAIN` at 1e9, so that the midpoint is never taken, it fails.

What it changes: the reference is unchanged. A crash in which the body tumbles fast goes another way from there, so
the best times' version is raised to v6 (`best.ts`): the best times and ghosts kept before it are dropped at the next
visit after it is published. Postponed, by the user on 2026-12-08: measuring how many races it changes (every car on
every course each way with both drivers on the five worlds, before and after, by a digest of the car after every
tick), which would say whether the version needed raising at all.

Not done: the midpoint in every substep, which would take out the error of the first order that is left; it is a
change of the driving of its own. The bump stop had no limit, so a wheel whose ground was far inside its travel, as on
a bank that a car slides down sideways, pushed with all of it: that threw the car. Since 2026-12-10 a wheel is pressed
in no further than its top (see "A wheel that met the ground far off"); the race above no longer comes to that bank
the same way, so whether that was what threw it there is not known.

## A wheel that met the ground far off

Found on 2026-12-10, while trying the hits of the testing mode (`docs/notes/testing.md`): `node tools/drive.ts --cars
electric --stages col-descent --weather rain --drivers keys --keys 1.15` reached 782.5 m/s and a tyre at 12,611 °C, on
the commit before the testing tools too. Its trace (`--trace`) put it at one tick, 9170 m along: the car was on its
side in the air, 15 to 18 m over the mountainside below the road, tumbling at 11 rad/s with its up axis 79° from
upright. A wheel is looked for only while that axis is less than 75.5° from upright (`uy > 0.25`). In the second
substep it came within that, and each wheel was looked for: the line down the car's up axis from the wheel's top was
taken down to the height of the ground straight below it (18 m down, which, the line leaning so far, was 67 m along
it and 65 m across), the ground was read there, where the mountainside stood higher than the wheel, and the wheel was
taken to meet the ground where the line came down to that height: 25 m into it. The bump stop's 170 kN/m did the
rest: 2.3 to 5.7 MN on each wheel for 1/240 s threw the car from 16 to 60 m/s and spun it at 1,100 rad/s, and in the
next tick to 104 m/s with the tyres sliding under those loads, which heated them to 12,884 K (12,611 °C). Walked a millimetre at
a time, the lines first came into the ground 34 to 38 m along; a wheel reaches 0.64 m.

How wide (`tools/drive.ts --keys 1.15`, every car on every course with both drivers, on Earth clear and in rain, the
Moon, Mars, Titan and LHS 1140 b; 244 races ran): 12 went faster than 70 m/s or had a tyre over 400 °C or at NaN, all
with the keys' driver on COL DESCENT or SWITCHBACKS: the rally car at 19,681 m/s, the front-wheel-drive car at
1,403 m/s, the electric car at 489 m/s with a tyre at 10,291 °C on Titan and at 309 m/s with one at NaN on LHS 1140 b.
On Earth, a wheel touched with the two guesses (where the ground was read and where the wheel met it) more than
0.25 m apart across the ground about 16,700 times, a wheel in a substep; in about 13,700 of them its reach did not
come into the ground (the ground without its roughness, at the reach's end), and about 6,000 of those were more than
0.5 m apart. In the
reference the two are at most 0.32 m apart (FROST LINE at 95 m, the car leant 34° on a bank, a real contact), and a
wheel is pressed in at most 0.38 m of the 0.75 m to its top.

The fix (`carSub`, pass 1, v7), on `main` since 2026-12-10 as the user asked, and replaced the same day by the search of
"Where a wheel meets the ground" (v8), below. Where the two guesses were more than `RAY_GAP` (0.5 m, chosen: above
the reference's 0.32 m) apart across the ground, the wheel's meeting was found along its reach (`meetAlong`): none if
the reach's end was above the ground, else by halves to a hundredth of a millimetre, and the ground was read again
there; both from the road's sample nearest the wheel's top, since the second guess may have been on another leg of the
road. And a wheel is pressed in no further than its top (`t` at least 0, which v8 keeps): past that the body is in the
ground, and its own points push it out, as they push no harder past half a metre in. Neither acted anywhere in the
reference, which was unchanged. Below `RAY_GAP` the old guesses' error was left, and it grew with the slope: the wheel
met the ground at a height that the ground has within 0.5 m across, which on the 2 in 1 walls of a cut is a metre of
height. On the mountainside a wheel touched with its reach 0.20 m clear of the ground, at 1.2 kN; and one whose line
came into the ground 0.13 m from its top was pressed in to its top, 0.64 m, where the ground had it at 0.51 m.

After it the same sweeps have no race faster than 58.8 m/s (the electric car on BASALT YARD on LHS 1140 b, the
autopilot, as before) and no tyre over 242 °C (the same race as before). It changed 59 of the 122 races of the keys'
driver, which crashes, and none of the 122 of the autopilot; in some the keys' driver hit far less (the classic car
on COL DESCENT: 206 hits before, 69 after), since phantom contacts had thrown it into things. The tyre's heat is not
clamped: with the loads gone, so is the heat. The best times' version is raised to v7 (`best.ts`).

The race it was found in, after the fix: 1603.6 s, 48 resets and 122 hits (the keys' driver at 1.15 crashes), a top
speed of 28.8 m/s and a tyre at 179 °C. Its largest gain of speed in one tick, out of resets, is 1.86 m/s at 2.9 m/s,
8679 m along: a hit on a tree or a rock while the car spun at 5.3 rad/s, which turned spin into speed (the car's
energy of motion fell from 32.5 to 28.0 kJ, its spin's share from 26.8 to 12.6 kJ). In 138 of its 81,815 ticks it
gained more than gravity alone gives in a tick (0.16 m/s), and in none more than 2 m/s; those were not looked at one
by one.

`test/wheel-ground.test.ts` held the fix to a march along each wheel's reach, within `RAY_GAP` of where it met the
ground; it now holds the search of v8 (below). The race it was found in is still held there: the car as it was before
the tick that threw it, to the last bit, gains no more speed in six ticks than gravity gives.

Not done: a wheel of a car leant past 75.5° is not looked for at all, so as the car comes back it can touch at once
with its wheel well in, now within its reach. The meeting found exactly everywhere, which takes out the error below
`RAY_GAP`, is v8: "Where a wheel meets the ground".

## Where a wheel meets the ground

Since 2026-12-10 (`BEST_VERSION` v8). The fix of v7 above left the two guesses where they were within `RAY_GAP` of
each other, and they were off wherever the car leant over a slope. On a plane, with κ the ground's slope along the
way the car leans times the tangent of the lean, the line from a wheel's top meets the ground at t₀ / (1 − κ), where
t₀ is the first guess, and the second guess is t₀ (1 + κ): off by κ² of the depth, so the wheel was always pressed in
too far; where the ground bends between the two reads (the road's edge and crown, a ditch, a cell of the land grid)
either way. Measured with a hook that changed nothing (the reference held with it on), every wheel in every substep
of the 64 races on Earth (every car and course; the autopilot and the keys at 0.85), against the line's first
crossing of the ground found by steps of 2 cm and halving, the error in the spring's push as a share of the wheel's
load at rest:

| ground | wheels touching, in substeps | error under 0.1% | over 10% | largest |
| --- | --- | --- | --- | --- |
| road (and its other surface past a change) | 17.7 M | 94% | 0.005% | 46 mm, 76% |
| verge | 0.59 M | 52% | 2.4% | 290 mm, 14 times |
| off the road | 0.94 M | 61% | 7.5% | 329 mm, 19 times |

And 7,000 wheels touched where their lines did not come into the ground (on the verges and off the road), and 11
did not touch where they did.

The search (`meetGround`, `carSub`'s pass 1):

- The ground is as the wheel feels it (`feltAt`): the ground, less a rut's dip, with the bumps of its zone (noise2),
  less how far the wheel has sunk. Before, the dip and the bumps were added where the second guess read the ground,
  and the zone, the surface map and the ground's slope were read there too, while the point of contact was on the
  line, up to 0.5 m from it; now each is read where the line meets the ground.
- f(t) is how far the line, t down from the wheel's top, is over that ground. With f(0) ≤ 0 the wheel is pressed in to
  its top, as in v7. The first guess is v7's: where the line comes down to the ground as if it were level.
- Where uy > steep · lean the line can meet the ground once only: the secant from the top, its slope held to what the
  ground allows (from uy − steep · lean to uy + steep · lean). On a plane it is exact at the second read, where the
  old guesses stopped. Leaning further, steps of f / (uy + steep · lean) down the line, which cannot pass a meeting,
  and no shorter than `MIN_STEP`, 2 mm.
- Once it has a point above the ground and one in it: regula falsi with the Illinois rule, to `MEET_TOL`, a micrometre.
  A read exactly on the ground ends it: a wheel upright over level ground (the test pad) is there at the first guess.
  Without that, it halved down the whole reach, 21 reads a wheel, and the tests on the pad ran three times slower.
- `steep`: `Grid.steep`, the land grid's steepest cell (world.ts, after the road's parts shape the land; exact for
  the grid), no less than `ROAD_STEEP` (3.5) for the road's own ground, and `BUMPS_STEEP` (0.5) more. Both chosen:
  sampled 1 cm apart within 25 m of the road on the ten courses on each world's land, the road's ground rose at most
  2.44 (COL DESCENT) and the grid at most 4.35 (SWITCHBACKS; COL DESCENT 3.09); the bumps rise at most 0.22 (0.065 m
  high at most, noise2 at 3.4 per metre) and ruts of 0.04 m 0.25.
- Soft ground: the meeting is found on the ground before the wheel sinks, the sinking is from the soil there (from the
  last substep's load, as before), and the line is followed further down to the ground lowered by it.
- The wheel's top is read from the road's sample it had before; if that read finds another sample nearest, the top
  is read again from that one, and the line is followed from it. Between two legs of the road the ground that a read
  finds depends on the sample it starts from (`projectStage` looks ten samples either way of it first), and the line
  must start on the ground it is followed on: without the second read, twice in 19.3 M wheels on Earth (a car leant
  75.5° off the road), the top read 74 and 107 mm lower than from the sample it found, and the wheel was pressed in to
  its top where its line met the ground 0.5 m down. It changes nothing in the reference, and 2 of the keys' 122 races
  at 0.85 and 5 at 1.15.
- `RAY_GAP`, `meetAlong` and the gate are gone.

How close (a hook again, on the final code; the same 64 races on Earth, 19.3 M wheels in substeps; each wheel's line
marched by half a millimetre and halved to a nanometre, on the ground as the wheel feels it): 515 wheels differ from
the march by more than 0.1 mm, or touch where it does not or the other way:

- 506 meet the ground at a later crossing of the line, up to 27 mm further down (mostly on the verge and the road; 13
  of them leant past the once rule). Each is at a step in the ground: below, "Not done".
- 4, on the verge, meet the ground up to 28 mm before the march's first crossing, where the line goes into a step of
  the ground and out again within the march's half millimetre: the search is right, and the march passed it.
- 5 miss where the line goes into the ground less than a micrometre, at the end of the reach.

On the Moon (its 72 races, 15.8 M wheels, 233,000 of them touching on soil they had sunk into), 561: 560 later
crossings at steps, up to 28 mm (35 of them sunk), and one wheel that misses where its line goes 2.1 mm into a step
of the ground on the verge and out again before the end of its reach, which the once rule does not foresee. In the
reference (1.94 M wheels), 6 meet the ground at a later crossing, up to 5.4 mm further down, and every other within
0.1 mm of the march.

What it costs: the reads of the ground (`feltAt`, each a `groundAt` and an `underfoot`), the top's read counted: 3.0
for a wheel on the road, 4.0 on the verge and 3.5 off it, where the line meets the ground once; 12.5 where the car
leans further (1.8% of the wheels), at most 242 of the 400 allowed (`MEET_READS`); and one more where the wheel's
nearest road sample changes (samples 2 m apart: at 30 m/s, one substep in 16), for the top's second read (these counts were taken before
it). Before, two reads of the ground and one of the surface map. Two more reads for the ground's slope are as before.
The reference (`tools/record.ts --check`) takes 3.64 s in Node against 3.09 s, 0.55 s more over at least 931 s
driven: about 10 µs a tick.

What it changed:

- The reference, recorded again. On its three stages the autopilot's times are the same to the millisecond (297.050,
  280.083 and 354.283 s), and one split moves by 0.01 s (NORTH CUT, 102.07 to 102.08 s). In the short runs on FROST
  LINE, the post run's ground hit after the post is gone (damage 0.299 to 0.293), and the run with keys and no aids,
  which spins with the handbrake from tick 300, is 0.5 m higher by tick 360 and touches the ground twice at 4.9 m/s
  (damage 0.013): the runs part where the spin starts.
- The sweeps (`tools/drive.ts --drivers auto,keys`, on Earth clear and in rain, the Moon, Mars, Titan and LHS
  1140 b, the keys at 0.85 and at 1.15, against the same before it): no race is faster than 58.8 m/s or has a tyre
  over 276 °C. The autopilot's: 12 of 122 changed, by −0.17% to +0.92% of the pace (Titan's BASALT YARD in the classic
  car), with no reset or hit before or after. The keys' driver at 0.85: 74 of 122 changed, with 62 resets against 45
  and 196 hits against 228; at 1.15 (it crashes) all 121 that both ran, with 1,742 resets against 1,701. These are one
  run each. At nine skills from 0.8496 to 0.8504, on Earth clear and in rain (the 64 races, 576 runs), 424 resets
  against 404, runs with a reset 104 against 111, and 1,789 hits against 1,854: about as many. Race by race they move
  both ways, more than a race's spread: up most on NORTH CUT in the classic car (clear, 13 to 39 resets in nine runs)
  and MILL RACE in the rally car (rain, 3 to 17); down on FROST LINE in the electric car (10 to 0) and NORTH CUT in it
  in rain (90 to 75). Why, race by race, is not looked into.
- The tests: `worlds.test.ts`, the Moon with keys on NORTH CUT: 1.43 of the pace with one reset, where it was 1.26
  (1.28 and 1.88 at 0.8 and 0.9, against 1.31 and 2.66 before), against a bound of 1.4, now 1.5. `recommend.test.ts`:
  the steep wing on RIDGE ROAD in the electric car, at nine skills about 0.85, is still slower than as built in all
  nine and goes off in all nine, by less: a median of 397.9 s and 2 resets, against 720.4 s and 17 before; the run the
  test drives, 370.2 s with one reset, is held to slower with a reset, no longer to half as slow again with more than
  five (menu-recommend.md).

`test/wheel-ground.test.ts`, the ground as the wheel feels it written out again: on the mountainside of COL DESCENT
and in the cut on SWITCHBACKS, 5,600 heights and leans up to 74°, each wheel touches where its line comes into the
ground within its reach (by a march of a millimetre and halving), and nowhere else, and meets it where the line first
comes into it, to 10 µm; on a plane tilted up to 2.9 in 1, where the meeting has a closed form, to 10 µm, and on the
Moon's soil lowered by the wheel's sinking; over a fin 1 m high that a leaning line goes into and out of before it
comes down to the ground beyond, and over a cliff at 15 in 1, at the first crossing. A line that goes into the ground
and out again within a step may be passed, no deeper than (uy + steep · lean) · `MIN_STEP` / 2, and on the stages,
where the ground steps, a later crossing is allowed, one in a thousand at most; there were none. Put in on purpose,
each of these makes it fail: every lean taken as one that meets the ground once; the bumps not felt; the sinking
added after the search; `MEET_TOL` at a millimetre; the search ended at the first point in the ground; the grid's
steepest not counted. Not held: the clamp of the secant's slope, which on a land grid never acts (only a true step
of the ground can make it), and the top's second read (none of the test's places has two legs of the road near);
with either taken out the tests pass.

Not done:

- The ground steps where two road samples meet on the inside of a corner: a point near the road is projected on one
  segment or the next, and the road's numbers, taken along each, differ there (24 mm on COL DESCENT at 7486 m, 2.9 m
  left of the middle, and up to 66 mm on that stage). It steps too where two zones meet, by the difference of their
  bumps (a few centimetres at most). There a line can come into the ground, out and in again, and the search can
  find the later meeting, up to 28 mm further down (about one wheel in 30,000 on Earth and the Moon; in the
  reference 6, up to 5.4 mm), or, rarely, miss a meeting where the line goes into a step and out again (once on the
  Moon, 2.1 mm in). Making the ground whole there is a change of the ground of its own.
- A wheel is a line down the car's up axis, not a round tyre: a kerb in front of the wheel, or a slope that the
  tyre's shoulder would meet first, is not met. And a wheel of a car leant past 75.5° is not looked for.
- Not measured again: the other sections' numbers, and menu-recommend.md's wing tables, were measured before v8.

## The wind on the car (2026-12-22)

As the user asked ("yes, add the wind's push on the car"), the last of the wind's three parts (`picture-and-sound.md`, The
wind in the picture; The gusts, heard). `Options.wind`: the page drives with it, and so does `tools/drive.ts` (`--still`: without);
left out, the air stands still, each expression gives the same bits as before, and the reference holds.

- The wind is the stage's (`src/sim/wind.ts`), at the car's own clock (`Car.clock`, the seconds it has been stepped), so every
  race has the same gusts at the same moment, which is fair to a best time, and can be learnt. The picture, the sound and a
  replay go by the same clock, so the gust that leans a tree is the one that pushes. It is taken once a step, 0.65 m over the
  ground (the middle of the car's side), where it is 0.54 of the wind at 10 m (0.66 over snow); in a jump higher, and stronger.
- Every air force goes by the air's speed past the car: the body's drag and downforce, the wing, the kit's floor, the air that
  a fan car's fans move, and the cooling.
- The body has a side (`SIDE_AIR` in `vehicle.ts`), which it had not: until now the air only pushed back along the car's way.
  From R. H. Heald, "Air forces and yawing moments for three automobile models" (US Bureau of Standards, J. Research 13, 1934,
  RP749), measured at every 10° from a head wind to a tail wind; his model A, an ordinary car of its time, read off
  figures 2 and 4 by eye. Square on, the side force is 2.7 times ½ ρ v² on the frontal area, here 0.73 of the car's length
  times its height (3.8 m² for these cars, against 0.7 of drag), and by the sine of the angle: 0.7 to 0.8 of his below 40°, as
  his up to 160°. It acts 0.15 cos α − 0.03 of the length ahead of the middle between the axles, so a side wind turns the nose
  away with it, as on real cars. A slide feels it too, with no wind: at 90 km/h and 30° some 6% of the weight on Earth.
- On a test track, in the lab and in the driving school the air is still (`stageWind`; `StageDef.calm` for the school's courses),
  as for a measurement: the lessons' targets were measured in still air. The picture and the sound are calm there too.
- The menu's line of the world has the wind; the testing mode has "Wind", at the car, and "Side", the push and its way; a run's
  table has `airSide`. `?wind=0` for a car that no wind pushes (no best time is kept).

How hard it pushes, from the side at the speed given, as a share of the weight, in the mean wind and in the strongest gust: Earth
at 90 km/h 1.1 and 1.5% on a clear day, 2.2 and 3.2% in rain, 2.3 and 3.4% on FROST LINE; LHS 1140 b at 90 km/h 1.2 and 1.7%; Titan
at 50 km/h 3.2 and 4.6% in the electric car; a storm on Mars at 60 km/h 0.1 and 0.2%, for all it looks like. (The first estimate,
in the conversation, had some 10% on Titan: it took the wind at 10 m and a larger side.)

Driven with it and without, 60 races on Earth, Mars, Titan and LHS 1140 b (NORTH CUT, FROST LINE, RIDGE ROAD and others, rain on Earth and a
storm on Mars): the autopilot's times are within 0.1%, none put back or damaged. So the pace, the rivals and the calls know no wind.
The driver with keys goes either way: most of its 30 within 1%, seven by 3 to 30%, mostly where it crashed with the wind or without
it, which any small change does to it. Best times start over (`BEST_VERSION` v49).

`test/wind-push.test.ts` holds a thrown car's push and turning to closed forms at eight angles from both sides; a car in the
wind to the same car in still air as the wind sees it; the constants to Heald's figures as read; a parked car's tyres to the push;
the wind to its height and clock; two races to the same gusts; every lesson to still air. With each of sixteen errors put in, a
test failed. Seen in headless Chrome on the graphics card: the testing mode's two rows on NORTH CUT in rain and on Titan with the
autopilot, none of them with `?wind=0`, and the world's line on the hub's card.

- Not done: the lift that a side wind gives (his grows to twice at 40°); shelter behind trees, houses and banks; a gust that
  meets the nose before the tail; the wing's end plates as fins; doors, dents and the rovers' open sides; the autopilot and
  the co-driver say nothing of it. It is a small push, and nobody has driven it.

## Anti-lag

Since 2026-12-11, at the user's request (`docs/PLAN.md`, D): a switch for the car that has a turbo (the
four-wheel-drive car, `turbo` 0.4), on the Assists screen under Turbo until 2026-12-14, and in the setup since then
(`Choice.antilag`; `game.md`, The anti-lag in the setup). `ANTILAG` in `physics.ts`, `Options.antilag`.
It is on when the page starts since 2026-12-14, as the user asked ("Antilag should be on by default"), and was off
until then (`ANTILAG_DEFAULT` in `assists.ts`; how the settings kept before are read, `game.md`, The driver's aids at
their levels).

- The turbo as it was: the boost goes to the throttle times how far the revs are from 2000 to 3800 rpm, up at 3.5 a
  second and down at 8, and the engine gives 1 − turbo + turbo × boost of its torque. So after a lift the boost is
  gone in a tenth of a second and takes about half a second to come back.
- With anti-lag the boost does not fall under 0.85 of what the revs allow, whatever the throttle: a real system holds
  the throttle a little open and fires late, so that the charge burns in the manifold and turns the turbine. And the
  engine brakes the car less, by half at full boost, as the open throttle takes away the pumping that brakes it. Both
  numbers are chosen; none was looked up.
- Since 2026-12-12, at the user's word (they heard bangs with no end and a boost that never moved in a long lift):
  it holds the boost for 3 s at most after the throttle goes under a half, and only once the throttle has been over a
  half (it arms it; `ANTILAG.arm`, `ANTILAG.time`, `Car.lagT`). Then the boost falls as with none, under the bangs'
  half in about 0.07 s, so the bangs stop and the engine brakes as with none; the throttle over a half arms it again.
  A real engine's management does the same, so that the manifold and the turbine do not burn. Read on the ECU makers'
  help pages (fetched and quoted on 2026-12-12): Haltech's anti-lag has a "Max Time", default 5.00 with no unit
  given, "to prevent possible engine damage if an excessive amount of time is spent in anti-lag conditions", arms
  when the throttle passes 50% and stops under 3000 rpm, over 1000 °C in the exhaust and over 110 °C of coolant;
  MaxxECU: "It's not recommended to anti-lag more than 3-5second". So `arm` is Haltech's 50% and `time` 3 s is chosen
  within MaxxECU's 3 to 5. The revs are left as they were: the boost held already falls with them under 3800 rpm.
- The boost between the bangs: the user asked whether it dips with each bang, to be seen on the dial. Not done. No
  log of a real engine was found that shows a dip with each bang (two searches, 2026-12-12); an ECU aims anti-lag at a
  boost target of its own, which it holds, and the turbine is driven by every late-fired stroke, not only by the bangs
  that are heard, with the rotor's inertia between. So by reasoning, not by a reading, the boost holds through the gaps.
- Off, the step reads the expressions it read before, so the reference holds and `BEST_VERSION` stays; the reference
  and `?check` are driven with it off, as they were, and so is `tools/drive.ts` without `--antilag`. Starting on
  changes no physics, so `BEST_VERSION` stays for that too. A best time is not kept apart for it: since the user's
  decision of 2026-12-11 there is one for each course, world and car whatever the aids and the anti-lag, and it says
  what it was set with, "Anti-lag off" among them since 2026-12-14 ("Anti-lag" where it was on, before; `Best.aids`;
  `game.md`, The driver's aids at their levels). It moved to the setup on 2026-12-14 (`docs/PLAN.md`, AP).
- Measured on 2026-12-11 in Node, before the limit of 3 s (the 1 s lift below is the same with it; the whole stages
  were not driven again, at the user's word), the four-wheel-drive car on RIDGE ROAD: 4 s flat out, 1 s off the throttle, 1 s on
  it. Without: the boost 0 after the lift, the lift cost 0.54 m/s, the second after it gave 3.48 m/s. With: the
  boost 0.85, the lift cost 0.29 m/s, the second after gave 3.85 m/s. Over whole stages by the autopilot at 0.9
  (`tools/drive.ts --antilag`): COL DESCENT 514.3 s to 511.0 s, MILL RACE 257.2 to 256.0, SWITCHBACKS 294.8 to
  292.6, about half a percent; the hottest brake is 20 to 30 °C hotter (439 to 466 °C on COL DESCENT), as the brakes
  do what the engine no longer does. The keys' driver on MILL RACE hit four times with it against once without (one
  run each: not a finding).
- Heard and seen as bangs (`BANGS` in `src/game/bangs.ts`): off the throttle with the boost still over a half for
  more than 0.15 s, a bang every 0.09 to 0.26 s. Since 2026-12-12 (the playtest's O) the race steps the schedule
  once a tick and says each bang as an event (`bang`, with its strength, 0.35 to 0.85), which the sound strikes as a
  `pop` (`mix.ts`, `sound.ts`) and the picture shows as a flame out of the pipe for 0.08 s (`FLAME` and `buildFlame` in
  `models.ts`, `car-view.ts`); before, the sound's mixer kept the schedule by the frame and nothing was seen. A
  replay has the bangs in its record: heard at its own speed, seen at any. With no anti-lag the boost is under a half
  0.09 s after a lift, so a car without it never bangs and the reference has no bang in it. Since the limit of 3 s,
  a lift has bangs for 3 s at most.
- Not followed: what anti-lag costs a real engine, the heat in the manifold and the turbine and the fuel; nothing
  here follows an exhaust's heat or a tank. The pace does not know it, so the rivals drive without; since it starts
  on, a driver in the four-wheel-drive car has about half a percent on them that the driver had to choose before.

