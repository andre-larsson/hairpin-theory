# The tools for testing the handling

Steps 9 to 16 of `docs/PLAN.md`, added on 2026-12-10 at the user's request: ways to look at the driving, for
testing. None changes the arithmetic of the step: a field that `physics.ts` writes for them is written beside what the
step computes, and the reference holds (`npm run record -- --check`). An option that changes how the car drives keeps no
best time and no ghost, as `?at` does.

## The testing mode

`?debug` in the address, or T at any time (not on a screen), shows a panel on the right under the clock
(`#probe`): `src/ui/telemetry.ts` says what it shows as data (`Telemetry`), with no DOM, so the tests run it, and
`src/ui/telemetry-view.ts` draws it, building an element only when the shape of what it shows changes. It is a tool,
not the game's look: small type on a plate of ink. The page gives what it showed last in `window.hairpin.probe()`
(null while it is off or a screen is open). It changes nothing of the driving, so a best time is kept with it on.

## The steering chain (step 9)

Six bars that grow from their middle, each on the scale of the lock at the car's speed (`steerLock`), so that with no
aid the steering and the wheels are the same bar:

- Stick: the gamepad's stick across as it is held, before the dead zone and the curve (`stick` of `pad.poll`). With
  the keys, or with the autopilot, what the driver asks for.
- Asked: what the driver asks for after the dead zone and the curve (`DEAD_ZONE` 0.1, `CURVE` 1.6 in
  `src/input/pad.ts`): the input's `steer`.
- Steer: the steering after its smoothing (`car.steer`), which goes 14 a second toward the stick (slower with keys).
- Aid: what the steering aid added to the front wheels' angle (`car.aid`, in degrees): `AID_PAD` 0.4 or `AID_KEYS`
  0.85 times the front's slip angle and a look ahead by the yaw rate. The step writes it to the car; before, it was a
  local of the step. 0 without the aids and below 4 m/s (times the speed scale).
- Wheels: the front wheels' angle (`car.steerAngle`): the steering times the lock, plus the aid, plus the pull of a
  bent arm, within the car's whole lock.
- Drawn: the drawn steering wheel in the cabin, 9 times the wheels' angle (`STEERING_RATIO` in
  `src/render/car-view.ts`), on the scale of a half turn. So the drawn wheel moves with the aid while the stick is
  held still: step 8 of the plan.

In a replay the record has the wheels' angle and not the rest, so only Wheels and Drawn are shown, on the scale of the
car's whole lock.

`test/telemetry.test.ts`: on the first stage with the autopilot, at every tick the steering is the smoothing written
out again, and the wheels' angle is the steering times the lock plus the aid, exactly; without the aids the aid is 0.
With the aid's field written 1% too large, the test failed.

Seen in headless Chrome (`out/probe/`): the panel at 1280×720 on NORTH CUT with the autopilot, under the clock and
clear of the brief. Not seen: a real gamepad.
