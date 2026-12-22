// Drives whole races in Node, on every core at once, and says how each went: for measuring how the cars do on a
// world, under a gravity or in an air that the tests do not hold. Each race runs in a worker thread; a race is the
// same raceStep as the page's and the tests'.
//
//   node tools/drive.ts [--world earth|moon|mars|titan|lhs1140b] [--gravity 19.62] [--air 2.4] [--temperature 250]
//                       [--setup earth] [--pack none]
//                       [--cars rally-car,electric] [--stages north-cut,crater-ring] [--drivers auto,keys]
//                       [--auto 0.9] [--keys 0.85] [--wing 0.6|off] [--weather clear|rain|fog|dust] [--hour day|low|night]
//                       [--reverse] [--ride 1] [--springs -2] [--brakes 2] [--diff -1] [--gearing 1] [--air-pace]
//                       [--aids 0] [--aid 0.2] [--antilag] [--fans 2] [--fan-level 0.5] [--drive 2] [--still] [--hits] [--trace out/run.csv]
//
// --gravity, --air and --temperature change the world's (in m/s², kg/m³ and K; src/sim/environment.ts: ownWorld, as the page's own
// world): air of another density than the world's is taken to be the same gas, with its oxygen in proportion. A
// world with no air is given air with no oxygen (this tool's alone, for measuring: on the page such a world keeps
// none). Each car is set up for the gravity, unless --setup earth. The
// courses under a dome have Earth's air whatever --air says. The autopilot drives at --auto of the pace, and the
// driver with keys (test/support.ts: each input all or nothing; it presses R when the car has gone nowhere for four
// seconds) at --keys; both with aids and the automatic gearbox. --pack none drives the electric car with a pack
// whose heat is not followed (the car as it was before its pack had one). --wing sets every car's aero kit at that setting,
// from 0 (its wing flat) to 1 (steepest), or off (src/sim/vehicle.ts: withKit); with none, as built (KIT_BUILT). --weather and --hour drive in those conditions where they are offered (rain and fog on Earth's open
// stages, rain not on snow; dust on those of Mars, where it changes the light only): elsewhere the course is driven in a clear day, as the page would. --reverse drives each
// course the other way (a course's id with -reverse, in --stages, drives that one the other way). The courses on the
// world's landforms are driven with the rest. --ride, --springs, --brakes, --diff and --gearing give every car the
// driver's setup (src/sim/vehicle.ts: Tune), each a whole step from −2 to 2, put on after the setup for the gravity and
// the wing, as the page's choice does (src/game/choice.ts: resolve). --air-pace has both drivers go by reference speeds
// that know the car's air (airPace, below), where the page's know none: for measuring what a wing gives a driver who
// uses its grip (docs/notes/menu-recommend.md). For testing the handling (docs/notes/testing.md): --aids 0 drives with
// no aids (no steering aid, no brake aid, no traction control), and --aid the steering aid's share for an analog
// driver, the autopilot, in place of AID_PAD (src/sim/physics.ts), as the page's ?aids=0 and ?aid do; --antilag drives a car that has a turbo with its anti-lag on. --fans builds the fan car for its fans
// pressing with that share of their force, held to what the air allows, as the setup's Fan force does (src/game/choice.ts: fansIn); --fan-level drives it with its fans at that
// setting from the start (0, 0.5 or 1: the driver's button), which the drivers' reference speeds do not know. --drive gives an
// electric car's motors that share of the power it has for the gravity, and a pack to match, as the setup's Motors does
// (src/sim/vehicle.ts: withDrive). --still drives in still air, as the page's ?wind=0; without it the wind pushes the car, as on the page. --hits lists
// after each race the hits that broke something, as the testing mode does (src/ui/telemetry.ts: hitText); a time the car
// was put back for coming at the spectators is always listed, and counted among the resets. --trace
// writes one race, tick by tick, as a table (src/game/trace.ts: the car's states, never its inputs), for drawing beside
// another; it takes one race only: one car, one course, one driver.
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { writeFileSync } from 'node:fs';
import { createRace, raceStep, raceTime } from '../src/game/race.ts';
import { fansIn } from '../src/game/choice.ts';
import { TRACE_COLUMNS, traceRow } from '../src/game/trace.ts';
import { broke, hitText } from '../src/ui/telemetry.ts';
import { STEP } from '../src/game/stepper.ts';
import { CALIBRATION_GRAVITY, HOURS, WEATHERS, WORLDS, inConditions, offered, ownWorld, underDome, type Conditions, type Environment } from '../src/sim/environment.ts';
import { CREST_SPEED, JUMP_SPEED, type Pace } from '../src/sim/pace.ts';
import { packGive, setFans } from '../src/sim/physics.ts';
import { COURSES, DIP_LOAD, DS, GROUND, LAND_STAGES, WET, liftSpeed, lineGrip, otherWay, type Road } from '../src/sim/stage.ts';
import { AS_BUILT, CARS, OTHER_SURFACE, TUNE_KEYS, TUNE_MOST, WING_E, breath, packPace, setUpFor, withDrive, withFans, withKit, withSkyPanel, withTune, KIT_BUILT, type Tune, type Vehicle } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';
import { autopilot, keysDriver } from '../test/support.ts';

/** The reference speeds of src/sim/pace.ts (buildPace, as it was on 2026-12-08: it does not follow a change there, but for the speeds over the
 *  crests of a road laid for its gravity), with
 *  the car's air in them: in a corner the downforce adds to the weight that the tyres grip with (v² κ = μ 0.86 (g + kD
 *  v²), kD = ½ ρ (clA + the wing's area × cl + the kit's floor's) / m); under the brakes it adds grip and the drag slows
 *  the car; under power it adds traction and the drag takes from the push (kX = ½ ρ (cdA + the wing's and the floor's
 *  drag areas) / m). For measuring only: the page's autopilot and rivals go by buildPace, which since 2026-12-15 knows
 *  the aero kit's air but not the body's. */
function airPace(st: Road, vehicle: Vehicle, env: Environment): Pace {
  const LATERAL = 0.86, BRAKING = 0.72;      // pace.ts's shares of the grip
  const wet = env.conditions?.weather === 'rain' ? WET[GROUND[st.def.surface][0].kind] : 1;
  const fitted = vehicle.fitted ?? st.def.surface, own = fitted === st.def.surface ? vehicle.tyres[st.def.surface].pace : vehicle.tyres[st.def.surface].pace * OTHER_SURFACE;
  const n = st.n, v = new Float32Array(n), mu = wet === 1 ? own : own * wet, g = env.gravity, power = vehicle.pacePower * breath(vehicle, env.oxygen) * packPace(vehicle, env.temperature);
  const w = vehicle.wing, rho = env.airDensity, m = vehicle.mass;
  const fl = vehicle.floor;
  const kD = 0.5 * rho * (vehicle.clA + (w ? w.area * w.cl : 0) + (fl ? fl.clA : 0)) / m;
  const kX = 0.5 * rho * (vehicle.cdA + (w ? w.area * (w.cd0 + w.cl * w.cl / (Math.PI * WING_E * w.aspect)) : 0) + (fl ? fl.cdA : 0)) / m;
  const vmax = vehicle.paceTop, crest = Math.sqrt(g / CALIBRATION_GRAVITY), over = crest * (st.def.laying?.over ?? 1), p = st.patch;
  let f: Float32Array | null = p ? Float32Array.from({ length: n }, (_, i) => lineGrip(p, i, mu, wet)) : null;
  const change = st.parts?.change;
  if (change) {
    const share = change.surface === fitted ? 1 : OTHER_SURFACE;
    const other = vehicle.tyres[change.surface].pace * share * (env.conditions?.weather === 'rain' ? WET[GROUND[change.surface][0].kind] : 1) / mu;
    f ??= new Float32Array(n).fill(1);
    for (let i = Math.ceil(change.s / DS); i < n; i++) f[i] = f[i]! * other;
  }
  const F = (i: number): number => f ? f[i]! : 1;
  for (let i = 0; i < n; i++) { const k = Math.max(Math.abs(st.kap[i]!), 1e-4), a = mu * LATERAL * F(i), den = k - a * kD; v[i] = den > 0 ? Math.min(vmax, Math.sqrt(a * g / den)) : vmax; }
  const jumps = st.crests.map(c => Math.min(v[Math.round(c.s / DS)]!, JUMP_SPEED * over) > liftSpeed(c, g));
  st.crests.forEach((c, k) => {
    const i = Math.round(c.s / DS), most = jumps[k] ? JUMP_SPEED * over : Math.min(CREST_SPEED * over, liftSpeed(c, g));
    for (let j = i - 12; j <= i + 4; j++) if (j >= 0 && j < n) v[j] = Math.min(v[j]!, most);
  });
  if (st.parts) for (const d of st.parts.dips) {
    const i = Math.round(d.s / DS), most = Math.sqrt(DIP_LOAD * g * 2 * d.w * d.w / (d.h * Math.PI * Math.PI));
    for (let j = i - 4; j <= i + 4; j++) if (j >= 0 && j < n) v[j] = Math.min(v[j]!, most);
  }
  for (let i = n - 2; i >= 0; i--) { const u = v[i + 1]!, a = BRAKING * mu * Math.min(F(i), F(i + 1)) * (g + kD * u * u) + kX * u * u; v[i] = Math.min(v[i]!, Math.sqrt(u * u + 2 * a * DS)); }
  v[0] = Math.min(v[0]!, 3 * crest);
  for (let i = 1; i < n; i++) {
    const u = v[i - 1]!, a = Math.min(mu * F(i - 1) * (g + kD * u * u) * vehicle.paceTraction, power > 0 ? power / (m * Math.max(u, 6 * crest)) : 0) - kX * u * u;
    v[i] = Math.min(v[i]!, Math.sqrt(Math.max(u * u * 0.25, u * u + 2 * a * DS)));
  }
  let t = 0;
  for (let i = Math.round(st.startS / DS); i < Math.round(st.finishS / DS); i++) t += DS / Math.max(1, (v[i]! + v[i + 1]!) / 2);
  return { vref: v, refTime: t, jumps };
}

interface Job { world: Environment; conditions: Conditions; car: string; stage: string; driver: 'auto' | 'keys'; skill: number; setup: boolean; wing: number; tune: Tune; pack: boolean; airPace: boolean; aids: boolean; still: boolean; antilag?: boolean; aid?: number; trace?: string; fans: number; fanLevel: number; drive: number }
interface Result { job: Job; hitLines: string[]; crowd: number; crowdLines: string[]; refused?: string; pace: number; time: number | null; resets: number; hits: number; damage: number; brake: number; motor: number; top: number; tyre: number; used: number; pack: [start: number, end: number]; give: number; seconds: number; tread: number; km: number }


function drive(job: Job): Result {
  const started = performance.now();
  const all = [...COURSES, ...LAND_STAGES], def = all.find(d => d.id === job.stage) ?? otherWay(all.find(d => d.id + '-reverse' === job.stage)!), found = CARS.find(v => v.id === job.car)!,
    base = job.pack || found.powertrain !== 'electric' || !found.battery ? found : { ...found, battery: { ...found.battery, heat: undefined } };
  const c = job.conditions, env = def.dome ? underDome(job.world)
    : inConditions(job.world, offered(job.world, def.surface, false, c));
  const up = job.setup ? setUpFor(withDrive(base, job.drive, job.world.gravity), job.world.gravity) : withDrive(base, job.drive, base.setupGravity), vehicle = withTune(withSkyPanel(withKit(withFans(up, fansIn(job.fans, up, env.airDensity)), job.wing), env), job.tune);
  let race;
  try { race = createRace(generateStage(def, job.world.land), vehicle, env, { aids: job.aids, auto: true, wind: !job.still, ...(job.aid === undefined ? {} : { aid: job.aid }), ...(job.antilag ? { antilag: true } : {}) }); }
  catch (e) { return { job, hitLines: [], crowd: 0, crowdLines: [], refused: (e as Error).message, pace: 0, time: null, resets: 0, hits: 0, damage: 0, brake: 0, motor: 0, top: 0, tyre: 0, used: 0, pack: [0, 0], give: 1, tread: 0, km: 0, seconds: 0 }; }
  if (job.airPace) race.pace = airPace(race.st, vehicle, env);
  if (job.fanLevel !== 1) setFans(race.car, job.fanLevel);
  const driver = job.driver === 'auto' ? autopilot(job.skill) : keysDriver(job.skill);
  const IDLE = { steer: 0, throttle: 0, brake: 0, handbrake: false, analog: false };
  let crowd = 0;
  const crowdLines: string[] = [];
  let ticks = 0, resets = 0, hits = 0, brake = 0, motor = 0, top = 0, tyre = race.car.wheel[0].tyreTemp, give = 1;
  const hitLines: string[] = [], trace = job.trace ? [TRACE_COLUMNS.join(',')] : null;
  const pack0 = race.car.packTemp;
  const charge = race.car.charge;
  while (race.phase !== 'done' && ticks < 200000) {
    raceStep(race, race.phase === 'run' ? driver(race) : IDLE, STEP);
    trace?.push(traceRow(race, ticks)); ticks++;
    for (const e of race.events) {
      if (e.type === 'reset') { resets++; if (e.why === 'spectator') { crowd++; crowdLines.push(`Too near the spectators at ${(race.car.s - race.st.startS).toFixed(0)} m, ${raceTime(race).toFixed(1)} s`); } }
      else if (e.type === 'hit' && !e.ground) hits++;
      if (e.type === 'hit' && e.hurt && broke(e.hurt)) hitLines.push(hitText(e.hurt, !!e.ground, race.st.startS, raceTime(race)));
    }
    race.events.length = 0;
    const c = race.car;
    for (const w of c.wheel) { brake = Math.max(brake, w.brakeTemp); tyre = Math.max(tyre, w.tyreTemp); }
    motor = Math.max(motor, c.motorTemp[0], c.motorTemp[1]); top = Math.max(top, c.speed); give = Math.min(give, packGive(c));
  }
  if (trace && job.trace) writeFileSync(job.trace, trace.join('\n') + '\n');
  return { job, hitLines, crowd, crowdLines, pace: race.pace.refTime, time: race.result?.time ?? null, resets, hits, damage: race.car.damage, brake, motor, top, tyre, tread: Math.max(...race.car.parts.tread), km: (race.st.finishS - race.st.startS) / 1000, used: (charge - race.car.charge) / 3.6e6, pack: [pack0, race.car.packTemp], give, seconds: (performance.now() - started) / 1000 };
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
  // the driver's setup: whole steps from −2 to 2, as built where left out
  const tune = { ...AS_BUILT } as Tune;
  for (const k of TUNE_KEYS) {
    const n = Number(arg('--' + k) ?? 0);
    if (!Number.isInteger(n) || Math.abs(n) > TUNE_MOST) throw new Error(`--${k}: a whole step from ${-TUNE_MOST} to ${TUNE_MOST}`);
    tune[k] = n;
  }
  const aid = arg('--aid') === undefined ? undefined : Number(arg('--aid'));
  if (aid !== undefined && !(aid >= 0 && aid <= 1)) throw new Error('--aid: a share from 0 to 1');
  const jobs: Job[] = [], trace = arg('--trace');
  // the courses, and those on the world's landforms (stage.ts: LAND_STAGES), each also the other way (its id with
  // -reverse); --reverse turns every one
  const courses = [...COURSES, ...LAND_STAGES.filter(d => d.world === base.id)];
  const named = list('--stages', [...COURSES, ...LAND_STAGES].flatMap(d => [d.id, d.id + '-reverse'])), stages = (arg('--stages') ? named : courses.map(d => d.id)).map(id => args.includes('--reverse') && !id.endsWith('-reverse') ? id + '-reverse' : id);
  // every car offered on this world (a car made for another world, or for this one changed, is not: choice.ts), or
  // those named, wherever they are made for
  for (const car of list('--cars', CARS.filter(v => !v.home || (v.home === base.id && world === base)).map(v => v.id))) for (const stage of stages)
    for (const driver of list('--drivers', ['auto', 'keys']) as ('auto' | 'keys')[])
      jobs.push({ world, conditions, car, stage, driver, skill: Number(arg('--' + driver) ?? (driver === 'auto' ? 0.9 : 0.85)), setup: arg('--setup') !== 'earth', wing: arg('--wing') === 'off' ? -1 : Number(arg('--wing') ?? KIT_BUILT), tune, pack: arg('--pack') !== 'none', airPace: args.includes('--air-pace'),
        aids: arg('--aids') !== '0', still: args.includes('--still'), ...(args.includes('--antilag') ? { antilag: true } : {}), ...(aid === undefined ? {} : { aid }), ...(trace ? { trace } : {}),
        fans: Number(arg('--fans') ?? 1), fanLevel: Number(arg('--fan-level') ?? 1), drive: Number(arg('--drive') ?? 1) });
  if (trace && jobs.length !== 1) throw new Error(`--trace takes one race, not ${jobs.length}: name one car (--cars), one course (--stages) and one driver (--drivers)`);

  console.log(`${inConditions(world, conditions).id}: gravity ${world.gravity} m/s², air ${world.airDensity} kg/m³, oxygen ${world.oxygen.toPrecision(3)} kg/m³, ${inConditions(world, conditions).temperature} K; `
    + `${jobs.length} races on ${Math.min(jobs.length, availableParallelism())} threads; each car set up for ${jobs[0]?.setup ? 'this gravity' : 'Earth'}${jobs[0] ? jobs[0].wing < 0 ? ', with no aero kit' : jobs[0].wing !== KIT_BUILT ? `, with the aero kit at ${jobs[0].wing}` : '' : ''}`
    + TUNE_KEYS.filter(k => tune[k]).map(k => `, ${k} ${tune[k] > 0 ? '+' : ''}${tune[k]}`).join('') + (args.includes('--air-pace') ? '; driven to reference speeds that know the air' : '')
    + (arg('--aids') === '0' ? '; with no aids' : aid !== undefined ? `; the steering aid's share ${aid}` : ''));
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
  console.log('car        course       driver      time / pace  resets  hits  damage  hottest brake  motor  top speed  hottest tyre  battery used     time  the pack, start to end  gives least  most worn tread     km');
  for (const r of results) {
    if (r.refused) { console.log([r.job.car.padEnd(10), r.job.stage.padEnd(12), `${r.job.driver} ${r.job.skill}`.padEnd(11), 'does not run here'].join('  ')); continue; }
    console.log([r.job.car.padEnd(10), r.job.stage.padEnd(12), `${r.job.driver} ${r.job.skill}`.padEnd(11), (r.time === null ? 'no finish' : (r.time / r.pace).toFixed(3)).padStart(11),
      (r.crowd ? `${r.resets}, ${r.crowd} by the crowd` : String(r.resets)).padStart(6), String(r.hits).padStart(5), r.damage.toFixed(2).padStart(7), C(r.brake).padStart(14), C(r.motor), (r.top.toFixed(1) + ' m/s').padStart(10), C(r.tyre).padStart(12),
      (r.used > 0 ? r.used.toFixed(2) + ' kWh' : '–').padStart(12), (r.time === null ? '–' : r.time.toFixed(1) + ' s').padStart(7),
      (r.used > 0 && r.job.pack ? `${C(r.pack[0])} to ${C(r.pack[1])}` : '–').padStart(22), (r.used > 0 && r.job.pack ? r.give.toFixed(2) : '–').padStart(11), (r.tread * 100).toFixed(2).padStart(13) + ' %', r.km.toFixed(2).padStart(6)].join('  '));
    for (const l of r.crowdLines) console.log('    ' + l);
    if (args.includes('--hits')) for (const l of r.hitLines) console.log('    ' + l);
  }
  if (trace) console.log(`wrote  ${trace}`);
  console.log(`${((performance.now() - started) / 1000).toFixed(1)} s, against ${results.reduce((t, r) => t + r.seconds, 0).toFixed(0)} s one after another`);
}
