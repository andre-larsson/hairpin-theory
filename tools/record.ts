// Records the reference: the three stages on Earth with the four-wheel-drive car, as this simulation and these race
// rules drive them (test/record.ts says what is in it). The tests hold the code to it, tick for tick and to the
// last bit, so record it again only on purpose: when a change is meant to change how the car drives, and say so in
// the commit.
//
//   node tools/record.ts            write test/fixtures/reference-earth.json
//   node tools/record.ts --check    record again and fail if the file would change
//
// The numbers hold for the JavaScript engine that recorded them (the file records it), so record and test on the
// Node version in .nvmrc.
import { readFileSync, writeFileSync } from 'node:fs';
import { FILE, record, serialize } from '../test/record.ts';

const check = process.argv.includes('--check'), reference = record(), text = serialize(reference);
for (const s of reference.stages) {
  console.log(s.id.padEnd(11), 'finish tick', s.drive.finishTick, ' events in the drive', s.drive.events.length, ' shifts', s.drive.events.filter(e => e[1] === 'shift').length);
  for (const r of s.races) console.log('  race ' + r.name.padEnd(10), 'GO at tick', r.goTick + ', finish at', r.finishTick + ', result at', r.doneTick + ', time', r.time.toFixed(3), '+', r.penalty, 's, splits', r.splits.map(x => x.toFixed(2)).join(' '), ' events', r.events.length);
  for (const r of s.runs) console.log('  ' + r.name.padEnd(13), r.ticks + ' ticks,', r.events.filter(e => e[1] === 'hit' && !e[3]).length, 'obstacle hits,', r.events.filter(e => e[1] === 'hit' && e[3]).length, 'ground hits,', r.events.filter(e => e[1] === 'shift').length, 'shifts, damage', (r.checkpoints.at(-1)![14] as number).toFixed(3));
}
let old = '';
try { old = readFileSync(FILE, 'utf8'); } catch { /* no file yet */ }
// the Node that recorded it is not a change to what it holds
const same = (a: string, b: string): boolean => { const x = JSON.parse(a), y = JSON.parse(b); x.source = y.source = null; return JSON.stringify(x) === JSON.stringify(y); };
if (check) {
  if (!old || !same(old, text)) { console.error('the reference would change: ' + (old ? 'the recording differs from the file' : 'there is no file')); process.exit(1); }
  console.log('the reference is unchanged');
} else { writeFileSync(FILE, text); console.log('wrote  test/fixtures/reference-earth.json', (text.length / 1024).toFixed(0) + ' KB'); }
