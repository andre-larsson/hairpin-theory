// A run as a table (src/game/trace.ts): a race's trace and the record's table of the same run have the same numbers
// under the same names, the record's to what its 32-bit floats hold.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRace, raceStep } from '../src/game/race.ts';
import { createRecording, record } from '../src/game/replay.ts';
import { STEP } from '../src/game/stepper.ts';
import { RECORD_COLUMNS, TRACE_COLUMNS, recordTable, traceRow } from '../src/game/trace.ts';
import { EARTH } from '../src/sim/environment.ts';
import type { Input } from '../src/sim/physics.ts';
import { DOME_STAGES } from '../src/sim/stage.ts';
import { ELECTRIC } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';
import { autopilot } from './support.ts';

const IDLE: Input = { steer: 0, throttle: 0, brake: 0, handbrake: false, analog: false };

test('a race\'s trace and its record\'s table: a row a tick, and the columns they share hold the same numbers', () => {
  const race = createRace(generateStage(DOME_STAGES.find(d => d.id === 'basalt-yard')!), ELECTRIC, EARTH, { aids: true, auto: true }), rec = createRecording(race.car), driver = autopilot(0.9);
  const trace = [TRACE_COLUMNS.join(',')];
  for (let tick = 0; tick < 2400; tick++) {
    raceStep(race, race.phase === 'run' ? driver(race) : IDLE, STEP);
    record(rec, race); trace.push(traceRow(race, tick)); race.events.length = 0;
  }
  const table = recordTable(rec).trimEnd().split('\n');
  assert.equal(table.length, rec.ticks + 1); assert.equal(trace.length, rec.ticks + 1);
  assert.equal(table[0], RECORD_COLUMNS.join(','));
  assert.deepEqual(TRACE_COLUMNS.slice(0, RECORD_COLUMNS.length), RECORD_COLUMNS, 'the record\'s columns come first in a trace, in the same order');
  const rows = (lines: string[]) => lines.slice(1).map(l => l.split(','));
  const a = rows(trace), b = rows(table);
  assert.ok(a.every(r => r.length === TRACE_COLUMNS.length) && b.every(r => r.length === RECORD_COLUMNS.length), 'every row has a cell for each column');
  // a float holds a place 10 km out to a millimetre, and the rest to about seven digits
  const by: Record<string, number> = { x: 2e-3, y: 2e-3, z: 2e-3, s: 2e-3, rpm: 0.05 };
  let compared = 0;
  for (let t = 0; t < a.length; t += 7) {
    RECORD_COLUMNS.forEach((name, k) => {
      const x = a[t]![k]!, y = b[t]![k]!;
      if (name === 'phase') { assert.equal(x, y, `tick ${t} ${name}`); return; }
      // the car's own axes are its last substep's, the replay's the tick's: what is along the car is a little off
      const most = by[name] ?? (name === 'speedF' ? 0.05 + 0.02 * Math.abs(+x) : 2e-4 * (1 + Math.abs(+x)));
      assert.ok(Math.abs(+x - +y) <= most, `tick ${t} ${name}: ${x} in the trace, ${y} in the record`);
      compared++;
    });
  }
  assert.ok(compared > 10000);
  // the trace's numbers of the car itself: the steering before the aid, the aid, a tyre's forces within its grip
  const col = (name: string): number[] => a.map(r => +r[TRACE_COLUMNS.indexOf(name)]!);
  const fl = col('fl_fLong'), fs = col('fl_fSide'), fm = col('fl_fMax');
  assert.ok(col('aid').some(v => v !== 0) && fm.some(v => v > 0));
  assert.ok(fm.every((m, i) => Math.hypot(fl[i]!, fs[i]!) <= m * (1 + 1e-6) + 1e-3));
});
