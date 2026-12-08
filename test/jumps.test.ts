// A jump called by the speed and the gravity (src/sim/pace.ts: Pace.jumps; stage.ts: liftSpeed; race.ts: callsOf):
// a car leaves the ground at the top of a crest where v²κ > g, the pace calls a crest a jump where it takes it faster
// than that, and takes any other crest slower, and the race's calls follow the pace.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRace } from '../src/game/race.ts';
import { STEP } from '../src/game/stepper.ts';
import { EARTH, MOON } from '../src/sim/environment.ts';
import { CREST_SPEED, JUMP_SPEED, buildPace } from '../src/sim/pace.ts';
import { carStep, makeCar, placeCar } from '../src/sim/physics.ts';
import { COURSES, DS, STAGES, liftSpeed, roadAt } from '../src/sim/stage.ts';
import { ELECTRIC, RALLY_CAR, setUpFor } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';

const st = generateStage(STAGES[0]!);

/** Whether the car, rolling straight at a crest at v with nothing pressed, has every wheel off the ground near its top. */
function flies(env: typeof EARTH, v: number, k: number): boolean {
  const s = env === EARTH ? st : generateStage(STAGES[0]!, env.land), c = makeCar(s, setUpFor(ELECTRIC, env.gravity), env), crest = s.crests[k]!;
  placeCar(c, crest.s - 40, 0);
  const q = roadAt(s, crest.s - 40); c.vel = [q.tx * v, 0, q.tz * v];
  for (const w of c.wheel) w.omega = v / c.spec.R;
  for (let t = 0; t < 60 / STEP && c.s < crest.s + 10; t++) {
    carStep(c, { steer: 0, throttle: 0, brake: 0, handbrake: false, analog: true }, STEP, { aids: true, auto: true });
    if (Math.abs(c.s - crest.s) < crest.w / 2 && c.wheel.every(w => !w.contact)) return true;
  }
  return false;
}

test('a car leaves the ground at the top of a crest above √(g/κ), and keeps it below, on Earth and on the Moon', () => {
  const k = st.crests.findIndex(c => !c.corner);
  for (const env of [EARTH, MOON]) {
    const lift = liftSpeed(st.crests[k]!, env.gravity);
    assert.ok(flies(env, lift * 1.2, k), `${env.id}: at 1.2 times ${lift.toFixed(1)} m/s it flies`);
    assert.ok(!flies(env, lift * 0.8, k), `${env.id}: at 0.8 times it does not`);
  }
});

test('the pace calls a crest a jump where it takes it faster than that, and takes any other crest slower', () => {
  for (const def of COURSES) {
    const s = generateStage(def);
    for (const [env, v] of [[EARTH, RALLY_CAR], [MOON, setUpFor(ELECTRIC, MOON.gravity)]] as const) {
      const p = buildPace(env === EARTH ? s : generateStage(def, env.land), v, env), scale = Math.sqrt(env.gravity / EARTH.gravity);
      s.crests.forEach((c, k) => {
        const at = p.vref[Math.round(c.s / DS)]!, lift = liftSpeed(c, env.gravity);
        if (p.jumps[k]) assert.ok(at > lift && at <= JUMP_SPEED * scale * (1 + 1e-6), `${def.id}, ${env.id}: the jump at ${c.s.toFixed(0)}, ${at.toFixed(2)} against ${lift.toFixed(2)}`);
        else assert.ok(at <= Math.min(CREST_SPEED * scale, lift) * (1 + 1e-6), `${def.id}, ${env.id}: the crest at ${c.s.toFixed(0)}, ${at.toFixed(2)} against ${lift.toFixed(2)}`);
      });
    }
  }
  // under another gravity the same crests are jumps, where neither a corner nor the car sets the speed: on the
  // reference's stages, the four-wheel-drive car on Earth and the electric car on the Moon
  for (const def of STAGES) {
    const s = generateStage(def), earth = buildPace(s, RALLY_CAR, EARTH), moon = buildPace(generateStage(def, MOON.land), setUpFor(ELECTRIC, MOON.gravity), MOON);
    s.crests.forEach((c, k) => { if (!c.corner) assert.equal(moon.jumps[k], earth.jumps[k], `${def.id}: the crest at ${c.s.toFixed(0)}`); });
  }
});

test('the race calls the pace\'s jumps: JUMP for a crest, OVER JUMP for a corner over one', () => {
  for (const def of STAGES) {
    const s = generateStage(def), race = createRace(s, RALLY_CAR, EARTH, { aids: true, auto: true });
    s.crests.forEach((c, k) => {
      const note = race.notes.find(n => n.crest === k)!;
      if (c.corner) assert.equal(note.sub.includes('OVER JUMP'), race.pace.jumps[k], `${def.id}: the corner over ${c.s.toFixed(0)}`);
      else assert.equal(note.text, race.pace.jumps[k] ? 'JUMP' : 'CREST', `${def.id}: the crest at ${c.s.toFixed(0)}`);
    });
    // the stage's own notes do not say: a crest is a crest until a car's pace calls it
    assert.ok(s.notes.every(n => n.text !== 'JUMP' && !n.sub.includes('OVER JUMP')));
  }
});
