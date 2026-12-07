// The autopilot on the bare land of a world (src/sim/land.ts), in the electric car set up for it: every stage to the
// finish with no reset and no damage. A file for each world (land-drive-*.test.ts) runs this, so that they run at once.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRace } from '../src/game/race.ts';
import type { Environment } from '../src/sim/environment.ts';
import { STAGES } from '../src/sim/stage.ts';
import { ELECTRIC, setUpFor } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';
import { autopilot, runRace } from './support.ts';

/** `damage`: what a scrape of the body may cost, where the gravity is heavier than the bump stops were made for. */
export function driveBareLand(world: Environment, damage = 0): void {
  for (const def of STAGES) test(`on the bare land of ${world.id}, the autopilot drives ${def.id} to the finish in the electric car`, () => {
    const r = createRace(generateStage(def, world.land), setUpFor(ELECTRIC, world.gravity), world, { aids: true, auto: true }), { resets } = runRace(r, autopilot(0.9));
    assert.ok(r.result, 'finished');
    assert.equal(resets, 0); assert.ok(r.car.damage <= damage, `damage ${r.car.damage}`);
    const k = r.result.time / r.pace.refTime;
    assert.ok(k > 1.08 && k < 1.2, `${k.toFixed(3)} times the pace`);
  });
}
