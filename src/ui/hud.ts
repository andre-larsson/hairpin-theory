// What the HUD shows while the car is driven, as data: the call the car is coming to, with an arrow for a turn, and
// the one after it; the speed and the gear; how far along the stage the car is, on the stage's road unrolled into a
// strip that runs up; the clock, the last split and the best; what the driver must hear now; and of the car's heat,
// charge and damage only what matters now. The page draws it (src/ui/readout.ts). The keys and the gamepad's buttons
// are here too, by the device that drives. No DOM here, so the tests can run it.

import type { AidRow } from '../game/assists.ts';
import { roadAt, splitShares, type Note, type Road } from '../sim/stage.ts';
import { faceLoss, hurtParts, type Car, type Options, type Seen } from '../sim/physics.ts';
import type { Best } from '../game/best.ts';
import type { KeyHint, LiveRow, Preview } from '../game/menu.ts';
import type { Moment } from '../game/replay.ts';
import { STUCK_EDGE, raceProgress, raceTime, type Race } from '../game/race.ts';
import { portalAhead, type Ahead } from '../game/portals.ts';
import { stripAt, stripOf, type Point, type Strip } from '../game/route.ts';
import { damageText } from './damage.ts';
import { heatOf, heatWarning } from './heat.ts';
import type { LookView } from './look.ts';

/** "03:12.4" */
export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds)) return '--:--.-';
  const tenths = Math.floor(seconds * 10 + 1e-6), m = Math.floor(tenths / 600), s = tenths / 10 - m * 60;
  return String(m).padStart(2, '0') + ':' + s.toFixed(1).padStart(4, '0');
}

/** "+1.2" or "−0.8": a time against the best. */
export function formatDelta(seconds: number): string {
  const tenths = Math.round(seconds * 10);
  return (tenths < 0 ? '−' : '+') + (Math.abs(tenths) / 10).toFixed(1);
}

/** "215" or "−179": a temperature in whole degrees, with the minus sign. */
export const degrees = (c: number): string => { const r = Math.round(c); return (r < 0 ? '−' : '') + Math.abs(r); };

const PLACES = ['1st', '2nd', '3rd'];
/** "1st", "2nd", "3rd", "4th" */
export const ordinal = (n: number): string => PLACES[n - 1] ?? n + 'th';

/** "3rd, 1.2 s behind M. VIRTASALO", or in first place "1st, 2.3 s ahead of E. HALLGREN": where a time stands among
 *  the rivals' (rivals.ts: Gap). */
export function formatGap(g: { place: number; ahead: { name: string; gap: number } | null; behind: { name: string; gap: number } | null }): string {
  const s = (t: number): string => (Math.round(t * 10) / 10).toFixed(1) + ' s';
  return ordinal(g.place) + (g.ahead ? `, ${s(g.ahead.gap)} behind ${g.ahead.name}` : g.behind ? `, ${s(g.behind.gap)} ahead of ${g.behind.name}` : '');
}

/** An arrow for a turn, in a box 100 by 100 with y down, as SVG draws it: the stem, the bend and a lead along the
 *  new heading as a path to stroke, and the head as a triangle to fill. */
export interface Arrow { d: string; head: string }
/** How far a turn's arrow bends, degrees, by its severity: a hairpin (0) turns back, a six bends a little. Chosen to
 *  read apart at a glance, not measured from the road. */
export const BEND = [180, 130, 105, 85, 65, 45, 28];
/** The arrow's sizes in the box: the bend's radius, the stem, the lead after the bend, the head's length and half
 *  its width. Chosen, as it looked. */
const R = 20, STEM = 34, LEAD = 10, HEAD = 20, HALF = 15;

/** The arrow of a call: for a turn, bent by its severity, to its side; none for a crest, a finish or the like. */
export function arrowOf(n: Note): Arrow | null {
  if (n.kind !== 'turn' || n.sev === undefined) return null;
  const a = (BEND[n.sev] ?? BEND[3]!) * Math.PI / 180, side = n.dir > 0 ? 1 : -1;
  // up the stem from (0, 0), round the bend, on along the heading after it (hx, hy), then the head
  const hx = side * Math.sin(a), hy = -Math.cos(a);
  const p1 = [0, -STEM] as const, p2 = [side * R * (1 - Math.cos(a)), -STEM - R * Math.sin(a)] as const;
  const p3 = [p2[0] + hx * LEAD, p2[1] + hy * LEAD] as const, tip = [p3[0] + hx * HEAD, p3[1] + hy * HEAD] as const;
  const b1 = [p3[0] - hy * HALF, p3[1] + hx * HALF] as const, b2 = [p3[0] + hy * HALF, p3[1] - hx * HALF] as const;
  // the box round all of it (past a right angle the bend rises above its ends), and the shift that centres it
  const xs = [0, p1[0], p2[0], p3[0], tip[0], b1[0], b2[0]], ys = [0, p1[1], p2[1], p3[1], tip[1], b1[1], b2[1]];
  if (a > Math.PI / 2) { xs.push(side * R); ys.push(-STEM - R); }
  const dx = 50 - (Math.min(...xs) + Math.max(...xs)) / 2, dy = 50 - (Math.min(...ys) + Math.max(...ys)) / 2;
  const f = (x: number): string => String(+x.toFixed(1)), at = (p: readonly [number, number]): string => `${f(p[0] + dx)} ${f(p[1] + dy)}`;
  return {
    d: `M ${at([0, 0])} L ${at(p1)} A ${R} ${R} 0 0 ${side > 0 ? 1 : 0} ${at(p2)} L ${at(p3)}`,
    head: `${at(tip)} ${at(b1)} ${at(b2)}`,
  };
}

/** A line of the car's state: what it is of, its value, and whether it is cold or hot enough to take from the car. */
export interface StatusLine { label: string; value: string; tone: '' | 'hot' | 'cold' }

export interface Hud {
  /** A replay's moment: what its record does not keep (the calls, the heat, the damage, the best) is left out. */
  replay: boolean;
  /** Before GO: "ready", then 3, 2, 1; "go" for a moment after it; else ''. */
  count: string;
  /** The call the car is coming to, with the words after it ("3 RIGHT · OPENS"), its arrow, and the call after it;
   *  at the result, the place among the rivals. */
  call: string; arrow: Arrow | null; next: string;
  clock: string;
  /** The last split, or at the finish the time, and against the best run's at the same point ('' with no best). */
  split: { label: string; time: string; delta: string; ahead: boolean } | null;
  best: string;
  speed: string; gear: string;
  /** How far along the stage the car is, 0 to 1, and the splits' places on the same scale. */
  progress: number; ticks: readonly number[];
  /** The stage's road unrolled into a strip that runs up (route.ts: stripOf), the same for the whole stage; the car's
   *  place on it; and the way driven of the whole ("0.7 / 6.4 km"). */
  strip: Strip; at: Point; distance: string;
  /** The car's heat, charge and damage, each only while it matters. */
  status: StatusLine[];
  /** What the driver must know now; `warn` when it is a warning (heat, the wrong way, stuck). */
  message: string; warn: boolean;
  /** The aids, while they are being set in a drive (none otherwise), and how they are set with the device that drives. */
  aids: readonly AidRow[]; aidHint: string;
  /** The lab's panel, while it is up: what can be changed as the car drives, and the keys that do it; else null. */
  live: Live | null;
  /** The rev counter round the speed, with the turbo's boost. */
  revs: Revs;
  /** The lamps of the anti-lock brakes and the traction control: none in a replay. */
  lamps: Lamps;
  /** The car drawn from above with its parts as broken as they are, once anything is: null before, and in a replay. */
  wreck: Wreck | null;
  /** On a portal track, the sign of the portal the car is coming to, from some way before it: null elsewhere, and in a
   *  replay. */
  portal: PortalSign | null;
  /** While the driving school's stopping guide is on the road, what its white bars are (guideCaption); else '', and in
   *  a replay, which has no guide. */
  guide: string;
  /** What a step of the driving school shows of the physics in the HUD while it is driven (look.ts), where its switch
   *  is on; else null, and in a replay. */
  look: LookView | null;
}

/** What the stopping guide's white bars are, said over the road while they are on it (since 2026-12-21, as the user
 *  asked: "are they explained anywhere? I like them but should be explained"): before the brake is held, where the car
 *  would stop if it were held fully now; once it is held, they stay, where it stops if it stays held fully
 *  (game/stops.ts: createGuide; they stay while the pedal is over half way, so it says what holds only if it is held
 *  fully: "Keep braking fully: you'll stop between the white bars" said more, the advisor found). */
export function guideCaption(held: boolean): string {
  return held ? 'White bars: where you\'ll stop if you keep braking fully' : 'White bars: where you\'d stop if you braked fully now';
}

/** The sign of a portal (portals.ts: portalAhead): the world past it ("Moon") and its gravity ("1.6 m/s²"); the speed
 *  called for it ("40", km/h), '' where the road before it already keeps the car below it; how far it is ("180 m", up
 *  to the next ten); and the car's speed against the called one: 'ok' at or under it, 'brake' when the car must brake
 *  now to be down to it at the line. */
export interface PortalSign { world: string; gravity: string; speed: string; metres: string; tone: Ahead['state'] }
export function portalSign(a: Ahead | null): PortalSign | null {
  if (!a) return null;
  return { world: a.world, gravity: `${+a.gravity.toFixed(1)} m/s²`, speed: a.kmh === null ? '' : String(a.kmh), metres: `${Math.ceil(a.metres / 10) * 10} m`, tone: a.state };
}

/** The lab's panel: its rows, its keys, and beside it the setup's preview of the car as it drives (menu.ts: previewOf). */
export interface Live { rows: readonly LiveRow[]; hint: string; preview: Preview | null }

/** The rev counter: the revs as a share of the dial, the redline's place on it (none in the electric car, whose motors
 *  give nothing more at their top speed and need no line), the ticks, each a thousand revs (two thousand on a dial past
 *  ten thousand), and the turbo's boost, of its full boost (physics.ts: `boost`; none in a car with no turbo): it
 *  shows the turbo's lag, as a boost gauge does in a car with a turbo, filling some tenths of a second after the
 *  throttle opens and not at all at low revs. */
export interface Revs { share: number; red: number | null; ticks: readonly number[]; boost: number | null }
/** The dial reaches the first whole thousand past the redline and 500 more, or the motor's top speed. */
export function revsOf(car: Pick<Seen, 'spec' | 'rpm' | 'boost'>): Revs {
  const sp = car.spec, motor = sp.powertrain === 'electric' ? sp.rear ?? sp.front : undefined;
  const top = motor ? motor.maxRpm : sp.powertrain === 'combustion' ? Math.ceil((sp.redline + 500) / 1000) * 1000 : 1;
  const step = top > 10000 ? 2000 : 1000, ticks: number[] = [];
  for (let r = step; r < top; r += step) ticks.push(r / top);
  return {
    share: share(car.rpm / top), red: sp.powertrain === 'combustion' ? sp.redline / top : null, ticks,
    boost: sp.powertrain === 'combustion' && sp.turbo > 0 ? share(car.boost) : null,
  };
}

/** A lamp: '' where the aid is off (or the car has none), 'idle' while it is on and does nothing, 'on' while it acts. */
export type Lamp = '' | 'idle' | 'on';
export interface Lamps { abs: Lamp; tc: Lamp }
/** The lamps of a car driven with these options (physics.ts: Options): an aid set to Off has none. */
export function lampsOf(car: Pick<Car, 'absOn' | 'tcOn'>, opt: Pick<Options, 'aids' | 'abs' | 'tc'>): Lamps {
  const lamp = (off: boolean, on: boolean): Lamp => off ? '' : on ? 'on' : 'idle';
  return { abs: lamp(!opt.aids || opt.abs === 0, car.absOn), tc: lamp(!opt.aids || opt.tc === 0, car.tcOn) };
}

/** The car's parts as broken as they are, each 0 (whole) to 1: each face of the body (physics.ts: FACES), by faceOf;
 *  each tyre (1 when flat) and damper, front
 *  left, front right, rear left, rear right; the radiator; the gearbox (1 once a gear is gone); the steering, by how
 *  far a bent arm turns the front wheels, and each rear wheel, by its toe, both full at 3° (chosen: a pull that a driver
 *  holds the wheel against all the time). */
export interface Wreck { faces: number[]; tyres: number[]; dampers: number[]; radiator: number; gearbox: number; steering: number; toe: number[] }
const BENT = 3 * Math.PI / 180;
/** How broken a face of the body is shown, from the share of the bodywork that it took (Parts.faces): what is lost of
 *  the parts on it (physics.ts: faceLoss), and below the crush at which anything is lost, the share itself, so that a
 *  dent shows as faintly as it did when the body was one part (2% a fifteenth of the amber): the larger of the two, which
 *  cross at a share of 5.1%, so the tint grows without a step. */
export const faceOf = (x: number): number => share(Math.max(x, faceLoss(x)));
export function wreckOf(car: Pick<Car, 'damage' | 'pull' | 'parts'>): Wreck | null {
  if (!car.damage && !car.pull && !hurtParts(car.parts)) return null;      // a service can mend the body and leave the rest
  const p = car.parts;
  return {
    faces: p.faces.map(faceOf), tyres: p.flat.map(f => f ? 1 : 0), dampers: p.damper.map(share), radiator: share(p.radiator),
    gearbox: p.lost ? 1 : share(p.gearbox), steering: share(Math.abs(car.pull) / BENT), toe: p.rearToe.map(t => share(Math.abs(t) / BENT)),
  };
}
/** How a part is tinted by how broken it is, `x` of 1: of amber over its whole colour, then of red over that. The
 *  amber grows with x to all of it at WRECK_AMBER, and the red from there to all of it at WRECK_HOT, so that a part
 *  hurt a little is barely tinted (2% of the body, a fifteenth of the amber) and one that is broken as the damage's
 *  words name a damper (a third) is amber; red is kept for what is nearly gone, as a flat tyre is. Both chosen. Until
 *  2026-12-18 any hurt at all was the whole amber, so that 2% of the body looked as bad as 29%. */
export const WRECK_AMBER = 0.3, WRECK_HOT = 0.8;
export function wreckTint(x: number): { amber: number; hot: number } {
  return { amber: share(x / WRECK_AMBER), hot: share((x - WRECK_AMBER) / (WRECK_HOT - WRECK_AMBER)) };
}

/** How long "go" stays up after GO, s. Chosen. */
const GO_SHOWN = 0.9;

/** The gear as the HUD shows it: R, N, D in the electric car, else its number. */
export const gearOf = (car: Seen): string => car.gear < 0 ? 'R' : car.gear === 0 ? 'N' : car.spec.powertrain === 'electric' ? 'D' : String(car.gear);
const countOf = (phase: string, count: number, clock: number): string =>
  phase === 'countdown' ? (count > 3 ? 'ready' : String(Math.ceil(count))) : phase === 'run' && clock < GO_SHOWN ? 'go' : '';
const callText = (n: Note): string => n.sub ? `${n.text} · ${n.sub}` : n.text;
const share = (x: number): number => Math.min(1, Math.max(0, x));

/** "0.7 / 6.4 km": the way driven in tenths of a kilometre, cut down so that the whole shows at the finish and not
 *  before it, and the stage's length. */
export function distanceText(share: number, metres: number): string {
  const all = Math.round(metres / 100), done = share >= 1 ? all : Math.min(all, Math.floor(share * metres / 100));
  return `${(done / 10).toFixed(1)} / ${(all / 10).toFixed(1)} km`;
}

/** Each stage's strip, made once: the HUD is made every frame. */
const strips = new WeakMap<Road, Strip>(), bare = new WeakMap<Road, Strip>();
/** The strip of a stage's road (route.ts: stripOf), with the splits on it or, on a portal track's stage, without. */
function stripFor(road: Road, splits: boolean): Strip {
  const kept = splits ? strips : bare;
  let s = kept.get(road);
  if (!s) { s = stripOf(road); if (!splits) s = { ...s, splits: [] }; kept.set(road, s); }
  return s;
}
/** The strip, where the car is on it and how far it has come, `progress` of the way; a portal track's stage has no
 *  splits on its way. */
const along = (road: Road, progress: number, splits = true): Pick<Hud, 'progress' | 'ticks' | 'strip' | 'at' | 'distance'> => {
  const strip = stripFor(road, splits);
  return { progress, ticks: splits ? splitShares(road.def) : [], strip, at: stripAt(strip, progress), distance: distanceText(progress, strip.length) };
};

/** The share of the way to its wear bars from which the most worn tread is shown (chosen: a gravel tyre has lost a
 *  hundredth of its grip there; Vehicle.wear). */
export const WORN_SHOWN = 0.25;
/** A fan car's fans' setting as the HUD and a message name it (physics.ts: carFans): Max, 50%, Off. */
export const fansName = (level: number): string => level >= 1 ? 'Max' : level > 0 ? `${Math.round(level * 100)}%` : 'Off';

/** What the car's heat, charge and damage say now, where it matters: the tyres while cold or hot, the most worn tread
 *  once it is a quarter worn, a brake that fades, a motor that is held back, the battery always (it runs down as fuel
 *  does), and the damage once there is any. */
export function statusOf(car: Car): StatusLine[] {
  const h = heatOf(car), out: StatusLine[] = [];
  if (h.tyres && (h.tyreCold || h.tyreHot)) out.push({ label: 'Tyres', value: `${degrees(h.tyres[0])} / ${degrees(h.tyres[1])} °C`, tone: h.tyreHot ? 'hot' : 'cold' });
  const worn = Math.max(...car.parts.tread);
  if (car.wearLost && worn >= WORN_SHOWN) out.push({ label: 'Tread', value: Math.round(100 * worn) + ' % worn', tone: worn >= 0.75 ? 'hot' : '' });
  if (h.fading) out.push({ label: 'Brakes', value: degrees(h.brake) + ' °C', tone: 'hot' });
  if (h.held && h.motor !== null) out.push({ label: 'Motors', value: degrees(h.motor) + ' °C', tone: 'hot' });
  // a fan car's fans, at their setting (the driver's button: physics.ts, carFans), always: they are the car. Their
  // force as a gauge of the pressure under the floor shows it (physics.ts: fanGauge), less where the skirts leak
  if (car.spec.fan) out.push({ label: 'Fans', value: fansName(car.fanSet) + (car.fanSet > 0 && car.fanPress > 0 ? ' · ' + (car.fanGauge / 1000).toFixed(1) + ' kN' : ''), tone: '' });
  if (h.charge !== null) {
    out.push({ label: 'Battery', value: Math.round(100 * h.charge) + ' %' + (h.pack === null ? '' : ' · ' + degrees(h.pack) + ' °C'),
      tone: h.low || h.packHot ? 'hot' : h.packCold ? 'cold' : '' });
  }
  const hurt = damageText(car);
  if (hurt) out.push({ label: 'Damage', value: hurt, tone: '' });
  return out;
}

/** The HUD of a race as it is now. `message` is what the driver must know now and `warn` whether it warns; `best` is
 *  the best run before this one. */
export function hudOf(race: Race, message: string, warn: boolean, best: Best | null, aids: readonly AidRow[] = [], aidHint = '', live: Live | null = null, guide = '', look: LookView | null = null): Hud {
  const car = race.car, result = race.result, clock = raceTime(race);
  // the last split, or at the finish the time, against the same point of the best run; a split that was behind the
  // car where it was placed has no time (race.ts: passSplits), and none is shown
  const i = race.splits.length, last = result ? result.time : race.splits[i - 1], at = Number.isNaN(last) ? undefined : last, than = result ? best?.time : best?.splits[i - 1];
  const first = race.called[0], next = race.called[1];
  return {
    replay: false, count: countOf(race.phase, race.count, race.time),
    // a call that is made later must not hide an earlier one: the first is the one the car is coming to
    // at the finish the place among the rivals, where there are any (none in practice)
    call: result ? (result.standings.length > 1 ? `${ordinal(result.standings.findIndex(s => s.you) + 1)} of ${result.standings.length}` : '') : first ? callText(first) : '',
    arrow: !result && first ? arrowOf(first) : null, next: !result && next ? callText(next) : '',
    clock: formatTime(clock),
    split: at === undefined ? null : { label: result ? 'Finish' : race.leg ? `Portal ${i}` : `Split ${i}`, time: formatTime(at), delta: than === undefined ? '' : formatDelta(at - than), ahead: than !== undefined && at < than },
    best: best ? formatTime(best.time) : '',
    speed: String(Math.round(Math.abs(car.speedF) * 3.6)), gear: gearOf(car),
    // over the line, the whole stage, wherever the run-off takes the car (past the road's end its place along the road
    // can be read off another part of the road)
    ...along(race.st, result ? 1 : share(raceProgress(race)), !race.leg),
    status: statusOf(car), message, warn, aids, aidHint: aids.length ? aidHint : '', live,
    revs: revsOf(car), lamps: lampsOf(car, race.opt), wreck: wreckOf(car), portal: portalSign(portalAhead(race)), guide, look,
  };
}

/** The HUD of a moment of a replay of a run on `road`: the clock, the speed, the gear, how far along the stage the car
 *  is and the last split, as they were then. */
export function replayHud(m: Moment, car: Seen, road: Road, message: string): Hud {
  const at = m.result ?? m.splits[m.splits.length - 1];
  return {
    replay: true, count: countOf(m.phase, m.count, m.clock), call: '', arrow: null, next: '',
    clock: formatTime(m.clock),
    split: at === undefined ? null : { label: m.result === null ? `Split ${m.splits.length}` : 'Finish', time: formatTime(at), delta: '', ahead: false },
    best: '', speed: String(Math.round(Math.abs(car.speedF) * 3.6)), gear: gearOf(car),
    ...along(road, m.result === null ? share(m.progress) : 1), status: [], message, warn: false, aids: [], aidHint: '', live: null,
    revs: revsOf(car), lamps: { abs: '', tc: '' }, wreck: null, portal: null, guide: '', look: null,
  };
}

/** What drives the car: the keys or a gamepad. The help names its keys or its buttons. */
export type Device = 'keys' | 'pad';

/** The keys and the buttons of the lab's panel (src/main.ts: LIVE_KEYS): I K and U O lie under the right hand while the left
 *  drives on WASD, and no other key of the page's is there. */
export const LIVE_HELP: Record<Device, readonly KeyHint[]> = {
  keys: [{ key: 'I K', does: 'a setting' }, { key: 'U O', does: 'change it' }, { key: 'Tab', does: 'the panel' }],
  pad: [{ key: '▴ ▾', does: 'a setting' }, { key: '◂ ▸', does: 'change it' }, { key: 'B', does: 'the panel' }],
};

/** The keys or the buttons that drive, for the help before GO and while paused (src/input/keys.ts, src/input/pad.ts,
 *  and the gamepad's buttons in src/main.ts). With the autopilot, only those that do not drive. */
export function drivingHelp(device: Device, o: { manual: boolean; rally: boolean; auto: boolean; /** The lab, with its panel (LIVE_HELP). */ lab?: boolean; /** A portal track, which has no ghost. */ portals?: boolean; /** A fan car, whose fans have a button. */ fans?: boolean }): KeyHint[] {
  const h = (key: string, does: string): KeyHint => ({ key, does });
  if (device === 'pad') {
    return [
      ...(o.auto ? [] : [h('LS', 'steer'), h('RT', 'throttle'), h('LT', 'brake'), h('A', 'handbrake'), h('Back', 'back on the road')]),
      ...(o.manual && !o.auto ? [h('RB LB', 'shift')] : []), ...(o.rally && !o.auto ? [h('X', 'fit a spare')] : []), ...(o.fans ? [h('R3', 'fans')] : []),
      // the aids while driving: the d-pad goes through them and sets the one it is on
      ...(o.lab ? LIVE_HELP.pad : o.auto ? [] : [h('▴ ▾', 'an aid'), h('◂ ▸', 'its level')]),
      h('Y', 'camera'), h('RS', 'look'), h('Start', 'pause'),
    ];
  }
  return [
    ...(o.auto ? [] : [h('↑ ↓ ← →', 'drive, or WASD'), h('Space', 'handbrake'), h('R', 'back on the road')]),
    ...(o.manual && !o.auto ? [h('E Q', 'shift')] : []), ...(o.fans ? [h('H', 'fans')] : []), ...(o.rally ? (o.auto ? [] : [h('F', 'fit a spare')]) : o.portals ? [] : [h('G', 'ghost')]),
    ...(o.auto ? [] : [h('1 2 3', 'anti-lock, traction, steering help')]), ...(o.lab ? LIVE_HELP.keys : []),
    h('C', 'camera'), h('Z X', 'look aside, both behind'), h('P', 'pause'), h('M', 'sound'), h('Esc', 'menu'),
  ];
}

/** The keys or the buttons while paused: go on, start again (not in a rally, where a stage is driven once), the menu;
 *  and with `tick`, for testing, the key that goes on by one tick (a key, which a gamepad has none for). */
export function pausedHelp(device: Device, rally: boolean, tick = false): KeyHint[] {
  const pad = device === 'pad';
  return [{ key: pad ? 'Start' : 'P', does: 'go on' }, ...(tick ? [{ key: '.', does: 'one tick' }] : []), ...(rally ? [] : [{ key: pad ? 'Back' : 'Enter', does: 'start again' }]),
    { key: pad ? 'B' : 'Esc', does: 'the menu' }];
}

/** The keys or the buttons after the result: `next` is what Enter does ("drive it again", "the next stage"…), and
 *  `replay` whether there is one to see. */
export function doneHelp(device: Device, rally: boolean, next: string, replay = true): KeyHint[] {
  const pad = device === 'pad';
  return [{ key: pad ? 'Start' : 'Enter', does: next }, ...(replay ? [{ key: pad ? 'X' : 'V', does: 'see it again' }] : []), ...(rally ? [] : [{ key: pad ? 'B' : 'Esc', does: 'the menu' }])];
}

/** The keys or the buttons in a replay. The gamepad has no button to drive again from it: B leaves it first. */
export function replayHelp(device: Device, rally: boolean, jump: number): KeyHint[] {
  if (device === 'pad') return [{ key: 'A', does: 'stop and go' }, { key: '◂ ▸', does: `${jump} s` }, { key: '▴ ▾', does: 'speed' }, { key: 'Y', does: 'camera' }, { key: 'B', does: 'back' }];
  return [{ key: 'Space', does: 'stop and go' }, { key: '← →', does: `${jump} s` }, { key: '↑ ↓', does: 'speed' }, { key: 'C', does: 'camera' },
    { key: 'Enter', does: rally ? 'go on' : 'drive it again' }, { key: 'V', does: 'back' }];
}

/** The key or the button that puts the car back on the road. */
export const resetKey = (device: Device): string => device === 'pad' ? 'Back' : 'R';

/** What the driver is warned of while the race runs, or '': the wrong way; a car that has stood stuck, which the reset
 *  puts back on the road, unless it stands on the road with its motors held back by their heat, which a reset keeps
 *  and standing cools (sim/physics.ts: RADIATOR_FAN_AIR); else what heat or the charge takes from the car. */
export function warningOf(race: Race, device: Device): string {
  if (race.wrongWay) return 'Wrong way';
  const car = race.car;
  if (!race.stuck) return heatWarning(car);
  return heatOf(car).held && Math.abs(car.d) <= roadAt(race.st, car.s).hw + STUCK_EDGE ? 'The motors are too hot: wait for them to cool' : `${resetKey(device)}: back on the road`;
}

/** "P: go on · Esc: the menu" */
export const hintText = (hints: readonly KeyHint[]): string => hints.map(x => `${x.key}: ${x.does}`).join(' · ');
