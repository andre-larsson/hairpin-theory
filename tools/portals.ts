// node tools/portals.ts [--tracks world-line,world-hops] [--cars electric,fan] [--for own,moon,mars,earth,titan,lhs1140b]
//                       [--drivers auto,keys] [--auto 0.9] [--keys 0.85] [--noise 3] [--set wing=0.5,springs=1,drive=2] [--sweep]
//
// Drives a portal track whole (src/game/portals.ts), from the count to the finish, as the page does: one car through
// every world (src/game/choice.ts: resolve), driven by the tests' two drivers (test/support.ts), the autopilot at --auto
// of the pace and the keys driver at --keys, both with the aids on; each stuck car is put back by the driver, as the
// tests do. For each track, each car that runs it, and each world it is built for (Choice.builtFor; own: as it is
// built; a car made for one world is driven as built alone), it prints the time on each world, the whole, the resets
// on each world and the portals missed. --noise n drives each also at n − 1 more skills a ten-thousandth either side,
// as docs/notes/menu-recommend.md measured the noise; the summary is the median of them. --set gives every run more of
// the choice: the aero kit (wing), the driver's setup (ride, springs, brakes, diff, gearing, whole steps), fans and
// drive. --sweep drives, besides, each other step of each of those, one at a time (the kit's, each of the five
// settings' from −2 to 2, a fan car's fan force and an electric car's motors and battery). On every core.
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { FIRST_CHOICE, rallyRuns, resolve, type Choice } from '../src/game/choice.ts';
import { buildTrack, goThrough, legRace, legTimes } from '../src/game/portals.ts';
import { raceStep } from '../src/game/race.ts';
import { PORTAL_TRACKS } from '../src/game/rally.ts';
import { STEP } from '../src/game/stepper.ts';
import { WORLDS } from '../src/sim/environment.ts';
import { CARS, DRIVE_STEPS, FAN_FORCES, KIT_BUILT, TUNE_KEYS, TUNE_MOST } from '../src/sim/vehicle.ts';
import { KIT_STEPS } from '../src/game/choice.ts';
import { autopilot, keysDriver } from '../test/support.ts';

interface Job { track: string; car: string; builtFor: string; driver: 'auto' | 'keys'; skill: number; set: Partial<Choice> }
interface Result { job: Job; refused: boolean; legs: number[]; resets: number[]; missed: number; time: number | null; damage: number; seconds: number }

const IDLE = { steer: 0, throttle: 0, brake: 0, handbrake: false, analog: false };
/** A setting in a word: "springs 1", "wing 0", or "as set" for none. */
const setText = (set: Partial<Choice>): string => Object.entries(set).map(([k, v]) => `${k} ${v}`).join(', ') || 'as set';
/** The most a run is driven, s of the clock: an hour. */
const MOST = 3600;

function drive(job: Job): Result {
  const started = performance.now(), def = PORTAL_TRACKS.find(x => x.id === job.track)!;
  const choice: Choice = { ...FIRST_CHOICE, rally: def.id, car: job.car, builtFor: job.builtFor, ...job.set };
  const r0 = resolve(choice);
  if (r0.base.id !== job.car || r0.refused.has(job.car)) return { job, refused: true, legs: [], resets: [], missed: 0, time: null, damage: 0, seconds: 0 };
  const track = buildTrack(rallyRuns(choice, def).flat()), opt = { aids: true, auto: true };
  const driver = job.driver === 'auto' ? autopilot(job.skill) : keysDriver(job.skill);
  const resets = track.runs.map(() => 0);
  let r = legRace(track, 0, opt), k = 0, missed = 0, ticks = 0;
  while (r.phase !== 'done' && ticks++ < MOST / STEP) {
    raceStep(r, r.phase === 'run' ? driver(r) : IDLE, STEP);
    for (const e of r.events) if (e.type === 'reset') resets[k]!++;
    r.events.length = 0;
    if (r.out) { if (r.out === 'missed') missed++; const on = legRace(track, ++k, opt); goThrough(r, on); r = on; }
  }
  const time = r.result ? r.result.time : null;
  return { job, refused: false, legs: r.result ? legTimes(r.result.splits, r.result.time) : [], resets, missed, time, damage: r.car.damage, seconds: (performance.now() - started) / 1000 };
}

if (!isMainThread) parentPort!.on('message', (job: Job | null) => { if (!job) process.exit(0); parentPort!.postMessage(drive(job)); });
else {
  const args = process.argv.slice(2), arg = (k: string): string | undefined => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
  const list = (k: string, or: string[]): string[] => arg(k)?.split(',') ?? or;
  const tracks = list('--tracks', PORTAL_TRACKS.map(x => x.id)), noise = Number(arg('--noise') ?? 1);
  const set: Partial<Choice> = Object.fromEntries((arg('--set') ?? '').split(',').filter(Boolean).map(kv => { const [k, v] = kv.split('='); return [k!, Number(v)]; }));
  for (const t of tracks) if (!PORTAL_TRACKS.some(x => x.id === t)) throw new Error(`--tracks: ${PORTAL_TRACKS.map(x => x.id).join(', ')}`);
  const fors = list('--for', ['own', ...WORLDS.map(w => w.id)]);
  for (const f of fors) if (f !== 'own' && !WORLDS.some(w => w.id === f)) throw new Error(`--for: own, ${WORLDS.map(w => w.id).join(', ')}`);
  const jobs: Job[] = [];
  for (const track of tracks) for (const car of list('--cars', CARS.map(v => v.id))) {
    const v = CARS.find(x => x.id === car);
    if (!v) throw new Error(`--cars: ${CARS.map(x => x.id).join(', ')}`);
    // the setting asked, and with --sweep each other step of each setting, one at a time
    const sets: Partial<Choice>[] = [set, ...(!args.includes('--sweep') ? [] : [
      ...KIT_STEPS.map(([, w]) => w).filter(w => w !== (set.wing ?? KIT_BUILT)).map(wing => ({ ...set, wing })),
      ...TUNE_KEYS.flatMap(k => Array.from({ length: 2 * TUNE_MOST + 1 }, (_, i) => i - TUNE_MOST).filter(n => n !== (set[k] ?? 0)).map(n => ({ ...set, [k]: n }))),
      ...(v.fan ? FAN_FORCES.filter(f => f !== (set.fans ?? 1)).map(fans => ({ ...set, fans })) : []),
      ...(v.powertrain === 'electric' ? DRIVE_STEPS.filter(d => d !== (set.drive ?? 1)).map(drive => ({ ...set, drive })) : []),
    ])];
    // (a car made for one world is driven as it is built; the world that is its own is "own")
    for (const f of v.home ? ['own'] : fors.filter(f => f === 'own' || WORLDS.find(w => w.id === f)!.gravity !== v.setupGravity))
      for (const one of sets) for (const driver of list('--drivers', ['auto', 'keys']) as Job['driver'][]) {
        const skill = Number(arg('--' + driver) ?? (driver === 'auto' ? 0.9 : 0.85));
        for (let i = 0; i < noise; i++) jobs.push({ track, car, builtFor: f === 'own' ? '' : f, driver, skill: skill + (i ? (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 1e-4 : 0), set: one });
      }
  }
  console.log(`${jobs.length} runs on ${Math.min(jobs.length, availableParallelism())} threads${Object.keys(set).length ? '; with ' + Object.entries(set).map(([k, v]) => `${k} ${v}`).join(', ') : ''}`);
  const results: Result[] = [], started = performance.now();
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(jobs.length, availableParallelism()) }, () => new Promise<void>((done, fail) => {
    const w = new Worker(new URL(import.meta.url));
    const give = (): void => { w.postMessage(next < jobs.length ? jobs[next++]! : null); };
    w.on('message', (r: Result) => { results.push(r); give(); });
    w.on('error', fail); w.on('exit', () => done());
    give();
  })));
  results.sort((a, b) => jobs.indexOf(a.job) - jobs.indexOf(b.job));
  const median = (xs: number[]): number => { const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2; };
  console.log('track       car          built for  driver       each world, s                      whole, s  resets on each   missed  damage');
  for (const r of results) {
    const head = [r.job.track.padEnd(10), r.job.car.padEnd(11), (r.job.builtFor || 'own').padEnd(9), setText(r.job.set).padEnd(12), `${r.job.driver} ${r.job.skill.toFixed(4)}`.padEnd(11)].join('  ');
    if (r.refused) { console.log(head + '  does not run here'); continue; }
    console.log([head, r.legs.map(x => x.toFixed(1).padStart(6)).join(' ').padEnd(34), (r.time === null ? 'no finish' : r.time.toFixed(1)).padStart(9), r.resets.join(' ').padEnd(15), String(r.missed).padStart(6), r.damage.toFixed(2).padStart(7)].join('  '));
  }
  // the median of each car, world it is built for and driver over its runs
  console.log('\nmedian       car          built for  setting       driver  whole, s   each world, s                        runs with a reset, resets in all, unfinished');
  const groups = new Map<string, Result[]>();
  for (const r of results) if (!r.refused) { const k = [r.job.track, r.job.car, r.job.builtFor || 'own', setText(r.job.set), r.job.driver].join('|'); groups.set(k, [...groups.get(k) ?? [], r]); }
  for (const [k, rs] of groups) {
    const [track, car, f, one, driver] = k.split('|'), done = rs.filter(r => r.time !== null);
    const each = done.length ? done[0]!.legs.map((_, i) => median(done.map(r => r.legs[i]!))) : [];
    console.log([track!.padEnd(11), car!.padEnd(11), f!.padEnd(9), one!.padEnd(12), driver!.padEnd(6), (done.length ? median(done.map(r => r.time!)).toFixed(1) : '–').padStart(8),
      each.map(x => x.toFixed(1).padStart(6)).join(' ').padEnd(35), `${rs.filter(r => r.resets.some(n => n > 0)).length} of ${rs.length}, ${rs.reduce((n, r) => n + r.resets.reduce((a, b) => a + b, 0), 0)}, ${rs.length - done.length}`].join('  '));
  }
  console.log(`${((performance.now() - started) / 1000).toFixed(1)} s, against ${results.reduce((t, r) => t + r.seconds, 0).toFixed(0)} s one after another`);
}
