# The portal tracks

Asked for on 2026-12-15: "a special track, where different worlds are chained together continuously using portals
between worlds/existing tracks". The user chose from what was proposed: open worlds, so that only a car that needs no air
runs it; a best time for the whole with a time on each world; no ghost and no replay across portals yet.

## What is driven

- WORLD LINE (`PORTAL_TRACKS` in `src/game/rally.ts`): the first part of NORTH CUT on Earth (gravel, 3.3 km), CRATER
  RIM on the Moon (1.8 km), NANEDI CANYON on Mars (2.1 km), DUNE CORRIDOR on Titan (1.4 km) and ICE COAST on LHS
  1140 b (snow, 2.7 km): 11.3 km, as the menu says it; a line goes to the nearest straight, so on the road the parts are
  3.37, 1.96, 2.12, 1.56 and 2.74 km, 11.75 in all. Until 2026-12-17 Mars's part was FROST LINE (frost, 1.5 km) and LHS
  1140 b's RIDGE ROAD (tarmac, 3.2 km), and before that day the whole was 9.1 km. One countdown, one clock. The courses,
  their order and their shares (`LegDef.share`) are chosen.
- WORLD HOPS, since 2026-12-20: the same five worlds in short parts (the next section).
- It is chosen where a rally is: `Choice.rally` holds its id (`?rally=world-line`), and `EVENTS` is the rallies and the
  portal tracks. So it fixes its stages, refuses a car and keys its best time as a rally does (`rallyKeyOf`). It is not
  in `RALLIES`: no tyres to choose, no service, no rivals, not in the Rally list. The home has a tile, Portals, which
  opens the list of the portal tracks as the Rally tile opens the rallies' (since 2026-12-20; until then it opened
  WORLD LINE's hub).
- A stage of a portal track is named for its course and its share: `crater-rim-portal-35` (`resolve` in `choice.ts`).
  Until 2026-12-20 it was `crater-rim-portal`, the same on both tracks, and the menu keeps a stage's route by its id.
- The cars: the electric car, the fan car and the high-gravity car, the one made for LHS 1140 b. Since 2026-12-21 one
  car with one setup runs every world of the track, built for one of them (One car through every portal, below); the
  rovers made for the Moon, Mars and Titan no longer run them, as on LHS 1140 b their springs would not carry them. Until
  then the car was set up for each world's gravity as it came through a portal, as in a rally, and the rovers ran too.

## Through a portal

- Each stage is a race of its own with a `leg` (`race.ts`). At its line the race says `portal` and sets `out`; whoever
  steps it makes the next stage's race and calls `goThrough` (`src/game/portals.ts`), in the page and in the tests alike.
- `throughPortal` (`physics.ts`) is `carryCar` and then a turn: what has a place or a direction goes from the frame of the
  ground and the road under the car to the same frame on the other side. The car keeps its speed, slide, lean, spin,
  height over the ground and place across the road (no nearer the edge than 1 m); its damage, treads and charge; the
  heat of its brakes, motors, pack and tyres. It is the same car on both sides (since 2026-12-21): its springs, motors,
  pack and mass, and its tyres, which are of the material that the track's coldest world needs (`Vehicle.shod`).
  Until then it was set up for the new world, and its tyres were the new world's, at that world's temperature where
  their material was another.
- Past the portal's posts a car has missed it: 10 s, as off the road, and it stands on the road on the other side.
- **The speed.** At Earth's speed a car never makes the Moon's first corner: its brakes have a sixth of the grip there. So
  `planLegs` works back from the last stage what each road lets a car come in with, and the pace (and the autopilot)
  comes to the portal no faster (`buildPace`'s `through`). The co-driver calls it where it is less than the road
  before allows: "PORTAL · 70 KM/H". The electric car may come onto the Moon at 73.7 km/h and onto Titan at 69 (at the pace it comes
  there at 52). Until CRATER
  RIM was laid again it was 42 onto the Moon, called as 40 (the next section).
- With no `through`, `buildPace` is as it was, to the last bit: the reference is unchanged, and `BEST_VERSION` too.

## The Moon's new road (2026-12-17)

CRATER RIM was laid again for the Moon (`stages.md`), with a fast corner first, so a car may come onto it at 73.7 km/h (the
Mars rover at 66).

- The Moon's part is 0.35 of it, where it was 0.2: at 0.2 it had become 69 s.
- Earth's part is 0.52 of NORTH CUT, where it was 0.35. The old portal stood where a car speeds up out of a corner: it
  was under the 70 called until some 20 m before the line, with the sign in lime, and came through at 81. Fourteen
  shares from 0.2 to 0.52 were tried with the test's driver in every car. With 0.2 and 0.52 alone
  every car was through in time, and 0.2 makes Earth's part 65 s.
- So the sign's rule is as it was, and its limit stays: a car under the called speed that is speeding up right before a
  portal is told late. A rule that looked ahead there too was tried: it was either still too late or said BRAKE to a car
  that was holding its speed.
- The autopilot at 0.9 has no reset in any car: the electric car 11 min 38 s (154, 146, 131, 146 and 122 s), the fan
  car 10:16, the high-gravity car 11:31, the Titan rover 11:40, the Mars rover 12:02, the Moon rover
  12:00 (with the power it has since later that day).

Later that day DUNE CORRIDOR was laid again for Titan (`stages.md`). Its part is 0.3 of it, where it was 0.2, which would
have been 80 s: 1.56 km, up the dune to 57 m, 140 s in the electric car. A car may come onto it at 61 to 72 km/h, so no
speed is called there any more, in the rovers either; the Moon's is the only one called. The whole run, the autopilot at 0.9, no
reset in any car: the electric car 11 min 32 s (154, 146, 131, 140 and 122 s), the fan car 10:14, the high-gravity car
11:22, the Titan rover 11:33, the Moon rover 11:55, the Mars rover 11:58.

Then, as the user asked, each world's own road: NANEDI CANYON for Mars (0.38 of it, 2.12 km on the road) and ICE COAST for
LHS 1140 b (0.54, 2.74 km), chosen so that each part takes about what FROST LINE's and RIDGE ROAD's took (131 and 122 s).
A car may come onto Mars at 60 km/h, onto Titan at 60 to 63 and onto LHS 1140 b at 51 to 69, so the speed is still called
at the first portal alone. The whole run, the autopilot at 0.9, no reset in any car: the electric car 11 min 26 s (154,
146, 124, 139 and 122 s), the fan car 10:03, the high-gravity car 11:17, the Titan rover 11:28, the Moon rover 11:48, the
Mars rover 11:52. Its best time is kept under a revision (`game.md`, Four rallies), so the times over the old parts are
not shown for it. `test/portals.test.ts` passes, every car through every portal with the test's drivers, and holds the
five roads by name (it failed with FROST LINE on Mars).

### Which car is quickest (2026-12-20)

The user asked whether the fan car is really the best here, as its fans do nothing on the Moon. Each car driven over the
whole run nine times, the autopilot at 0.8996 to 0.9004 and the test's driver with keys at 0.8496 to 0.8504 (as in
`test/portals.test.ts`, with a script that was not kept): the median time on each world, s, and the whole.

| car | autopilot: Earth, Moon, Mars, Titan, LHS 1140 b | whole | keys: whole, runs with a reset |
| --- | --- | --- | --- |
| fan car | 118, 146, 121, 117, 101 | 603 | 620, none |
| high-gravity car | 153, 146, 123, 133, 122 | 677 | 3034, all nine (since 2026-12-20: 940, then 802, all nine; below) |
| electric | 154, 146, 124, 139, 122 | 686 | 713, four |
| Titan rover | 155, 147, 124, 140, 123 | 688 | 806 (six that finished), four; three did not finish |
| Moon rover | 157, 147, 125, 155, 125 | 708 | 948 (eight), eight; one did not finish |
| Mars rover | 158, 148, 126, 156, 125 | 712 | 917, six |

So yes: the fan car is quickest by 74 s over the next with the autopilot and by 93 s with keys, and the one car that
the keys driver took through with no reset. On the Moon, with no air, it is as quick as the electric car (146.0 against
146.1 s): it is that car with fans, and the times show no cost there for carrying them. On
Mars, where its fans press with a few percent of its weight, it gains 3 s; on Earth, Titan and LHS 1140 b 21 to 36 s each.

The keys driver's resets in the high-gravity car and the rovers are on LHS 1140 b, the last world.
Traced once (the high-gravity car at 0.8498; traced again on 2026-12-20, which found the crash on Mars, not on LHS 1140
b): a crash on Mars holed the radiator to 0.98, the motors came to 175 °C over Titan, where they gave 17% of their
current, and the car stood on a climb at 456 to 521 m of ICE COAST and was put back there every 4 s, 156 times, while
its motors cooled by 1 °C in 40 s. A portal track has no service. On ICE COAST alone the same driver in the same car
had no reset (`tools/drive.ts`).

Since 2026-12-20, as the user asked, a car whose motors are too hot to drive cools while it stands (`driving.md`,
Motors that cool standing: the radiator's fan, and the motors' housings' still air whatever the radiator), and the
HUD tells a driver stuck on the road with them to wait. The same nine runs of the driver with keys again: the
high-gravity car's median 940 s, where it was 3034, every run still put back at least once, 1 to 86 times (the median
11). The run at 0.8498 above took 752 s, put back once, on Titan: its motors came to 171 °C at most, and it limped
over LHS 1140 b on a third of their current without standing. In five runs its motors came to 173 °C on LHS 1140 b,
the radiator holed to 0.98 or 1, and the car stood on a climb (at 1830 to 1900 m of ICE COAST in the run at 0.8503,
the slowest, 2227 s) until they gave it about three quarters of their current, some minutes; the test's driver put
it back every 4 s meanwhile, 10 s each, which a driver told to wait would not do (82 of that run's 86). With no
radiator left, the housings alone shed some 2 to 3 kW each at that heat, and the high-gravity car's motors lose 47 kW
at all their power: they give 625 kW, 2.8 times the electric car's, with the electric car's motors' numbers for heat
(it is made with `withBuild`, which does not size them; `withDrive` does). Whether to size them is the user's to say: they were, later that day, and on the Moon and Mars a car has
a panel that faces the sky (`driving.md`, A panel that faces the sky). The nine runs again: the high-gravity car's
motors at 82 °C at most where they came to 173, its median 802 s where it was 940; every run still put back at least
once, 1 to 7 times but in one, at 0.8503, put back 110 times in 2632 s: its car wrecked on LHS 1140 b (the bodywork
all crushed, both left tyres flat, its dampers blown), crawling up the climb at 1790 to 1870 m of ICE COAST at 1 m/s
with its motors at 75 °C, and put back every 4 s by the test's driver. The other cars' times as before, to the
tenth: their motors at most 93 °C (the electric car's, where 101 °C), the rovers' 80 to 101 °C where they were 17 to
26, as small as their power now and set up for each world on the way. The
other cars went as before, to the second (the fan car 620 s, the electric car 713, the Titan rover 806 of six that
finished, the Moon rover 948 of eight, the Mars rover 917): their motors never came near being held back (the
electric car's at most 101 °C, the rovers' at most 26 °C), and the rovers' resets on LHS 1140 b are not heat.

The figures in the rest of this note are from before, with the Moon entered at 40 km/h.

## WORLD HOPS (2026-12-20)

The user asked for "another portal stage, with shorter stretches between portals". Built as the default, for the user to
change:

- **Five worlds once, in short parts.** The other reading, more portals with each world visited twice, was not built:
  each world but Earth has one road of its own, a stage cannot start partway along a course (`startS` is `LEAD_IN`
  everywhere), so a second visit would drive the same first part again or the other way; and all the stages are built
  before the count, so more of them load for longer. Asked of the advisor (Astra, `gpt-6.3-astra`), which said the same.
- **Another order**, so that no portal leads from a world to the one it does on WORLD LINE: Earth, LHS 1140 b, the
  Moon, Titan, Mars. From twice Earth's gravity straight onto the Moon is the one where a speed is called.
- **The roads.** Earth's part is RIDGE ROAD (tarmac), which WORLD LINE does not drive; the others are the first parts of
  each world's own road, as on WORLD LINE. Shares 0.14, 0.2, 0.12, 0.11 and 0.1 (chosen): 3.7 km as the menu says it, on
  the road 0.97, 1.07, 0.60, 0.50 and 0.52 km. On Mars 0.12 and 0.13 also go to the straight at 0.52 km and 0.14 to the
  one at 0.99 km (63 s): 0.52 was taken, the nearer to the other parts' times.
- **The plan** (`planLegs`), in the electric car: from Earth the road on LHS 1140 b allows 165 km/h, so nothing is
  called; from LHS 1140 b onto the Moon 74 km/h, called as 70 (the Mars rover 66, called as 60); onto Titan 69 and onto
  Mars 96, not called, as the road before keeps the car under them. The autopilot comes through at 73, 66, 53 and 33
  km/h.

Driven once in each car, as `test/portals.test.ts` drives (the autopilot at 0.9 of the pace and the test's driver with
keys at 0.85, aids on), with a script that was not kept: the time on each world, s, and the whole. No reset in any run,
no portal missed.

| car | autopilot: Earth, LHS 1140 b, Moon, Titan, Mars | whole | keys: whole |
| --- | --- | --- | --- |
| fan car | 38, 37, 49, 36, 33 | 192.4 | 198.2 |
| high-gravity car | 49, 44, 49, 42, 34 | 217.6 | 232.1 |
| electric | 49, 44, 49, 43, 35 | 220.3 | 228.9 |
| Titan rover | 50, 44, 49, 44, 34 | 221.2 | 231.6 |
| Moon rover | 50, 45, 49, 50, 35 | 228.6 | 238.2 |
| Mars rover | 51, 45, 49, 50, 35 | 229.5 | 238.9 |

WORLD LINE's parts take 122 to 154 s in the electric car. `test/portals.test.ts` holds WORLD HOPS: the order, no portal
of WORLD LINE's, each part less than half as long on the road as WORLD LINE's on that world (with Mars's share at 0.3 it
failed, 1656 m against 2117, and so did the next), every car through every portal and the whole track with no reset and
no part of a minute or more, and the speed called onto the Moon in every car and nowhere else. The tests that a car comes
out of a portal as it went in, and at rest is not thrown, and the plan's, run over both tracks. The smoke goes through
the first portal of each.

Seen in headless Chrome on the graphics card at 1280×720: the Portals list with both tracks and WORLD HOPS's card (its
five parts, 3.7 km); with the autopilot at 0.9, the sign on LHS 1140 b 360 m before the portal (the Moon, 1.6 m/s², 70
in its ring) by the ocean at 86 km/h, and the car 83 m into CRATER RIM at 59 km/h with "Portal 2" at 45.9 s. The smoke's
pictures of the five worlds past the portals were 77, 105, 51, 92 and 99 bright. Not seen: a hand on it, the portals
onto Titan and Mars in the page, a phone.

Not decided by the user: the order, the roads and the length of each part; the name; whether to have more portals
(each world twice) in place of shorter parts.

## The sign before a portal

After a run on 2026-12-16 the user found that a car often comes into the Moon far too fast, and asked for a recommended
speed for a portal, to prepare for what is past it. The call was there, but hidden: from Earth to the Moon "PORTAL · 40
KM/H" stood in the small second line behind "4 RIGHT · TIGHTENS · OVER CREST" until 51 m before the portal, where the
autopilot at 0.9 is still at 79 km/h (its place is 60 m before the line, `PORTAL_CALL`).

- So from `SIGN_FROM` (400 m, chosen) before each portal the HUD has a sign on the right (`portalAhead` in
  `src/game/portals.ts`, `Hud.portal`). It shows "PORTAL · 180 M", the world past the portal and its gravity, and, at
  the portals where the co-driver calls a speed (`Leg.slow`), that speed in a ring, as on a speed-limit sign. Those are
  the portals where the road past asks for less than the road before would bring. The ring is frost while the car is
  faster and lime once it is down to the speed. It turns hot with BRAKE when the car must brake now, by this rule:
  - for `REACT` (1.5 s, chosen) the car goes on at its speed, faster by as much as the stage's own pace rises over that
    stretch (`slow.free`, the pace with no portal past it);
  - then it brakes as the pace does (`brakeTo` in `pace.ts`: the pace's pass back from a corner, 0.72 of the grip, on
    the road's grip and with nothing else on the way);
  - BRAKE shows when that no longer brings the car down to the called speed at the line.
- A fan car's envelope is the one for its fans' setting at or below how hard they press now (`slow.fans`, built for
  each of `FAN_LEVELS`). Where no speed is called, the sign has the world and its gravity alone.
- Why the rise: from the cue onwards the car was first taken to go on at its speed. The fan car at 0.8 of the pace then
  had BRAKE at 52 m, as it came out of the tightening right before the first portal at 87 km/h. It gained 10 km/h
  during the 1.5 s and came through at 46.5 km/h. With its fans at half it came through at 61 to 67 km/h on one
  envelope for all settings.
  - Taking the car's present acceleration did not help, nor the throttle times the pace's slope: the acceleration comes
    after the cue.
  - With 1 s in place of 1.5, the electric car at 0.8 came through at 41 km/h, over the 40 called.
- `planLegs` fills each stage's `next` (the world past its portal) and `slow`. `brakeTo` shares its grip with
  `buildPace` (`gripOf`). The pace of every course, world and car, in rain, with and without `through`, is the same to the
  bit (2160 paces hashed against the commit before), and the reference is unchanged.
- A speed is called onto the Moon in every car (40 km/h; the road there allows 42). The rovers made for the Moon and for
  Mars also get one from Mars onto Titan: 40 (48 allowed) and 50 (50.8 allowed).
- Measured (`test/portals.test.ts`) with a test driver:
  - The driver goes as fast as the road allows as if there were no portal, at 0.8, 0.85 and 0.9 of that pace. A fan
    car with its fans off or at half drives the pace of the car without fans.
  - It brakes hard down to the called speed `REACT` after BRAKE, and holds it.
  - Every car and fan setting is through each called portal with no reset, at or under what the road past allows.
  - The electric car has BRAKE at 51, 62 and 121 m (at 0.9 it is braking for the corner before the portal too) and is
    through at 36.5, 36.1 and 35.9 km/h.
  - The fan car has BRAKE at 58, 63 and 69 m with its fans at full, 62, 72 and 141 m with them off, and 49, 53 and 60 m
    at half. It is through at 36 to 37 km/h.
  - The Moon rover from Mars is told late (7 to 15 m) and comes through at 40 to 45 km/h, which is over the 40 called
    but under the 48 allowed: it comes up to the portal at 0.85 of a pace of 52 km/h.
- Limits:
  - The envelope is braking in a straight line. At the whole pace a car is on the limit in the tightening right before
    the first portal: when it brakes hard there at BRAKE, it slides off the road on the left (4.3 m from the middle of a
    road 7 m wide) and is put back for the spectators at 41 m. Without braking it misses the portal.
  - The envelope assumes a whole car on the pace's grip. Worn tyres, brakes that fade, damage and the aids off are not
    in it.
  - Where the road before already holds the car below the portal's speed, nothing is called, and a driver faster than
    the pace there is not warned. The electric car from Mars to Titan is one case: the pace is 52 km/h there, and the
    road past allows 61.

## The picture and the page

- A portal is the gate's two posts and a beam, and between them a sheet (`src/render/portal.ts`, its shader in `gl.ts`)
  that shows a picture of the stage past it, its sky and far land, with slow waves and a lime rim. It is a picture
  and not the next stage drawn live: the view holds one stage. The sheet at a stage's start faces on along the road,
  with the world behind, so nothing is between the camera and the car as it comes out.
- Until 2026-12-17 the picture was the menu's (480×270, `src/pictures/`). Now the view draws it (`portalPicture` in
  `view.ts`): each stage once, after all five are built, in its own light, weather and hour, from where the chase
  camera would be over a car 1200 m along it (40% of a shorter one; chosen, as the menu's were taken there), with no
  car, no shadows and no lamps, into a target of 512×288 with four samples. The picture is left unadapted, and the
  sheet adapts it as the eye is where it is seen, as before. Where it is taken from is `portalEye` in `portal.ts`. The
  stage view's portals take the targets' textures; `prepare` keeps them, and frees those of the track before once the
  next stage is shown. `test/portals.test.ts` holds the place to the road's samples written out again (a stage of each
  of the two lengths; with the eye 6 m behind and not 6.5, it failed). The smoke reads the five pictures back
  (`window.hairpin.portalBrightness()`, the mean of their pixels out of 255) and fails on one under 20 or over 235: they
  were 94, 51, 163, 88 and 85 (Earth to LHS 1140 b), on the graphics card and on the processor alike to 0.3. Seen in headless Chrome,
  with a hook taken out again that read the five targets back: Earth's forest, the Moon's grey under a black sky,
  Mars's frost under its pink sky, Titan's brown under orange and LHS 1140 b's sand and rocks, each as the menu's
  picture of that stage had it, less the car; and the Moon through the first portal from Earth, drawn by the
  processor and by the graphics card. Not seen: the other four portals as a car comes to them, and what the five
  pictures add to the load before the count.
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

On 2026-12-16, in headless Chrome at 1280×720 and 390×844, the sign before the first portal: 200 m out at 95 km/h in
frost, BRAKE at 60 m and 79 km/h, lime at 34 km/h. The car was placed by `?at` and given its speed by hand, with the
autopilot driving. That was with the rule before the pace's rise was in it; the sign's look has not changed since.

Not seen: the sign with a hand on it, with keys or a gamepad, and whether the user finds it in time; a hand on it, with keys or a gamepad; the flash as it moves; the sound as the air changes; a missed portal in
the page (tested in Node); a real graphics card, on which all five stages are held at once (7198 geometries against
1138 for one stage; the memory was not measured).

## What a real portal would do (2026-12-21)

The user asked what a chain of portals would get wrong in real life. A portal is the one part of the game that the
laws of nature forbid (`AGENTS.md`, Realism). Everything below follows from it, or from what the game chooses on top of
it. The constants are from memory unless said, the arithmetic was done with a script that was not kept, and the figures
are for WORLD LINE's order (Earth, the Moon, Mars, Titan, LHS 1140 b) in the electric car.

The gate itself:

- **It needs exotic matter.** A gate that a car drives through is a traversable wormhole, and to hold its throat open
  takes a negative energy density (Morris and Thorne 1988, from memory). No known matter gives that in bulk.
- **It is faster than light.** LHS 1140 b is some 49 light-years away. A message through the gate beats light by some
  49 years, and with the clocks below that makes loops in time possible.

Energy and momentum:

- **The wells are left out.** The car keeps its speed, but each ground lies at another depth in gravity: its world's
  own, its star's, and Saturn's for Titan and the Earth's for the Moon. Earth to the Moon is 59 MJ/kg uphill, so the
  electric car (1350 kg) needs 10.8 km/s to get through, 79 GJ. The Moon to Mars is 296 MJ/kg uphill (Mars is further
  from the Sun), 24 km/s; Mars to Titan 468 MJ/kg, 31 km/s; Titan to LHS 1140 b 1763 MJ/kg downhill, onto a world of
  1.9 g near its star, and out at some 59 km/s. Between the two stars the galaxy's own well is left out.
- **So it is free energy.** Through the gate from Earth to the Moon for nothing, back by rocket, and some 59 MJ/kg to
  win on the fall to Earth.
- **The climb would be violent.** The game's sheet has no depth, so the climb is over in no distance. Over a throat
  1 km long, Earth to the Moon would still push the car back at some 59 000 m/s² (6000 g).
- **The momentum against the far world is not kept** (the user's point). A car that stands still on Earth moves against
  the Moon's ground: the Moon goes round the Earth at 1.02 km/s, and Earth's ground turns at up to 0.47 km/s, so 0.55
  to 1.5 km/s by the hour and the place. Between the planets it is more: the Moon against Mars 4 to 55 km/s by where
  the two are in their orbits, Mars against Titan 9 to 40 km/s. LHS 1140 moves against the Sun at some 41 km/s
  (Dittmann et al. 2017, Nature 544, 333, from a search's summary) and b goes round its star at 42 km/s, so against
  Titan up to some 100 km/s. The game brings the car out with the speed it had against the ground it left, as a speed
  against the ground it comes to: a car at rest on Earth stands at rest on the Moon. With its momentum kept it would
  come onto the Moon as fast as a rifle's bullet, up to 1.5 km/s (1.5 GJ in the electric car), and onto Mars and the
  rest at a meteor's tens of km/s. A gate held to the ground on each side can give the speed against that ground only
  by taking the difference itself, from the world it is held to (next point).
- **The gates' masses would change.** In a wormhole the mouths keep the account: the one a car goes into gains its
  mass and momentum, the one it comes out of loses them (from memory). Every car from Earth to the Moon moves 1.35 t
  from one gate to the other, and some 1.4 × 10⁶ kg m/s against the Moon's ground.
- **The clocks drift apart.** Each gate's clock runs at another rate, by its depth in gravity and its speed. From the
  wells alone they drift 0.02 s a year apart (Earth and the Moon) to 0.6 s (Titan and LHS 1140 b). Over time that makes
  a pair of gates a time machine (Morris, Thorne and Yurtsever 1988; Frolov and Novikov 1990; from memory). For a run of
  ten minutes one clock is right.

The crossing:

- **The whole car changes world at once**, when its middle crosses the line. A car 4 m long at 70 km/h takes some
  0.2 s to go through. Meanwhile its front has the Moon's gravity, ground and vacuum, and its rear Earth's. The rear
  weighs six times what the front does, and the car pitches.
- **The car is carried to the ground, not through one fixed gate.** It keeps its height over the ground, its angle to
  it and its place across the road, but no nearer the edge than 1 m (`PORTAL_EDGE`). A real gate is one rigid map:
  where the ground past it is higher, lower, steeper or narrower, the car comes out into it, over it or tilted against
  it, and on a narrower road it does not jump sideways.

The air:

- **A gate is a hole between two airs.** Through a gate of 40 m² (8 by 5 m, chosen) Earth's air goes onto the Moon at
  the speed of sound in the gate, some 10 t a second, and spreads there into a cold jet of up to some 760 m/s that blasts
  the regolith. Titan's cold, thick air goes into Mars at some 24 t a second. Every gate has a gale towards it on one
  side and a jet faster than sound on the other.
- **The pressure on the car changes at once**, by up to 1.5 bar. A tyre pumped for Earth has some 1 bar more in vacuum,
  and a driver with no suit or sealed cabin does not live through the step onto the Moon.

The car changed on the way through, until later that day: the game's choice, as a rally sets the car up for each world
(`choice.ts`, `upOf`). As the user asked then, it is now one car with one setup throughout (One car through every
portal), and these four no longer hold:

- **It is built again at each gate.** Its springs, dampers, brakes, gearing and motors' power change as it passes. The
  electric car's motors give 220 kW on Earth and 15 kW on the Moon, 11 kW on Titan and 562 kW on LHS 1140 b.
- **Its mass changes and its speed is kept.** Its motors and pack are sized for each world, so it weighs 1350 kg on
  Earth, 1052 on the Moon, 1121 on Mars, 1044 on Titan and 1715 on LHS 1140 b. Its momentum jumps by 64% at the last gate.
- **Its pack gains or loses energy.** The charge goes through as a share of a pack sized for each world: 40 kWh on
  Earth, 6.6 on the Moon, 15.1 on Mars, 5.5 on Titan, 74.8 on LHS 1140 b. Half full on Titan, 2.75 kWh, it comes out
  with 37 kWh.
- **Its tyres and fans change.** Where the next world's tyres are of another material (Earth's and LHS 1140 b's rubber,
  Mars's cold rubber, the Moon's and Titan's springs), they change at the gate and start at that world's temperature.
  Real tyres come through at their old temperature and change slowly. A fan car's fans turn at another speed at once.

What the game has right: the brakes', motors' and pack's heat go through with the car, and so do its damage and wear.

Small things: the gate shows a picture taken 1200 m into the next stage, not the view through it. The gravel and snow
under the tyres and the dust behind the car would come through; in the game they stay behind.

## One car through every portal (2026-12-21)

The user: "I dont think the car should change in the portal levels, between portals. instead, it should be the same car
with the exact same setup throughout, with the recommended being the best setup/car with the best tradeoffs". Asked
which gravity that car is built for, the user chose that the driver picks one of the track's worlds.

- **The car** (`choice.ts`: `resolve`, `spanOf`): every stage of a portal track runs one vehicle. It is set up for the
  gravity of the world `Choice.builtFor` names (`?for=lhs1140b`; none: as it is built), with its motors and pack sized
  for it (`withDrive`), its fans' force held to the thickest air of the track's worlds (Titan's), the panel that faces
  the sky made for the thinnest (the Moon's vacuum), and its tyres of the material the coldest needs
  (`Vehicle.shod`: woven springs, for the Moon's night and Titan; `tyresOf` in `vehicle.ts`, read by `makeCar`,
  `throughPortal` and the view). A spring tyre has no heat window and wears a tenth as fast, and grips as rubber does.
  A car made for one world is as it is made. The co-driver's speed and the pace go by that car on each world.
- **The builds offered.** Built for a light world, a car rests on its bump stops on a heavy one: its springs, made for
  its own weight, are pressed in by the weight there in proportion, and from where they rest at home they have `bump` to
  go (`vehicle.ts`: `carries`). The electric car and the fan car reach their stops at rest past 2.19 times the gravity
  they are built for on snow's setup, 2.27 on gravel's and 2.42 on tarmac's; the rovers past 2.77, 2.88 and 3.98. LHS
  1140 b is 1.87 times Earth's gravity and 4.9 times Mars's. So the setup's Built for row offers the track's worlds
  whose build carries the car on its heaviest (`buildsOf`), on both tracks Earth and LHS 1140 b, by their gravity; a
  build that would not (an address's `?for=mars`) is the car as built; the rovers are refused (`TOO_LIGHT`: the cars'
  card says why). The row's card has the car built for each world offered, side by side (`setUpTable`).
- **The best times**: both tracks' revisions were raised (`rally.ts`; WORLD LINE's to 3, WORLD HOPS's to 2), and a
  car built for another world than its own is keyed so: `+for-lhs1140b`.

### What was measured

`node tools/portals.ts` (kept, since this day) drives a portal track whole as the page does, for each car, each world
it is built for and each setting, with the tests' two drivers, the autopilot at 0.9 and the keys driver at 0.85 with
the aids on, a ten-thousandth apart for the noise, on every core; each driver puts a stuck car back after 4 s. An hour
of the clock at most.

- **Every build, three runs each.** Built for the Moon, Mars or Titan, the electric car and the fan car did not finish
  in any run: they came through Earth (2.6 times the Mars build's gravity) and were wrecked on LHS 1140 b, put back some
  300 to 900 times. The rovers made for the Moon and Titan were wrecked on Earth already, the Mars rover on LHS 1140 b.
- **The builds that carry, nine runs each**, the median, s, and the keys driver's resets in all nine (and runs that did
  not finish in an hour):

  | car, built for | WORLD LINE: autopilot | keys | WORLD HOPS: autopilot | keys |
  | --- | --- | --- | --- | --- |
  | electric, Earth (as built) | 679.5 | 1032.5, 235 | 220.2 | 253.0, 10 |
  | electric, LHS 1140 b | 678.1 | 928.1, 1123 (2) | 219.4 | 286.4, 16 |
  | fan car, Earth (as built) | 545.7 | 978.2, 649 (1) | 177.2 | 203.4, 3 |
  | fan car, LHS 1140 b | 529.3 | 1128.9, 892 (1) | 171.3 | 205.8, 10 |
  | high-gravity car (as made) | 674.8 | 1042.8, 1436 (3) | 218.3 | 280.9, 16 |

  The autopilot drives the one car as fast as it drove a car set up for each world (WORLD LINE's electric car 686 s
  then, 680 now; WORLD HOPS's 220.3, 220.2): its pace knows the car on each world. The keys driver does not: on WORLD
  LINE it was put back three to five times a run on the Moon, Mars and Titan, where the car is stiff and has far more
  power and brake than the tyres can use, and the damage that gathers with no service between worlds wrecks the car
  by LHS 1140 b, the last, where the runs that did not finish stood, put back every 4 s on the climb. With a car set up
  for each world the fan car went through with no reset (Which car is quickest, above). On WORLD HOPS one or two a run.
- **Each other step of each setting**, on the car as built, three runs each (`--sweep`, 744 runs): with the method of
  the setup's recommendation (`menu-recommend.md`: quicker for both drivers, no more resets, every run finished), no
  step of any setting gained on WORLD LINE; on WORLD HOPS only the fan car's fan force at 200% and more, by 0.3% and
  4.1% with one reset in three runs against three, with which on WORLD LINE the keys driver was put back 687 times
  where 78. With the kit at Off the electric car was 2.9% slower with the autopilot on both tracks; with its motors
  and battery at a quarter no run finished: they could not take it up ICE COAST's climb some 480 m in on LHS 1140 b,
  with 17.5 kWh of its 20 left.
- **So the recommendation** (`recommend.ts`: `portalRecommendedFor`) is the car as built, every setting at its stock,
  on both tracks; its reasons say what each does on the track's worlds. **The car recommended** (`PORTAL_CAR`) is the
  fan car, the quickest on both tracks with both drivers, at the cost of more resets with keys on WORLD LINE than the
  electric car: the cars' list says "recommended" beside it, its card why, and a choice whose car does not run there (as
  the first choice's) has the fan car.
- **The co-driver** now calls a speed at a second portal for the fan car on WORLD HOPS, from Titan onto Mars, 90 km/h:
  built for Earth, its fans press it on Titan, in the thick air and under a seventh of the gravity, with far more than
  its weight, and its pace there comes to the portal faster than Mars's road allows.
- **A test's car set down level** (`place` in `test/portals.test.ts`) on the climb to WORLD HOPS's portal on LHS 1140 b
  came to it pitching at 1.6 rad/s, its front springs pressed in 39 cm, and went on turning under the Moon's gravity
  to 52° from upright: the test that a car at rest on its springs is not thrown now puts it at rest by the ground
  (`placeCar`), and it is not.

Tests (`test/portals.test.ts`): one vehicle on every stage of both tracks for each car and build asked, Mars's as built,
the high-gravity car's as made, springs for tyres and the panel; the builds offered; the cars that run and why the
rovers do not; through a portal the same car, its charge and its tyres' heat; `carries` against the law written out
again for every electric car built for each world's gravity, and driven: built for Mars, LHS 1140 b's part of WORLD
HOPS put it back 7 times and damaged it to 0.73, as built once and 0.04; the key and the address; the calls. In
`test/menu.test.ts` the portal hub's car, the cars' list and card, the Built for row's two worlds and its steps, and
the recommendation's card. With `carries` always true, the build kept as asked where it does not carry, the rovers
offered, or the tyres the world's, a test failed.

Seen in headless Chrome on the graphics card (an RTX 4090): at 1280×720 WORLD LINE's cars, the fan car "recommended"
and its card with why the others do not run, and its setup on the Built for row, at Earth, its card with the car built
for Earth and for LHS 1140 b side by side under the recommendation's reason; at 390×844 the row stepped to LHS 1140 b,
"Your own" at 1814 kg. The smoke passes, through the first portal of each track. The panel that faces the sky is on the
car on Earth too, as it is one car. Not seen: a run with keys or a gamepad through the portals in one car, and the
fan car's call onto Mars on WORLD HOPS in the page.

Not decided by the user: whether the rovers should run the portal tracks some other way; whether a build between the
worlds (a gravity of the driver's own) should be offered; whether the keys driver's resets on WORLD LINE with one car
call for service between worlds, or a gentler track.

## Not done

- A ghost and a replay across portals: a record is of one car on one stage. V and G say so.
- The next world drawn live through the portal. Rivals. A track of the driver's own.
