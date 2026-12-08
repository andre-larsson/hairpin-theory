// From Loose Gravel's 03-stage.js. The reference speeds are not here: they depend on the car and on the
// environment as well, so they are in pace.ts.
//
// Stage layout: the road's centre line, its height, width, banking, ditches and pacenotes.
// A stage is built from a seed, so the same stage is the same road every time. Pure: no DOM.
//
// World axes: +X east, +Y up, +Z south. A heading of 0 points north (-Z) and grows clockwise (to the right).
// The road is a row of samples every DS metres. A point near it has a station s (metres along) and an
// offset d (metres to the right of the centre line).

import type { Land } from './land.ts';
import type { Soil } from './soil.ts';
import { DEG, clamp, lerp, noise1, rng, smooth } from './util.ts';

export type Surface = 'gravel' | 'snow' | 'tarmac';
export interface StageDef {
  id: string; name: string; surface: Surface; label: string; km: number; seed: number; hw: number;
  relief: number; A1: number; L1: number; A2: number; L2: number; climb: number;
  sev: number[]; straight: number; crests: number; trees: number; birch: number; rocks: number;
  /** A course under a dome: the radius of the dome, in m. Its road stays inside, DOME_WALL from the wall. */
  dome?: number;
  /** A road down a valley: its walls rise beside the road from 30 m off it, at `grade` where they are steepest, toward
   *  `height` m above it (valleyWall). The far land carries the valley on past both ends of the road. */
  valley?: { grade: number; height: number };
  /** A road whose surface changes along it and across it (see PatchDef). With none, it is the same everywhere. */
  patches?: PatchDef;
}
/** How a road's surface changes along it and across it. Each is a share, from 0 (none) to 1.
 *  loose: beside the line that the cars sweep clean lies loose stuff, as loose as a verge's at 1.
 *  ice: of the road's length, the share under patches of ice.  mud: of the dips in the road, the share that hold mud.
 *  damp: under trees the road stays damp: of its grip, the share lost where they stand thickest.
 *  ruts: the depth of the two ruts that the cars' wheels wear along the swept line, m. */
export interface PatchDef { loose?: number; ice?: number; mud?: number; damp?: number; ruts?: number }
/** A road's surface, sample by sample (buildPatches): the offset of the swept line, m, to the right; how much of a patch
 *  of ice, of mud and of shade lies there, 0 to 1; and how loose it is beside the line. */
export interface PatchMap { line: Float32Array; ice: Float32Array; mud: Float32Array; shade: Float32Array; loose: number; damp: number; ruts: number }
// The grip of a tyre on ice and in mud, whatever it grips elsewhere. Rubber on ice grips about 0.1 near melting and up
// to about 0.3 colder; mud about 0.3 to 0.4: these are chosen within those ranges.
export const MU_ICE = 0.2, MU_MUD = 0.35;
/** The ground in mud: as deep as a snow course's verge, rougher and heaped as loose gravel is. */
const MUD_DRAG = 40, MUD_ROUGH = 0.015, MUD_HEAP = 0.36;
/** What the surface map makes of the ground at one point: the share of the grip that is left there, what it adds to
 *  the ground's drag and roughness, the heap there if it is more than the ground's, and how deep a rut is there and
 *  how it slopes across the road (dip, m, and its change with d, m per m). */
export interface Underfoot { grip: number; drag: number; rough: number; heap: number; dip: number; dipSlope: number }
/** The swept line is as wide as a car's track and its tyres: the loose stuff begins LINE_HALF m from its middle, and
 *  lies fully a metre further out. */
export const LINE_HALF = 1.1;
/** The ruts run RUT_APART m either side of the swept line (half a car's track), each RUT_HALF m from its bottom to its
 *  edges, shaped as (1 - u²)², which has no corner at the bottom or the edges. */
export const RUT_APART = 0.75, RUT_HALF = 0.25;

/** Where the swept line runs, `d` m from the middle at the point (i, t) of the road, and how far a point is from it. */
const lineAt = (p: PatchMap, i: number, t: number): number => p.line[i]! + ((p.line[i + 1] ?? p.line[i]!) - p.line[i]!) * t;
const at = (a: Float32Array, i: number, t: number): number => a[i]! + ((a[i + 1] ?? a[i]!) - a[i]!) * t;

/** The surface map at the point (i, t, d) of the road, in `zone`, for a tyre that grips `mu` on that zone and
 *  `verge` on the verge, with `wet` of its dry grip there in the rain (wetShares). */
export function underfoot(p: PatchMap, i: number, t: number, d: number, zone: number, mu: number, verge: number, out: Underfoot, wet = 1): Underfoot {
  let f = 1;
  out.drag = 0; out.rough = 0; out.heap = 0; out.dip = 0; out.dipSlope = 0;
  if (zone === ZONE_ROAD && p.ruts) {
    const x = d - lineAt(p, i, t), u = (Math.abs(x) - RUT_APART) / RUT_HALF;
    if (u > -1 && u < 1) { const q = 1 - u * u; out.dip = p.ruts * q * q; out.dipSlope = -4 * p.ruts * u * q / RUT_HALF * (x < 0 ? -1 : 1); }
  }
  if (zone === ZONE_ROAD && p.loose) {
    const off = smooth(LINE_HALF, LINE_HALF + 1, Math.abs(d - lineAt(p, i, t))) * p.loose;
    f *= 1 + off * (Math.min(1, verge / mu) - 1);
    out.heap = off * GROUND.gravel[1].heap;
  }
  if (zone !== ZONE_OFF) {
    const ice = at(p.ice, i, t), mud = at(p.mud, i, t), shade = at(p.shade, i, t);
    if (ice) f *= 1 + ice * (Math.min(1, MU_ICE / mu) - 1);
    if (mud) { f *= 1 + mud * (Math.min(1, MU_MUD / mu) - 1); out.drag = MUD_DRAG * mud; out.rough = MUD_ROUGH * mud; out.heap = Math.max(out.heap, MUD_HEAP * mud); }
    // in the rain all of the road is wet (`mu` is the wet grip already), and the shade takes no more than its damp
    // would: the lower of the two, not both (with no rain, wet is 1 and this is 1 - damp · shade)
    if (shade) f *= Math.min(1, (1 - p.damp * shade) / wet);
  }
  out.grip = f;
  return out;
}
/** Of a tyre's grip on the road, the share that the surface map leaves it on the swept line at road sample i: what the
 *  pace counts on. */
export function lineGrip(p: PatchMap, i: number, mu: number, wet = 1): number {
  return underfoot(p, i, 0, p.line[i]!, ZONE_ROAD, mu, mu, _u, wet).grip;
}
const _u = {} as Underfoot;

/** The surface map of a road that asks for one, from a random stream of its own. The shade under trees is filled in
 *  once the trees stand (world.ts). */
function buildPatches(st: Road, def: PatchDef): PatchMap {
  const n = st.n, R = rng(st.seed * 31 + 7), p: PatchMap = { line: new Float32Array(n), ice: new Float32Array(n), mud: new Float32Array(n), shade: new Float32Array(n), loose: def.loose ?? 0, damp: def.damp ?? 0, ruts: def.ruts ?? 0 };
  // the line cuts the inside of a corner, as far as the corner's curvature over 15 m each way asks, short of the edge
  const W = Math.round(15 / DS);
  for (let i = 0; i < n; i++) {
    let k = 0, m = 0;
    for (let j = Math.max(0, i - W); j <= Math.min(n - 1, i + W); j++) { k += st.kap[j]!; m++; }
    p.line[i] = clamp(k / m * 400, -(st.hw[i]! - LINE_HALF), st.hw[i]! - LINE_HALF);
  }
  // patches of ice, 8 to 30 m long, with edges that fade over 2 m, until they cover their share of the road
  const patch = (a: Float32Array, s0: number, len: number): void => {
    for (let i = Math.max(0, Math.floor((s0 - 2) / DS)); i <= Math.min(n - 1, Math.ceil((s0 + len + 2) / DS)); i++) {
      const s = i * DS; a[i] = Math.max(a[i]!, smooth(s0 - 2, s0, s) * (1 - smooth(s0 + len, s0 + len + 2, s)));
    }
  };
  for (let covered = 0, tries = 0; covered < (def.ice ?? 0) * st.length && tries < 1000; tries++) {
    const len = 8 + 22 * R(), s0 = st.startS + R() * (st.finishS - st.startS - len);
    patch(p.ice, s0, len); covered += len;
  }
  // mud in the dips: where the road is 0.2 m lower than 20 m either side of it
  if (def.mud) for (let i = 10; i < n - 10; i++) {
    const y = st.py[i]!;
    if (y < st.py[i - 1]! && y <= st.py[i + 1]! && y < st.py[i - 10]! - 0.2 && y < st.py[i + 10]! - 0.2 && R() < def.mud) patch(p.mud, i * DS - 6 - 6 * R(), 10 + 10 * R());
  }
  return p;
}
/** How high the walls of a valley stand `d` m from its road: level to 30 m, then rising to the valley's grade, and
 *  flattening toward its height. */
export function valleyWall(v: { grade: number; height: number }, d: number): number {
  const u = Math.max(0, d - 30);
  return v.height * (1 - Math.exp(-v.grade * u * u / (u + 30) / v.height));
}
export interface Straight { type: 's'; len: number; s0: number; s1: number }
export interface Corner { type: 'c'; sev: number; dir: number; ang: number; rad: number; k0: number; k1: number; shape: '' | 't' | 'o'; len: number; s0: number; s1: number; crest?: boolean }
export type Seg = Straight | Corner;
type Unplaced = Omit<Straight, 's0' | 's1'> | Omit<Corner, 's0' | 's1'>;
interface Layout { segs: Seg[]; total: number; startS: number; finishS: number; /** The middle of the dome, from where the road begins. */ dome?: [x: number, z: number] }
interface Trace { n: number; k: Float32Array; x: Float64Array; z: Float64Array; phi: Float64Array }
export interface Crest { s: number; h: number; w: number; jump?: boolean; corner?: Corner }
export interface Note { s: number; s1: number; kind: 'turn' | 'crest' | 'finish'; dir: number; sev?: number; text: string; sub: string; dist: number; link?: boolean; icon: string; spoken: string }
/** A point of the road: where it is, which way it runs, how wide it is, and the sample before it. */
export interface RoadPoint { x: number; y: number; z: number; tx: number; tz: number; hw: number; i: number }
/** What projectStage writes: the road sample before the point (below 0: nowhere near), how far to the next, the offset to the right, the station. */
export interface Projection { i: number; t: number; d: number; s: number }
/** What groundAt writes: the projection, and the height and the zone of the ground there. */
export interface Ground extends Projection { h: number; zone: number }
// The next four are built by world.ts.
export interface Grid { nx: number; nz: number; cell: number; h: Float32Array; dm: Float32Array }
export interface Gate { s: number; kind: 'start' | 'finish'; q: RoadPoint; w: number; yl: number; yr: number }
export interface Obstacles { list: number[]; cell: number; w: number; map: Map<number, number[]> }
export type InstanceKind = 'spruce' | 'birch' | 'rock' | 'fern' | 'tuft';
export interface Instances { data: Float32Array; ranges: Map<number, [first: number, count: number]>; count: number }
/** The road of a stage, as buildStage makes it: no land around it yet. */
export interface Road {
  def: StageDef; seed: number; n: number; length: number; startS: number; finishS: number; segs: Seg[];
  sizeX: number; sizeZ: number;
  px: Float32Array; py: Float32Array; pz: Float32Array; tx: Float32Array; tz: Float32Array;
  kap: Float32Array; bank: Float32Array; hw: Float32Array; dl: Float32Array; dr: Float32Array;
  crests: Crest[]; heading0: number;
  hcell: number; hw_: number; hash: Map<number, number[]>;
  notes: Note[];
  /** A course under a dome: the middle of the dome and its radius. */
  dome?: { x: number; z: number; r: number };
  /** The surface map of a road whose StageDef asks for one. */
  patch?: PatchMap;
}
/** A whole stage, as generateStage in world.ts makes it: the road, the land, the obstacles and the scenery. */
export interface Stage extends Road {
  grid: Grid; gates: Gate[]; obst: Obstacles; chunkSize: number; chunkW: number; inst: Record<InstanceKind, Instances>;
  /** The land it is built on (land.ts). */
  land: Land;
}

export const DS = 2;              // metres between road samples
export const RIB = 9;             // half width of the road ribbon: road + verge + ditch, shaped by the road
const CROWN = 0.05;        // the middle of the road stands this much higher than its edges
export const ZONE_ROAD = 0, ZONE_VERGE = 1, ZONE_OFF = 2;

/** What the ground of one zone is like, whatever drives on it.
 *  kind: for the sound and the dust.  rough: bump height in m.  drag: N per m/s per wheel (deep stuff).
 *  heap: loose ground that a sliding tyre pushes up in front of itself pushes back: with a full heap, by this share
 *  of the wheel's load, on top of what the tyre grips (see physics.ts, "the heap"). So on loose gravel a car stops
 *  shorter on locked wheels than with wheels held at the slip where the tyre grips best: on 5 cm of loose crushed
 *  limestone, nine cars with anti-lock brakes stopped 27% longer on average than with their wheels locked (SAE
 *  1999-01-1287), which 0.36 gives the four-wheel-drive car on the loose gravel of a verge here (test/tyre.test.ts).
 *  On a swept road there is about half as much loose stuff to push, and snow is taken to be as gravel: those numbers
 *  are chosen, not measured. */
export interface GroundZone { kind: 'gravel' | 'grass' | 'snow' | 'deepsnow' | 'tarmac'; rough: number; drag: number; heap: number; /** Soft ground (soil.ts): it sets the grip, the sinkage and the resistance to rolling. */ soil?: Soil }
/** The ground of a stage, by its surface: road, verge, off the road. */
export const GROUND: Record<Surface, [road: GroundZone, verge: GroundZone, off: GroundZone]> = {
  gravel: [{ kind: 'gravel', rough: 0.010, drag: 0, heap: 0.18 }, { kind: 'gravel', rough: 0.022, drag: 8, heap: 0.36 }, { kind: 'grass', rough: 0.05, drag: 45, heap: 0 }],
  snow: [{ kind: 'snow', rough: 0.007, drag: 0, heap: 0.18 }, { kind: 'snow', rough: 0.02, drag: 40, heap: 0.36 }, { kind: 'deepsnow', rough: 0.04, drag: 260, heap: 0.36 }],
  tarmac: [{ kind: 'tarmac', rough: 0.003, drag: 0, heap: 0 }, { kind: 'gravel', rough: 0.02, drag: 8, heap: 0.36 }, { kind: 'grass', rough: 0.05, drag: 45, heap: 0 }],
};

/** Of a tyre's grip on dry ground, the share it keeps on the same ground wet (the plan's step 8). The average peak
 *  adhesion of a tyre on asphalt is 0.8 to 0.9 dry and 0.5 to 0.6 wet, and on an earth road 0.68 dry and 0.55 wet: the
 *  table of average values in Wong's Theory of Ground Vehicles, as a reproduction of it gives it
 *  (https://www.scribd.com/doc/273091975/Theory-of-Ground-Vehicles; not checked against the book). Tarmac takes the
 *  ratio of the middles (0.55 / 0.85); gravel and grass take the earth road's (0.81: the table has no wet gravel, so
 *  this is chosen); snow keeps its grip, as rain is not offered on snow. A soil (the other worlds) has no rain. */
export const WET: Record<GroundZone['kind'], number> = { tarmac: 0.65, gravel: 0.81, grass: 0.81, snow: 1, deepsnow: 1 };
/** The share of its grip that each zone keeps: in rain the wet share of its ground, and exactly 1 where it is dry. */
export function wetShares(zones: readonly GroundZone[], rain: boolean): [road: number, verge: number, off: number] {
  const w = (z: GroundZone | undefined): number => rain && z && !z.soil ? WET[z.kind] : 1;
  return [w(zones[0]), w(zones[1]), w(zones[2])];
}

/** The ground of a stage on its land. Where nothing grows, the ground off the road is the land's loose ground, not
 *  grass, and where the land has a soil (soil.ts) it is that soil: as rough as Earth's grass (an assumption), with no
 *  drag of its own, for the soil sinks and holds the wheel by its load (off a course on snow or frost, the deep snow
 *  stays). Where the loose ground is snow, the verge and
 *  the ground off a sealed road are a snow course's. The road and its verge are graded and are as on Earth. */
export function groundOf(st: { def: StageDef; land: Land }): [road: GroundZone, verge: GroundZone, off: GroundZone] {
  const g = GROUND[st.def.surface];
  if (st.land.looseSnow && st.def.surface !== 'snow') return [g[0], GROUND.snow[1], GROUND.snow[2]];
  if (st.land.soil && st.def.surface !== 'snow') return [g[0], g[1], { kind: 'gravel', rough: GROUND.gravel[2].rough, drag: 0, heap: 0, soil: st.land.soil }];
  return st.land.plants || g[2].kind !== 'grass' ? g : [g[0], g[1], { ...g[2], kind: 'gravel' }];
}

export const STAGES: StageDef[] = [
  { id: 'north-cut', name: 'NORTH CUT', surface: 'gravel', label: 'GRAVEL', km: 6.4, seed: 7, hw: 3.1,
    relief: 13, A1: 16, L1: 520, A2: 2.2, L2: 95, climb: 0,
    sev: [0.5, 1, 2.2, 3, 3, 2.4, 1.6], straight: 150, crests: 6, trees: 1, birch: 0.3, rocks: 1 },
  { id: 'frost-line', name: 'FROST LINE', surface: 'snow', label: 'SNOW', km: 5.1, seed: 19, hw: 2.9,
    relief: 9, A1: 10, L1: 600, A2: 1.6, L2: 110, climb: 0,
    sev: [0.15, 0.5, 1.4, 2.6, 3.2, 3, 2.4], straight: 210, crests: 5, trees: 0.9, birch: 0.1, rocks: 0.5 },
  { id: 'ridge-road', name: 'RIDGE ROAD', surface: 'tarmac', label: 'TARMAC', km: 7.2, seed: 31, hw: 3.3,
    relief: 22, A1: 24, L1: 640, A2: 2, L2: 120, climb: 0.012,
    sev: [1.3, 1.6, 2.6, 3, 2.4, 1.6, 1], straight: 120, crests: 3, trees: 0.75, birch: 0.2, rocks: 2.2 },
];

/** Courses under a dome: short, as a domed crater holds them. A 10 to 30 km stage is too long for one dome; these are
 *  a few kilometres in one 1.1 to 1.2 km across. The road is sealed, or gravel kept wet, because dust in air settles
 *  slowly and lunar dust is harmful to breathe. There is no forest: a crater's floor, its boulders and planted verges. */
export const DOME_STAGES: StageDef[] = [
  { id: 'crater-ring', name: 'CRATER RING', surface: 'tarmac', label: 'SEALED ROAD', km: 2.6, seed: 43, hw: 3.4,
    relief: 7, A1: 4, L1: 320, A2: 1.4, L2: 85, climb: 0,
    sev: [0.7, 1.4, 2.4, 2.8, 2.2, 1.2, 0.4], straight: 135, crests: 3, trees: 0, birch: 0, rocks: 1.4, dome: 600,
    patches: { loose: 0.3 } },
  { id: 'basalt-yard', name: 'BASALT YARD', surface: 'gravel', label: 'GRAVEL', km: 2.2, seed: 53, hw: 3.1,
    relief: 6, A1: 3, L1: 280, A2: 1.6, L2: 70, climb: 0,
    sev: [1, 1.8, 2.6, 2.6, 1.6, 0.7, 0.2], straight: 125, crests: 2, trees: 0, birch: 0, rocks: 1.8, dome: 560,
    patches: { loose: 0.7, ruts: 0.04, mud: 0.5 } },
];
/** A mountain stage: a long descent on tarmac, down a valley from a col, as on the Rallye Monte-Carlo. Modelled on the
 *  Col de Turini from La Bollène-Vésubie, 15.3 km at 7.2% on average and 9% at most (1107 m; Komoot, Wikipedia):
 *  10 km of it, down, at the same grade, between the valley's walls (rising at up to 45% toward 700 m), with fewer
 *  trees than the forest stages so that the valley is seen. It is there to ask the brakes for what a
 *  real stage asks of them: on the flat stages they never come near fading. Not in STAGES, which stays the
 *  reference's three; the page numbers it after the courses under a dome. As on the Turini in January, patches of ice
 *  lie on it, where snow can lie, and it stays damp under its trees. The courses under a dome have grit and dust beside
 *  the line that the cars sweep; basalt-yard's is worn into ruts, and its dips hold mud, as the dome's floor is watered
 *  for its plants. */
export const MOUNTAIN_STAGES: StageDef[] = [
  { id: 'col-descent', name: 'COL DESCENT', surface: 'tarmac', label: 'TARMAC', km: 10, seed: 61, hw: 3.0,
    relief: 26, A1: 4, L1: 600, A2: 0.8, L2: 110, climb: -0.072,
    sev: [1.6, 1.5, 2.2, 2.4, 1.8, 1.1, 0.5], straight: 110, crests: 1, trees: 0.5, birch: 0.05, rocks: 2.6,
    valley: { grade: 0.45, height: 700 }, patches: { ice: 0.05, damp: 0.15 } },
];
/** Every course, in the page's order: the open stages, the courses under a dome, the mountain stage. */
export const COURSES: readonly StageDef[] = [...STAGES, ...DOME_STAGES, ...MOUNTAIN_STAGES];

/** How far the road under a dome keeps from the dome's wall. A car is put back on the road 38 m from it (OFF_ROAD in
 *  race.ts), so it never comes near the wall: a car that hits it endangers everyone inside. */
export const DOME_WALL = 70;
const DOME_APART = 28;     // two parts of the road under a dome keep this far apart where they come back (traceLayout: 25)
const DOME_RUN_OFF = 120;  // road after the finish line: the car brakes by itself for 3 s there

// Corner grades: 0 is a hairpin, then 1 (slowest) to 6 (fastest). Radius in metres, angle range in degrees.
const CORNER = [
  { r: 15.5, a0: 150, a1: 178 }, { r: 20, a0: 75, a1: 118 }, { r: 30, a0: 50, a1: 108 }, { r: 45, a0: 35, a1: 95 },
  { r: 70, a0: 25, a1: 75 }, { r: 110, a0: 18, a1: 55 }, { r: 180, a0: 12, a1: 38 },
];

function layoutStage(def: StageDef, seed: number): Layout {
  const R = rng(seed), startS = 40, finishS = startS + def.km * 1000, total = finishS + 170;
  const segs: Seg[] = []; let len = 0, heading = 0, lastDir = R() < 0.5 ? -1 : 1;
  const push = (u: Unplaced) => { const g = u as Seg; g.s0 = len; len += g.len; g.s1 = len; segs.push(g); return g; };
  push({ type: 's', len: startS + 70 + R() * 80 });
  const wsum = def.sev.reduce((a, b) => a + b, 0);
  for (let guard = 0; guard < 600; guard++) {
    let x = R() * wsum, sev = 0;
    while (sev < 6 && (x -= def.sev[sev]!) > 0) sev++;
    const c = CORNER[sev]!;
    let ang = (c.a0 + R() * (c.a1 - c.a0)) * DEG;
    const rad = c.r * (sev === 0 ? 0.96 + R() * 0.12 : 0.9 + R() * 0.22);
    let dir = R() < 0.6 ? -lastDir : lastDir;
    const lim = (sev === 0 ? 140 : 105) * DEG;
    if (Math.abs(heading + dir * ang) > lim) dir = -dir;
    if (Math.abs(heading + dir * ang) > lim) { if (sev === 0) continue; ang = Math.min(ang, lim); dir = heading > 0 ? -1 : 1; }
    let k0 = 1, k1 = 1, shape: Corner['shape'] = '';
    const q = R();
    if (sev >= 2 && sev <= 5 && q < 0.14) { k0 = 0.6; shape = 't'; } else if (sev >= 2 && sev <= 5 && q < 0.24) { k1 = 0.6; shape = 'o'; }
    const clen = ang * rad / ((k0 + k1) / 2);
    const sl = R() < 0.26 ? 6 : 18 + Math.pow(R(), 1.8) * def.straight;
    if (len + clen + sl > finishS - 60) { if (finishS - 60 - len < 90) break; continue; }
    push({ type: 'c', sev, dir, ang, rad, k0, k1, shape, len: clen });
    push({ type: 's', len: sl });
    heading += dir * ang; lastDir = dir;
  }
  push({ type: 's', len: total - len });
  return { segs, total, startS, finishS };
}

// The layout of a course under a dome. Corners and straights as in layoutStage, without its rule that the road
// keeps going north: here each piece is walked before it is laid, and it must stay inside the dome and away from the
// road laid before it. Near the wall the road turns toward the middle. Returns null when it runs into a corner of
// its own making, and buildStage tries the next seed.
interface Walk { x: number; z: number; h: number; s: number; pts: number[] }
function layoutDome(def: StageDef, seed: number): Layout | null {
  const R = rng(seed), room = def.dome! - DOME_WALL, startS = 40, finishS = startS + def.km * 1000, total = finishS + DOME_RUN_OFF;
  const mz = -room, cell = 32, cells = new Map<number, number[]>(), laid: number[] = [];      // the start is at the edge of the room, heading north to the middle
  const key = (x: number, z: number): number => (Math.floor(x / cell) + 1024) + 2048 * (Math.floor(z / cell) + 1024);
  // walks a piece from where `w` ends, a metre at a time as traceLayout does, and keeps a point every 4 m
  const walk = (w: Walk, g: Unplaced): Walk | null => {
    const n = Math.max(1, Math.round(g.len)), ds = g.len / n, out: Walk = { x: w.x, z: w.z, h: w.h, s: w.s, pts: [] };
    for (let i = 0; i < n; i++) {
      const k = g.type === 'c' ? g.dir * lerp(g.k0, g.k1, (i + 0.5) / n) / g.rad : 0, m = out.h + k * ds * 0.5;
      out.x += Math.sin(m) * ds; out.z -= Math.cos(m) * ds; out.h += k * ds; out.s += ds;
      if ((i & 3) !== 3) continue;
      if (out.x * out.x + (out.z - mz) * (out.z - mz) > room * room) return null;
      const cx = Math.floor(out.x / cell), cz = Math.floor(out.z / cell);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const l = cells.get(key((cx + a) * cell, (cz + b) * cell)); if (!l) continue;
        for (const j of l) if (out.s - laid[j + 2]! > 120 && Math.hypot(out.x - laid[j]!, out.z - laid[j + 1]!) < DOME_APART) return null;
      }
      out.pts.push(out.x, out.z, out.s);
    }
    return out;
  };
  const keep = (w: Walk): Walk => {
    for (let i = 0; i < w.pts.length; i += 3) { const k = key(w.pts[i]!, w.pts[i + 1]!); let l = cells.get(k); if (!l) cells.set(k, l = []); l.push(laid.length); laid.push(w.pts[i]!, w.pts[i + 1]!, w.pts[i + 2]!); }
    return w;
  };
  const segs: Seg[] = []; let len = 0;
  const push = (u: Unplaced): void => { const g = u as Seg; g.s0 = len; len += g.len; g.s1 = len; segs.push(g); };
  const first: Unplaced = { type: 's', len: startS + 50 + R() * 40 };
  const start = walk({ x: 0, z: 0, h: 0, s: 0, pts: [] }, first);
  if (!start) return null;
  let at: Walk = keep(start); push(first);
  const wsum = def.sev.reduce((a, b) => a + b, 0);
  let lastDir = R() < 0.5 ? -1 : 1, misses = 0;
  for (let guard = 0; guard < 600 && misses < 12; guard++) {
    let x = R() * wsum, sev = 0;
    while (sev < 6 && (x -= def.sev[sev]!) > 0) sev++;
    const c = CORNER[sev]!, ang = (c.a0 + R() * (c.a1 - c.a0)) * DEG;
    const rad = c.r * (sev === 0 ? 0.96 + R() * 0.12 : 0.9 + R() * 0.22);
    let k0 = 1, k1 = 1, shape: Corner['shape'] = '';
    const q = R();
    if (sev >= 2 && sev <= 5 && q < 0.14) { k0 = 0.6; shape = 't'; } else if (sev >= 2 && sev <= 5 && q < 0.24) { k1 = 0.6; shape = 'o'; }
    const clen = ang * rad / ((k0 + k1) / 2);
    let sl = R() < 0.26 ? 6 : 18 + Math.pow(R(), 1.8) * def.straight;
    if (len + clen + sl > finishS - 60) { if (finishS - 60 - len < 90) break; sl = finishS - 60 - len - clen; if (sl < 6) continue; }
    // out near the wall, toward the middle; else mostly the other way from the last corner
    const far = Math.hypot(at.x, at.z - mz) > room * 0.4, side = -at.x * Math.cos(at.h) + (mz - at.z) * Math.sin(at.h);
    const dir = far ? (side > 0 ? 1 : -1) : R() < 0.6 ? -lastDir : lastDir;
    let done = false;
    for (const [d, l] of [[dir, sl], [dir, 6], [-dir, sl], [-dir, 6]] as const) {
      const corner: Unplaced = { type: 'c', sev, dir: d, ang, rad, k0, k1, shape, len: clen }, straight: Unplaced = { type: 's', len: l };
      const a = walk(at, corner), b: Walk | null = a && walk(a, straight);
      if (!a || !b) continue;
      keep(a); keep(b); push(corner); push(straight); at = b; lastDir = d; done = true;
      break;
    }
    misses = done ? 0 : misses + 1;
  }
  if (finishS - 60 - len >= 90) return null;      // it ran into a corner before the stage was long enough
  const last: Unplaced = { type: 's', len: total - len };
  if (!walk(at, last)) return null;
  push(last);
  return { segs, total, startS, finishS, dome: [0, mz] };
}

// Follows the layout metre by metre. Returns null if the road comes too close to itself.
function traceLayout(lay: Layout): Trace | null {
  const n = Math.ceil(lay.total) + 1, k = new Float32Array(n);
  for (const g of lay.segs) if (g.type === 'c') {
    for (let i = Math.round(g.s0), e = Math.round(g.s1); i < e && i < n; i++) k[i] = g.dir * lerp(g.k0, g.k1, (i + 0.5 - g.s0) / g.len) / g.rad;
  }
  // soften the steps in curvature, so corners have an entry and an exit
  for (let pass = 0; pass < 2; pass++) {
    const w = 6, src = k.slice(); let sum = 0;
    for (let i = -w; i <= w; i++) sum += src[clamp(i, 0, n - 1)]!;
    for (let i = 0; i < n; i++) { k[i] = sum / (2 * w + 1); sum += src[clamp(i + w + 1, 0, n - 1)]! - src[clamp(i - w, 0, n - 1)]!; }
  }
  const x = new Float64Array(n), z = new Float64Array(n), phi = new Float64Array(n);
  for (let i = 1; i < n; i++) {
    const m = phi[i - 1]! + k[i - 1]! * 0.5;
    phi[i] = phi[i - 1]! + k[i - 1]!; x[i] = x[i - 1]! + Math.sin(m); z[i] = z[i - 1]! - Math.cos(m);
  }
  // self-avoidance
  const cell = 28, hash = new Map<string, number[]>();
  for (let i = 0; i < n; i += 8) {
    const cx = Math.floor(x[i]! / cell), cz = Math.floor(z[i]! / cell);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const l = hash.get((cx + a) + ',' + (cz + b));
      if (l) for (const j of l) if (i - j > 90 && Math.hypot(x[i]! - x[j]!, z[i]! - z[j]!) < 25) return null;
    }
    const key = cx + ',' + cz; let l = hash.get(key); if (!l) hash.set(key, l = []); l.push(i);
  }
  return { n, k, x, z, phi };
}

// The road as traced, if it stays DOME_WALL inside the dome: traceLayout smooths the corners, and the road moves a
// little from where layoutDome walked it.
function insideDome(tr: Trace | null, [mx, mz]: [number, number], r: number): Trace | null {
  if (!tr) return null;
  for (let i = 0; i < tr.n; i++) if (Math.hypot(tr.x[i]! - mx, tr.z[i]! - mz) > r - DOME_WALL) return null;
  return tr;
}

export function buildStage(def: StageDef): Road {
  let lay: Layout | undefined, tr: Trace | null = null, seed = 0;
  for (let attempt = 0; attempt < 500 && !tr; attempt++) {
    seed = def.seed * 1000 + attempt;
    if (def.dome) { lay = layoutDome(def, seed) ?? undefined; tr = lay ? insideDome(traceLayout(lay), lay.dome!, def.dome) : null; }
    else { lay = layoutStage(def, seed); tr = traceLayout(lay); }
  }
  if (!tr || !lay) throw new Error('no layout for ' + def.id);
  const R = rng(seed + 5), n = Math.floor(lay.total / DS) + 1, margin = 190;
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < tr.n; i++) { minX = Math.min(minX, tr.x[i]!); maxX = Math.max(maxX, tr.x[i]!); minZ = Math.min(minZ, tr.z[i]!); maxZ = Math.max(maxZ, tr.z[i]!); }
  if (lay.dome && def.dome) {      // the land is built under the whole dome
    const [mx, mz] = lay.dome, r = def.dome;
    minX = Math.min(minX, mx - r); maxX = Math.max(maxX, mx + r); minZ = Math.min(minZ, mz - r); maxZ = Math.max(maxZ, mz + r);
  }
  const st = {
    def, seed, n, length: (n - 1) * DS, startS: lay.startS, finishS: lay.finishS, segs: lay.segs,
    sizeX: maxX - minX + margin * 2, sizeZ: maxZ - minZ + margin * 2,
    px: new Float32Array(n), py: new Float32Array(n), pz: new Float32Array(n), tx: new Float32Array(n), tz: new Float32Array(n),
    kap: new Float32Array(n), bank: new Float32Array(n), hw: new Float32Array(n), dl: new Float32Array(n), dr: new Float32Array(n),
  } as Road;

  // crests: on the longer straights, and over a few fast corners
  const crests: Crest[] = [];
  const straights = lay.segs.filter((g, i) => g.type === 's' && g.len >= 120 && i > 0 && i < lay.segs.length - 1);
  for (let i = straights.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)), t = straights[i]!; straights[i] = straights[j]!; straights[j] = t; }
  for (const g of straights.slice(0, def.crests)) {
    const h = 0.9 + R() * 0.7, w = 17 + R() * 6;
    crests.push({ s: g.s0 + g.len * (0.4 + R() * 0.25), h, w, jump: h / w > 0.065 });
  }
  for (const g of lay.segs) if (g.type === 'c' && g.sev >= 4 && R() < 0.16) { crests.push({ s: (g.s0 + g.s1) / 2, h: 0.55 + R() * 0.35, w: 18, corner: g }); g.crest = true; }
  crests.sort((a, b) => a.s - b.s);
  st.crests = crests;

  const elev = (s: number): number => {
    let y = def.A1 * noise1(s / def.L1, seed + 11) + def.A2 * noise1(s / def.L2, seed + 12) + 0.45 * noise1(s / 31, seed + 13) + def.climb * s;
    for (const c of crests) { const u = (s - c.s) / c.w; if (u > -1 && u < 1) { const q = Math.cos(u * Math.PI / 2); y += c.h * q * q; } }
    return y;
  };
  const y0 = elev(0), snow = def.surface === 'snow';
  for (let i = 0; i < n; i++) {
    const j = Math.min(i * DS, tr.n - 1), s = i * DS;
    st.px[i] = tr.x[j]! - minX + margin; st.pz[i] = tr.z[j]! - minZ + margin; st.py[i] = 60 + elev(s) - y0;
    st.tx[i] = Math.sin(tr.phi[j]!); st.tz[i] = -Math.cos(tr.phi[j]!);
    st.kap[i] = tr.k[j]!;
    st.bank[i] = clamp(tr.k[j]! * 1.8, -0.07, 0.07) + 0.012 * noise1(s / 40, seed + 14);
    st.hw[i] = def.hw + 0.3 * noise1(s / 70, seed + 15);
    const a = clamp(0.5 + 0.9 * noise1(s / 55, seed + 16), 0, 1), b = clamp(0.5 + 0.9 * noise1(s / 55, seed + 17), 0, 1);
    if (snow) { st.dl[i] = -(0.3 + 0.4 * a); st.dr[i] = -(0.3 + 0.4 * b); }
    else { const k = def.surface === 'tarmac' ? 0.36 : 0.5; st.dl[i] = k * a; st.dr[i] = k * b; }
  }
  st.heading0 = tr.phi[Math.round(st.startS)]!;
  if (lay.dome && def.dome) st.dome = { x: lay.dome[0] - minX + margin, z: lay.dome[1] - minZ + margin, r: def.dome };

  // lookup grid for "which road sample is near this point"
  st.hcell = 20; st.hw_ = Math.ceil(st.sizeX / st.hcell) + 1; st.hash = new Map();
  for (let i = 0; i < n; i++) {
    const key = Math.floor(st.px[i]! / st.hcell) + Math.floor(st.pz[i]! / st.hcell) * st.hw_;
    let l = st.hash.get(key); if (!l) st.hash.set(key, l = []); l.push(i);
  }

  if (def.patches) st.patch = buildPatches(st, def.patches);
  buildNotes(st);
  return st;
}

// ---- pacenotes ----
function buildNotes(st: Road): void {
  const notes: Note[] = [], corners = st.segs.filter((g): g is Corner => g.type === 'c');
  const say = ['hairpin', 'one', 'two', 'three', 'four', 'five', 'six'];
  corners.forEach((g, i) => {
    const dirN = g.dir > 0 ? 'RIGHT' : 'LEFT', deg = g.ang / DEG;
    let text = g.sev + ' ' + dirN, spoken = say[g.sev] + ' ' + dirN.toLowerCase(), icon = g.sev >= 5 ? 'easy' : g.sev >= 2 ? 'turn' : 'tight';
    if (g.sev === 0) { text = 'HAIRPIN ' + dirN; spoken = 'hairpin ' + dirN.toLowerCase(); icon = 'hairpin'; }
    else if (g.sev === 1 && Math.abs(deg - 90) < 13) { text = 'SQUARE ' + dirN; spoken = 'square ' + dirN.toLowerCase(); }
    const sub: string[] = [];
    if (g.shape === 't') sub.push('TIGHTENS'); else if (g.shape === 'o') sub.push('OPENS');
    if (g.len > 85 && g.sev >= 2) sub.push('LONG');
    if (g.crest) sub.push('OVER CREST');
    const prev = corners[i - 1], next = corners[i + 1];
    const link = !!prev && g.s0 - prev.s1 < 22;
    const gap = (next ? next.s0 : st.finishS) - g.s1;
    const dist = gap > 70 ? clamp(Math.round(gap / 50) * 50, 50, 400) : 0;
    if (sub.length) spoken += ' ' + sub.join(' ').toLowerCase();
    if (dist) spoken += ', ' + dist;
    notes.push({ s: g.s0, s1: g.s1, kind: 'turn', dir: g.dir, sev: g.sev, text, sub: sub.join(' · '), dist, link, icon, spoken: (link ? 'into ' : '') + spoken });
  });
  for (const c of st.crests) if (!c.corner) notes.push({ s: c.s - c.w * 0.9, s1: c.s + c.w * 0.5, kind: 'crest', dir: 0, text: c.jump ? 'JUMP' : 'CREST', sub: '', dist: 0, icon: 'crest', spoken: c.jump ? 'jump' : 'crest' });
  notes.push({ s: st.finishS - 2, s1: st.finishS, kind: 'finish', dir: 0, text: 'FINISH', sub: '', dist: 0, icon: 'finish', spoken: 'finish' });
  notes.sort((a, b) => a.s - b.s);
  st.notes = notes;
}

// ---- where is this point relative to the road? ----
// out: i (sample before), t (0..1 to the next), d (metres right of the centre line), s. i < 0: nowhere near.
export function projectStage(st: Road, x: number, z: number, hint: number, out: Projection): Projection {
  const px = st.px, pz = st.pz, n = st.n;
  let bi = -1, bt = 0, bd = Infinity;
  const scan = (a: number, b: number): void => {
    if (a < 0) a = 0; if (b > n - 2) b = n - 2;
    for (let i = a; i <= b; i++) {
      const ax = px[i]!, az = pz[i]!, ex = px[i + 1]! - ax, ez = pz[i + 1]! - az;
      let t = ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez); t = t < 0 ? 0 : t > 1 ? 1 : t;
      const dx = x - ax - ex * t, dz = z - az - ez * t, d = dx * dx + dz * dz;
      if (d < bd) { bd = d; bi = i; bt = t; }
    }
  };
  if (hint >= 0) scan(hint - 10, hint + 10);
  if (bd > RIB * RIB) {            // off the ribbon, or no hint: look everywhere close
    const c = st.hcell, cx = Math.floor(x / c), cz = Math.floor(z / c); let bj = -1, bjd = bd;
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) {
      const l = st.hash.get(cx + a + (cz + b) * st.hw_); if (!l) continue;
      for (let q = 0; q < l.length; q++) { const j = l[q]!, dx = x - px[j]!, dz = z - pz[j]!, d = dx * dx + dz * dz; if (d < bjd) { bjd = d; bj = j; } }
    }
    if (bj >= 0) scan(bj - 2, bj + 1);
  }
  out.i = bi;
  if (bi < 0) { out.t = 0; out.d = 1e6; out.s = 0; return out; }
  const tx = st.tx[bi]! + (st.tx[bi + 1]! - st.tx[bi]!) * bt, tz = st.tz[bi]! + (st.tz[bi + 1]! - st.tz[bi]!) * bt, tl = Math.hypot(tx, tz) || 1;
  const cx = px[bi]! + (px[bi + 1]! - px[bi]!) * bt, cz = pz[bi]! + (pz[bi + 1]! - pz[bi]!) * bt;
  out.t = bt; out.s = (bi + bt) * DS;
  out.d = ((x - cx) * -tz + (z - cz) * tx) / tl;   // right = (-tz, tx)
  return out;
}

// Height of the road ribbon's cross-section (before it is blended into the terrain).
export function ribbonProfile(d: number, hw: number, yc: number, bank: number, dl: number, dr: number): number {
  const ad = d < 0 ? -d : d;
  if (ad <= hw) { const q = d / hw; return yc - bank * d + CROWN * (1 - q * q); }
  const sg = d < 0 ? -1 : 1, e = ad - hw, D = d < 0 ? dl : dr;
  const base = yc - bank * sg * (hw + e * 0.4) - 0.04 * smooth(0, 0.8, e);
  return D >= 0 ? base - D * smooth(0.35, 1.1, e) * (1 - smooth(1.5, 2.7, e))      // ditch
    : base - D * smooth(0.05, 0.75, e) * (1 - smooth(1.4, 2.8, e));               // snowbank
}

// Terrain height from the grid (see 04-world.js). NaN outside the built terrain.
export function gridH(st: Stage, x: number, z: number): number {
  const g = st.grid, fx = x / g.cell, fz = z / g.cell, ix = Math.floor(fx), iz = Math.floor(fz);
  if (ix < 0 || iz < 0 || ix >= g.nx - 1 || iz >= g.nz - 1) return NaN;
  const o = ix + iz * g.nx, u = fx - ix, v = fz - iz, h = g.h;
  return (h[o]! * (1 - u) + h[o + 1]! * u) * (1 - v) + (h[o + g.nx]! * (1 - u) + h[o + g.nx + 1]! * u) * v;
}

// The ground under a point. out: h, zone, plus the fields of projectStage. `hint` is the last out.i for this point.
export function groundAt(st: Stage, x: number, z: number, hint: number, out: Ground): Ground {
  projectStage(st, x, z, hint, out);
  const ad = Math.abs(out.d);
  if (out.i < 0 || ad >= RIB) { out.h = gridH(st, x, z); out.zone = ZONE_OFF; return out; }
  const i = out.i, t = out.t;
  const hw = st.hw[i]! + (st.hw[i + 1]! - st.hw[i]!) * t, yc = st.py[i]! + (st.py[i + 1]! - st.py[i]!) * t;
  const bank = st.bank[i]! + (st.bank[i + 1]! - st.bank[i]!) * t;
  const dl = st.dl[i]! + (st.dl[i + 1]! - st.dl[i]!) * t, dr = st.dr[i]! + (st.dr[i + 1]! - st.dr[i]!) * t;
  let h = ribbonProfile(out.d, hw, yc, bank, dl, dr);
  const e = ad - hw;
  if (e > 2.6) { const g = gridH(st, x, z); if (g === g) h = lerp(h, g, smooth(2.6, RIB - hw, e)); }
  out.h = h;
  out.zone = e < -0.05 ? ZONE_ROAD : e < ((out.d < 0 ? dl : dr) < 0 ? 0.15 : 0.7) ? ZONE_VERGE : ZONE_OFF;
  return out;
}

// Position and direction of the road at station s (for cameras, resets, signs).
export function roadAt(st: Road, s: number): RoadPoint {
  const f = clamp(s / DS, 0, st.n - 1.001), i = Math.floor(f), t = f - i;
  const tx = lerp(st.tx[i]!, st.tx[i + 1]!, t), tz = lerp(st.tz[i]!, st.tz[i + 1]!, t), l = Math.hypot(tx, tz) || 1;
  return { x: lerp(st.px[i]!, st.px[i + 1]!, t), y: lerp(st.py[i]!, st.py[i + 1]!, t), z: lerp(st.pz[i]!, st.pz[i + 1]!, t), tx: tx / l, tz: tz / l, hw: lerp(st.hw[i]!, st.hw[i + 1]!, t), i };
}
