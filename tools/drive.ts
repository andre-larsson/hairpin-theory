// Drives whole races in Node, on every core at once, and says how each went: for measuring how the cars do on a
// world, under a gravity or in an air that the tests do not hold. Each race runs in a worker thread; a race is the
// same raceStep as the page's and the tests'.
//
//   node tools/drive.ts [--world earth|moon|mars|titan|lhs1140b] [--gravity 19.62] [--air 2.4] [--temperature 250]
//                       [--setup earth] [--pack none]
//                       [--cars rally-car,electric] [--stages north-cut,crater-ring] [--drivers auto,keys]
//                       [--auto 0.9] [--keys 0.85] [--wing 0.6] [--weather clear|rain|fog|dust] [--hour day|low|night]
//                       [--reverse]
//
// --gravity, --air and --temperature change the world's (in m/s², kg/m³ and K; src/sim/environment.ts: ownWorld, as the page's own
// world): air of another density than the world's is taken to be the same gas, with its oxygen in proportion. A
// world with no air is given air with no oxygen (this tool's alone, for measuring: on the page such a world keeps
// none). Each car is set up for the gravity, unless --setup earth. The
// courses under a dome have Earth's air whatever --air says. The autopilot drives at --auto of the pace, and the
// driver with keys (test/support.ts: each input all or nothing; it presses R when the car has gone nowhere for four
// seconds) at --keys; both with aids and the automatic gearbox. --pack none drives the electric car with a pack
// whose heat is not followed (the car as it was before its pack had one). --wing fits every car with the rear wing at that setting,
// from 0 (flat) to 1 (steepest). --weather and --hour drive in those conditions where they are offered (rain and fog on Earth's open
// stages, rain not on snow; dust on those of Mars, where it changes the light only): elsewhere the course is driven in a clear day, as the page would. --reverse drives each
// course the other way (a course's id with -reverse, in --stages, drives that one the other way). The courses on the
// world's landforms are driven with the rest.
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { createRace, raceStep } from '../src/game/race.ts';
import { STEP } from '../src/game/stepper.ts';
import { HOURS, WEATHERS, WORLDS, inConditions, offered, ownWorld, underDome, type Conditions, type Environment } from '../src/sim/environment.ts';
import { packGive } from '../src/sim/physics.ts';
import { COURSES, LAND_STAGES, otherWay } from '../src/sim/stage.ts';
import { VEHICLES, setUpFor, withWing } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';
import { autopilot, keysDriver } from '../test/support.ts';

interface Job { world: Environment; conditions: Conditions; car: string; stage: string; driver: 'auto' | 'keys'; skill: number; setup: boolean; wing: number; pack: boolean }
interface Result { job: Job; refused?: string; pace: number; time: number | null; resets: number; hits: number; damage: number; brake: number; motor: number; top: number; tyre: number; used: number; pack: [start: number, end: number]; give: number; seconds: number }


function drive(job: Job): Result {
  const started = performance.now();
  const all = [...COURSES, ...LAND_STAGES], def = all.find(d => d.id === job.stage) ?? otherWay(all.find(d => d.id + '-reverse' === job.stage)!), found = VEHICLES.find(v => v.id === job.car)!,
    base = withWing(job.pack || found.powertrain !== 'electric' || !found.battery ? found : { ...found, battery: { ...found.battery, heat: undefined } }, job.wing);
  const c = job.conditions, env = def.dome ? underDome(job.world)
    : inConditions(job.world, offered(job.world, def.surface, false, c));
  let race;
  try { race = createRace(generateStage(def, job.world.land), job.setup ? setUpFor(base, job.world.gravity) : base, env, { aids: true, auto: true }); }
  catch (e) { return { job, refused: (e as Error).message, pace: 0, time: null, resets: 0, hits: 0, damage: 0, brake: 0, motor: 0, top: 0, tyre: 0, used: 0, pack: [0, 0], give: 1, seconds: 0 }; }
  const driver = job.driver === 'auto' ? autopilot(job.skill) : keysDriver(job.skill);
  const IDLE = { steer: 0, throttle: 0, brake: 0, handbrake: false, analog: false };
  let ticks = 0, resets = 0, hits = 0, brake = 0, motor = 0, top = 0, tyre = race.car.wheel[0].tyreTemp, give = 1;
  const pack0 = race.car.packTemp;
  const charge = race.car.charge;
  while (race.phase !== 'done' && ticks < 200000) {
    raceStep(race, race.phase === 'run' ? driver(race) : IDLE, STEP); ticks++;
    for (const e of race.events) { if (e.type === 'reset') resets++; else if (e.type === 'hit' && !e.ground) hits++; }
    race.events.length = 0;
    const c = race.car;
    for (const w of c.wheel) { brake = Math.max(brake, w.brakeTemp); tyre = Math.max(tyre, w.tyreTemp); }
    motor = Math.max(motor, c.motorTemp[0], c.motorTemp[1]); top = Math.max(top, c.speed); give = Math.min(give, packGive(c));
  }
  return { job, pace: race.pace.refTime, time: race.result?.time ?? null, resets, hits, damage: race.car.damage, brake, motor, top, tyre, used: (charge - race.car.charge) / 3.6e6, pack: [pack0, race.car.packTemp], give, seconds: (performance.now() - started) / 1000 };
}

if (!isMainThread) {
  parentPort!.on('message', (job: Job | null) => { if (job) parentPort!.postMessage(drive(job)); else process.exit(0); });
} else {
  const args = process.argv.slice(2), arg = (name: string): string | undefined => args.includes(name) ? args[args.indexOf(name) + 1] : undefined;
  const list = (name: string, all: string[]): string[] => { const v = arg(name); if (!v) return all; const got = v.split(','); for (const x of got) if (!all.includes(x)) throw new Error(`${name}: no ${x} in ${all.join(', ')}`); return got; };
  const base = WORLDS.find(w => w.id === (arg('--world') ?? 'earth'));
  if (!base) throw new Error('--world: one of ' + WORLDS.map(w => w.id).join(', '));
  const gravity = arg('--gravity') ? Number(arg('--gravity')) : base.gravity, air = arg('--air') ? Number(arg('--air')) : base.airDensity;
  // a world with no air has no gas of its own to thicken: here, and not on the page, it is given air with no oxygen
  const own = ownWorld(base, gravity, air, arg('--temperature') ? Number(arg('--temperature')) : base.temperature);
  const world: Environment = base.airDensity > 0 || !(air > 0) ? own : { ...own, id: own.id + '-a' + air, airDensity: air };
  const weather = arg('--weather') ?? 'clear', hour = arg('--hour') ?? 'day';
  if (!WEATHERS.includes(weather as never) || !HOURS.includes(hour as never)) throw new Error(`--weather: ${WEATHERS.join(', ')}; --hour: ${HOURS.join(', ')}`);
  const conditions = { weather, hour } as Conditions;
  const jobs: Job[] = [];
  // the courses, and those on the world's landforms (stage.ts: LAND_STAGES), each also the other way (its id with
  // -reverse); --reverse turns every one
  const courses = [...COURSES, ...LAND_STAGES.filter(d => d.world === base.id)];
  const named = list('--stages', [...COURSES, ...LAND_STAGES].flatMap(d => [d.id, d.id + '-reverse'])), stages = (arg('--stages') ? named : courses.map(d => d.id)).map(id => args.includes('--reverse') && !id.endsWith('-reverse') ? id + '-reverse' : id);
  for (const car of list('--cars', VEHICLES.map(v => v.id))) for (const stage of stages)
    for (const driver of list('--drivers', ['auto', 'keys']) as ('auto' | 'keys')[])
      jobs.push({ world, conditions, car, stage, driver, skill: Number(arg('--' + driver) ?? (driver === 'auto' ? 0.9 : 0.85)), setup: arg('--setup') !== 'earth', wing: Number(arg('--wing') ?? -1), pack: arg('--pack') !== 'none' });

  console.log(`${inConditions(world, conditions).id}: gravity ${world.gravity} m/s², air ${world.airDensity} kg/m³, oxygen ${world.oxygen.toPrecision(3)} kg/m³, ${inConditions(world, conditions).temperature} K; `
    + `${jobs.length} races on ${Math.min(jobs.length, availableParallelism())} threads; each car set up for ${jobs[0]?.setup ? 'this gravity' : 'Earth'}${jobs[0] && jobs[0].wing >= 0 ? `, with the wing at ${jobs[0].wing}` : ''}`);
  const results: Result[] = [], started = performance.now();
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(jobs.length, availableParallelism()) }, () => new Promise<void>((done, fail) => {
    const w = new Worker(new URL(import.meta.url));
    const give = (): void => { w.postMessage(next < jobs.length ? jobs[next++]! : null); };
    w.on('message', (r: Result) => { results.push(r); give(); });
    w.on('error', fail); w.on('exit', () => done());
    give();
  })));
  const C = (k: number): string => (k - 273.15).toFixed(0).padStart(4) + ' °C';
  results.sort((a, b) => jobs.indexOf(jobs.find(j => j.car === a.job.car && j.stage === a.job.stage && j.driver === a.job.driver)!) - jobs.indexOf(jobs.find(j => j.car === b.job.car && j.stage === b.job.stage && j.driver === b.job.driver)!));
  console.log('car        course       driver      time / pace  resets  hits  damage  hottest brake  motor  top speed  hottest tyre  battery used     time  the pack, start to end  gives least');
  for (const r of results) {
    if (r.refused) { console.log([r.job.car.padEnd(10), r.job.stage.padEnd(12), `${r.job.driver} ${r.job.skill}`.padEnd(11), 'does not run here'].join('  ')); continue; }
    console.log([r.job.car.padEnd(10), r.job.stage.padEnd(12), `${r.job.driver} ${r.job.skill}`.padEnd(11), (r.time === null ? 'no finish' : (r.time / r.pace).toFixed(3)).padStart(11),
      String(r.resets).padStart(6), String(r.hits).padStart(5), r.damage.toFixed(2).padStart(7), C(r.brake).padStart(14), C(r.motor), (r.top.toFixed(1) + ' m/s').padStart(10), C(r.tyre).padStart(12),
      (r.job.car === 'electric' ? r.used.toFixed(2) + ' kWh' : '–').padStart(12), (r.time === null ? '–' : r.time.toFixed(1) + ' s').padStart(7),
      (r.job.car === 'electric' && r.job.pack ? `${C(r.pack[0])} to ${C(r.pack[1])}` : '–').padStart(22), (r.job.car === 'electric' && r.job.pack ? r.give.toFixed(2) : '–').padStart(11)].join('  '));
  }
  console.log(`${((performance.now() - started) / 1000).toFixed(1)} s, against ${results.reduce((t, r) => t + r.seconds, 0).toFixed(0)} s one after another`);
}
