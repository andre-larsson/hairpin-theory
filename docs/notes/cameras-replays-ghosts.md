# Cameras, replays and ghosts

As the user asked on 2026-12-08 ("Cockpit view. Rotatable camera in chase/3rd person cam, looking at sides/back.
Replays and ghosts."). None of it changes the driving: the reference is unchanged, and the best times keep their
version. Every measure of the cabin and every rate of the cameras is chosen.

## The cameras and the look

`src/render/camera.ts` is numbers only: `createChaser().follow(car, mode, look, dt, snap)` gives a `Shot` (the eye,
the point it looks at, up, the field of view, where the picture begins), and `view.ts` puts it into its camera. C
goes through `CAMERAS` (chase, cockpit, bonnet); a replay has `REPLAY_CAMERAS`, with `trackside` first.

- Chase: as it was, behind the car, turning a little with its slide. The look turns it around the car: the eye
  stands on the circle around the car where the look puts it, and looks past the car. So a look to the right shows
  the car from its left, and a look behind shows the car from the front with what follows it. A look down lifts the
  eye over the car; a look up takes it down to 0.7 m over the ground. The wheel of the mouse takes it from half to
  three times as far off.
- Cockpit: the driver's eye, `SEAT` (the left seat, 1.1 m over the ground, 0.15 m behind the centre of mass). The
  look turns the head, and the car's up is the picture's, so the cabin stands still around the eye. The picture
  begins 0.12 m from the eye; `test/camera.test.ts` holds that nothing of the cabin is nearer than 0.2 m.
- Bonnet: as it was, and the look turns it too.
- Trackside: a camera for every 170 m of road (`postOf`), 5 m outside the road's edge, on one side and the other in
  turn, at one of four heights (1.6 to 6 m), placed 0.62 of the way along its stretch so that the car comes toward
  it for longer than it leaves. It looks at the car through a lens that keeps about 14 m of road in the picture's
  height (7° to 55°). Nothing checks that trees or the land do not stand between it and the car.

The look (`Look`: yaw to the right, pitch up, zoom): Z and X look left and right while held, both together look
behind; the gamepad's right stick looks the way it is pushed (`padLook` in `input/pad.ts`: pulled back is behind);
the mouse, dragged over the picture, looks anywhere (`input/pointer.ts`, with the numbers in `input/look.ts`). A
look that the mouse left goes back to straight ahead when the button is let go, as a driver's does, but stays while
nothing is driven: paused, after the finish and in a replay. The page eases the look toward where it is asked
(`easeLook`: a fifth of a second, the short way round) by the frame's own time, so it turns while the race is
paused. `?look=90` holds a look, for a picture.

## The cabin

`buildCockpit` in `models.ts`. The body's panels are drawn from outside only, so from inside there is nothing of
them: the cabin is its own shell, the inner faces of the greenhouse with its windows open, the doors, the floor,
the dashboard with a hood over the instruments, a roll cage, two seats (the driver's own stays under the eye), the
tunnel with the gear lever and a tall handbrake, tubs over the rear wheels and a mirror. It is drawn only from the
seat, casts no shadow of its own, and the body's shadow lies on it, so it is lit by the sky alone. Meshes of their
own, which `car-view.ts` moves: the steering wheel (9 times the front wheels' angle, to 2.6 rad each way, with a
mark at its top), a needle for the revs (to the redline over 0.9; for the electric car to the motors' most) and one
for the speed (to 252 km/h), and a seven-segment digit for the gear (1 to 8, r, n, d). The instruments are lit by
themselves, as the brake lamps are, so they read at night. One cabin for every car, as the body is one shape.

Not done: the driver's hands and arms, the co-driver, a mirror that shows anything, glass (the windows are open, so
the rain's streaks are drawn inside the cabin as outside), the screen's wiper moving, and the cabin's own light at
night (it is as dark as the land).

## The record of a run

`src/game/replay.ts`. `record(rec, race)` keeps a row of 54 floats after every tick (60 a second): the place, the
quaternion, the velocity, the steering angle, the pedals, the revs, the boost, the gear, the damage, the coolant,
the battery's charge and temperatures, the rear wheels' toe, the time in the air, the hint and the place along the
road, and for each wheel its compression, its angle, its load and its slips; and in one number
the bits: which wheels touch, which tyres are flat, the zone under each wheel, the hold, the handbrake, the race's
phase, and a cut. The race's clock is kept beside the row as the race has it, in 64 bits: as a float of half the
size, a result of 64.1 s is 64.09999, which the readout shows as a tenth less than the split beside it. The page
calls it after `raceStep` and before it empties the race's events, which the record
keeps with their ticks. A reset is a cut: the row of the tick in which the race said "reset" (the driver's own
comes between two ticks and is read in the next) is marked, and nothing joins it to the row before. A record holds
20 minutes (16 MB) and then stops; it ends at the result, since the parked car after it is not kept.

Why places and not inputs: see Determinism in AGENTS.md. A record made from inputs would also be lost with every
change to the driving.

## The replay

`createReplay(rec)` gives a car as the picture and the sound read one (`Seen` in `physics.ts`): what a run does not
change is the car's that drove (the stage, the vehicle, the tyres, the grounds, where the wheels hang), and every
other field comes from the record. Between two ticks the place is part of the way from one to the next (the
quaternion the short way round), and what is one thing or another is the earlier tick's. Not kept and worked out:
the car's axes from the quaternion (the driving car's own are those of the start of its last substep, up to 0.02
off), the forward speed, each wheel's turning speed from its angle over the next tick, and where each wheel meets
the ground, which is put under the hub by the radius (within 0.3 m of the simulation's point, for the dust).
`seek` and `play` give a `Moment`: the phase, the clock, the splits and the result so far, the events that the
replay came to (none after a jump), and whether the car is somewhere else than a moment ago.

On the page: V after the result shows the run again from a second before GO, first from beside the road. Space
stops it and lets it go on (at its end, from the start), ← and → jump 10 s, ↑ and ↓ change the speed (¼ to 4), C
changes the camera, Enter drives again (in a rally, goes on), V or Esc goes back to the result. On a gamepad: X,
A or Start, the d-pad, Y, B. The dust is the picture's own and is thrown again. The sound follows the record; the
hits, the shifts and the co-driver's calls are heard at the run's own speed only. The readout shows the clock, the
speed, the gear, the share of the stage and the last split as they were, and puts away the cells for what the
record does not keep (the heat, the damage, the calls).

Not done: a replay of a run from an earlier visit (only the ghost's places are kept in the store), a replay while
the race is paused, slow motion with the sound slowed, the ghost in a replay.

## The ghost

`src/game/ghost.ts`. When a run sets a best time (never the autopilot, never with `?at`, never in a rally), its
ghost is kept under the best time's key: `ghostOf(rec)` takes a place for each tenth of a second of the
race's clock from GO to the result and the run-off after it. It goes by the race's clock, penalties and all
(`ghostClock`): a ghost that was put back on the road stands still for the 5 s that cost and is then where it was
put, and a driver who is put back sees the ghost go on by 5 s. Between two places it is shown part of the way
(within 1.4 cm of the driven line on basalt-yard). It is drawn as the car's body and wheels seen through
(`createGhostView`, 0.42 of what is behind it hidden), with no shadow, and not at all within 4 m of the driver's
car, where it would stand in it. G turns it off and on.

Kept as text: 20 bytes a place (three floats and a quaternion in parts of 32767), fifteen bits to a character from
U+0020 up, so that no character is half of a pair: 32,000 characters for five minutes. `createGhosts(store,
budget)` keeps them in the best times' store under the best times' version, with a list of what is kept under a
name of its own: past 1.5 million characters (3 MB of the 10 MB a browser gives a site) the oldest go, and they go
too while the store refuses the new one. A ghost belongs to one time: `get(key, time)` gives it only for the time
it was made from, to the last bit, so a ghost of an older run is never shown beside a newer best; and a ghost that
the store does not take leaves none there (it stays in memory for the visit, as the ghosts of the last eight
courses do). A ghost larger than the whole budget takes nothing else out. Ghosts of an older version are freed when
the page starts.

Not done: a ghost for a rally's stages, a ghost of a rival or of another driver's run, a choice of which run is the
ghost.

## Tests and checks

`test/replay.test.ts` (a race by the autopilot in the electric car on crater-ring: the replay's car against the
driven car at 70 ticks, field by field; between two ticks; the clock, the phases and every event once and in order;
a reset as a cut), `test/ghost.test.ts` (the ghost against the driven car at every tick of its clock; the penalty;
no ghost with no finish; the text there and back and what is not a ghost; the store: the time it belongs to, the
budget, a store that refuses or is full, older versions), `test/camera.test.ts` (each camera, the look's inputs,
the cabin inside the body and clear of the eye, the dials and the gear's digit).

`npm run smoke` shows a run again with V, goes through its cameras, stops it, takes it back, runs it to its end and
leaves it; with `--ghost-shot` a small driver in the page steers a made-up gamepad over a 1.5 km stage to a best
time, and the run after it, and the page loaded again, have its ghost. Looked at in headless Chrome on 2026-12-08:
the cabin ahead, to the left and behind, the chase camera looking right and behind, a replay from the cabin and
from beside the road, and the ghost on the road ahead. Not looked at: the cabin at night or in the rain, a real
graphics card, a real mouse or gamepad. Nobody has driven with these cameras.
