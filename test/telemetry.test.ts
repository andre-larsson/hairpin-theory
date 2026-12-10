// The testing mode (src/ui/telemetry.ts) and the fields that the step writes for it: each held to the law that the
// step drives by, written out again here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EARTH } from '../src/sim/environment.ts';
import { STEP } from '../src/game/stepper.ts';
import { createRace, raceStep, type Race } from '../src/game/race.ts';
import { AID_PAD, autoDrive, steerLock, type Input } from '../src/sim/physics.ts';
import { STAGES } from '../src/sim/stage.ts';
import { generateStage } from '../src/sim/world.ts';
import { RALLY_CAR } from '../src/sim/vehicle.ts';
import { angleText, shareText, steeringOf } from '../src/ui/telemetry.ts';
import { fullState } from './support.ts';

const IDLE: Input = { steer: 0, throttle: 0, brake: 0, handbrake: false, analog: true };

test('the aid\'s field: the front wheels\' angle is the steering times the lock plus the aid, and no aid without the aids', () => {
  const st = generateStage(STAGES[0]!);
  for (const aids of [true, false]) {
    const race = createRace(st, RALLY_CAR, EARTH, { aids, auto: true }), car = race.car;
    let ticks = 0, most = 0;
    while (ticks < 3600 && race.phase !== 'done') {
      const input = race.phase === 'run' ? autoDrive(car, race.pace, 0.9) : IDLE, lock = steerLock(car, car.speedF), was = car.steer;
      raceStep(race, input, STEP); race.events.length = 0; ticks++;
      if (race.phase !== 'run' || car.pull) continue;
      // the steering's smoothing, written out again: the stick is reached at 14 a second
      const steer = was + Math.max(-14 * STEP, Math.min(14 * STEP, input.steer - was));
      assert.equal(car.steer, steer);
      const ang = car.steer * lock + car.aid;
      assert.equal(car.steerAngle, Math.max(-RALLY_CAR.maxLock, Math.min(RALLY_CAR.maxLock, ang)), `tick ${ticks}`);
      if (!aids) assert.equal(car.aid, 0);
      most = Math.max(most, Math.abs(car.aid));
    }
    if (aids) assert.ok(most > 0.5 * Math.PI / 180, `the aid turned the wheels by ${most * 180 / Math.PI}° at most`);
  }
});

test('the steering chain\'s bars: with no aid the steering and the wheels are the same bar; the words are signed', () => {
  const race = createRace(generateStage(STAGES[0]!), RALLY_CAR, EARTH, { aids: true, auto: true }), car = race.car;
  car.steer = 0.25; car.aid = 0; car.steerAngle = 0.25 * steerLock(car, car.speedF);
  const s = steeringOf(car, 0.4, 0.3, 9), bar = (l: string) => s.bars.find(b => b.label === l)!;
  assert.equal(bar('Stick').share, 0.4); assert.equal(bar('Asked').share, 0.3);
  assert.ok(Math.abs(bar('Wheels').share - bar('Steer').share) < 1e-12);
  assert.equal(bar('Aid').share, 0);
  assert.ok(Math.abs(bar('Drawn').share - car.steerAngle * 9 / Math.PI) < 1e-12, 'the drawn wheel, on the scale of a half turn');
  assert.equal(angleText(-0.1), '−5.7°'); assert.equal(angleText(0), '0.0°'); assert.equal(shareText(0.256), '+0.26');
});

test('the steering aid\'s share as an option: at the share as built the run is the same to the last bit; at another the aid is in proportion', () => {
  const st = generateStage(STAGES[0]!);
  const same = (x: Race, y: Race): boolean => Buffer.from(fullState(x.car)).equals(Buffer.from(fullState(y.car)));
  const built = createRace(st, RALLY_CAR, EARTH, { aids: true, auto: true }), named = createRace(st, RALLY_CAR, EARTH, { aids: true, auto: true, aid: AID_PAD });
  for (let t = 0; t < 2400; t++) {
    raceStep(built, built.phase === 'run' ? autoDrive(built.car, built.pace, 0.9) : IDLE, STEP); raceStep(named, named.phase === 'run' ? autoDrive(named.car, named.pace, 0.9) : IDLE, STEP);
    assert.ok(same(built, named), `tick ${t}`);
  }
  // with the same inputs, the first step in which the aid works: there the aid is in proportion to its share
  for (const share of [0.08, 0]) {
    const a = createRace(st, RALLY_CAR, EARTH, { aids: true, auto: true }), b = createRace(st, RALLY_CAR, EARTH, { aids: true, auto: true, aid: share });
    let t = 0;
    while (same(a, b) && t++ < 2400) { const input = a.phase === 'run' ? autoDrive(a.car, a.pace, 0.9) : IDLE; raceStep(a, input, STEP); raceStep(b, input, STEP); }
    assert.ok(Math.abs(a.car.aid) > 0, `the runs parted at tick ${t}, where the aid works`);
    assert.ok(Math.abs(b.car.aid - a.car.aid * share / AID_PAD) < 1e-15, `at ${share}: ${b.car.aid} against ${a.car.aid * share / AID_PAD}`);
  }
});
