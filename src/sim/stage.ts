// The stages: their roads, their pacenotes and the ground. The reference speeds are not here: they depend on the car and on the
// environment as well, so they are in pace.ts.
//
// Stage layout: the road's centre line, its height, width, banking, ditches and pacenotes.
// A stage is built from a seed, so the same stage is the same road every time. Pure: no DOM.
//
// World axes: +X east, +Y up, +Z south. A heading of 0 points north (-Z) and grows clockwise (to the right).
// The road is a row of samples every DS metres. A point near it has a station s (metres along) and an
// offset d (metres to the right of the centre line).

import { PEAT, TILLED_SOIL, type Land } from './land.ts';
import { TREAD, type Soil } from './soil.ts';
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
  /** More in the road (see RoadDef): dips, bumps, narrow places, bridges, drops, junctions, corners to cut and not to,
   *  and hairpins up a slope. With none, the road is as the layout and its crests make it. */
  road?: RoadDef;
  /** A road laid for another gravity than Earth's (see Laying). With none, it is laid with the numbers of every other road. */
  laying?: Laying;
  /** How many splits the stage has, at even parts of its way (splitShares): 2 where it does not say. At most 4, as many
   *  as have a banner (render/textures.ts). */
  splits?: number;
  /** The stage driven the other way (otherWay): the road of the stage it reverses, turned. */
  reverse?: boolean;
  /** A sprint (sprintOf): the stage that it is the first part of. Its road is that stage's, with the finish sooner. */
  short?: StageDef;
  /** A test track (game/proving.ts), in place of a layout of corners: one straight road on flat ground, with no ditch,
   *  bank or hills. `crests`: its jumps, each `at` m past the start line, `h` m high and `w` m to each side. `open`:
   *  the ground to each side is the road's too, flat and bare for `open` m, to drive where the driver likes. `bend`: one
   *  bend of `ang` degrees at a constant radius `rad` m, from `at` m past the start line, to the left (`dir` −1) or the
   *  right (1); straight before and after it. */
  test?: { crests?: { at: number; h: number; w: number }[]; open?: number; bend?: { at: number; rad: number; ang: number; dir: -1 | 1 } };
  /** No wind blows on it (wind.ts: stageWind), as on a test track: the driving school's courses, whose targets were measured
   *  in still air. */
  calm?: boolean;
  /** The share of this stage that its sprint is, in place of SPRINT.share: for a stage whose sprint would end before
   *  what the stage is named for. Read by sprintOf only. */
  sprint?: number;
  /** A course laid on a landform of one world's land (LAND_STAGES): the landform. The road keeps to a band of it
   *  (layoutBand), and the land beyond the road takes its shape (formHeight). */
  form?: LandForm;
  /** The world (its id) that the course is laid for: Earth's courses 'earth', a course on a landform its world's.
   *  None for the courses under a dome, the test tracks, the stage of the day and a stage of the driver's own, which
   *  are for any world. Not read by the simulation: the menu sorts by it (since 2026-12-18; until then only the courses
   *  on a landform had it, and were offered only on their world). */
  world?: string;
  /** What stands along the stage (docs/PLAN.md, X): from `at` of its length on, to the next, one ZoneKind. With none,
   *  drawn from its seed (zonesFrom). Read on Earth's land where things grow; elsewhere it is all as the land has it. */
  zones?: ZoneDef[];
  /** The land's own zones along the stage on another world (docs/PLAN.md, Y): from `at` of its length on, one
   *  LandZoneKind. With none, drawn from its seed (landZonesOf). Read where nothing grows and not under a dome. */
  landZones?: LandZoneDef[];
}
/** The land's own kinds of ground along a stage on another world (world.ts: LAND_ZONES): plain, as the land is; strewn,
 *  a field of boulders such as lies round a young crater or on a rocky plain; smooth, younger or wind-laid ground with
 *  few rocks and, on the Moon, fewer craters. */
export type LandZoneKind = 'plain' | 'strewn' | 'smooth';
export const LAND_ZONE_KINDS: readonly LandZoneKind[] = ['plain', 'strewn', 'smooth'];
export interface LandZoneDef { at: number; kind: LandZoneKind }
/** A stage's zones of land: its own, or drawn from its seed, from a stream of numbers of their own. A course under a
 *  dome or a test track has none: it is plain throughout. Plain stretches 600 to 1600 m long, smooth 500 to 1500 m,
 *  strewn 250 to 600 m (a field of boulders round a crater is small); never two of a kind in a row. Chosen. */
export function landZonesOf(def: StageDef): LandZoneDef[] {
  if (def.landZones) return def.landZones;
  if (def.dome || def.test) return [{ at: 0, kind: 'plain' }];
  const R = rng(def.seed * 67 + 5), len = def.km * 1000, out: LandZoneDef[] = [];
  let at = 0, r0 = R(), kind: LandZoneKind = r0 < 0.5 ? 'plain' : r0 < 0.75 ? 'smooth' : 'strewn';
  while (at < 1) {
    out.push({ at, kind });
    at += (kind === 'strewn' ? 250 + R() * 350 : kind === 'plain' ? 600 + R() * 1000 : 500 + R() * 1000) / len;
    const r = R();
    kind = kind === 'plain' ? (r < 0.5 ? 'strewn' : 'smooth') : kind === 'strewn' ? (r < 0.6 ? 'plain' : 'smooth') : r < 0.6 ? 'plain' : 'strewn';
  }
  return out;
}
/** What stands along a stretch of a stage (world.ts): forest, as the stages were; farmland, fields with few trees,
 *  fences along the road and farms; a village, houses and stone walls by the road and a crowd; moor, open land with
 *  almost no trees. */
export type ZoneKind = 'forest' | 'farmland' | 'village' | 'moor';
export const ZONE_KINDS: readonly ZoneKind[] = ['forest', 'farmland', 'village', 'moor'];
export interface ZoneDef { at: number; kind: ZoneKind }
/** A stage's zones: its own, or drawn from its seed, from a stream of numbers of their own. A course under a dome, on a
 *  landform or a test track has none: it is forest throughout, which on its land means as the land has it. Stretches
 *  of forest 600 to 2000 m long, farmland and moor 500 to 1500 m, villages 250 to 450 m; never two of a kind in a row,
 *  and a village only between other kinds. Chosen. */
export function zonesOf(def: StageDef): ZoneDef[] {
  if (def.zones) return def.zones;
  if (def.dome || def.form || def.test) return [{ at: 0, kind: 'forest' }];
  const R = rng(def.seed * 53 + 11), len = def.km * 1000, out: ZoneDef[] = [];
  let at = 0, kind: ZoneKind = R() < 0.25 ? 'village' : 'forest';
  while (at < 1) {
    out.push({ at, kind });
    at += (kind === 'village' ? 250 + R() * 200 : kind === 'forest' ? 600 + R() * 1400 : 500 + R() * 1000) / len;
    const r = R();
    kind = kind === 'village' ? (r < 0.6 ? 'farmland' : 'forest')
      : kind === 'farmland' ? (r < 0.35 ? 'village' : r < 0.8 ? 'forest' : 'moor')
      : kind === 'forest' ? (r < 0.5 ? 'farmland' : r < 0.65 ? 'village' : 'moor')
      : r < 0.6 ? 'forest' : 'farmland';
  }
  return out;
}
/** A landform that a course is laid on. A crater: the road runs round it on the outer flank of its rim, between
 *  `band[0]` and `band[1]` m outside the rim's crest; `rim` is the crest's height above the land around, `depth` the
 *  floor's below the crest. Dunes: linear dunes `height` high and `width` across at their foot, their crests `spacing`
 *  apart and wandering `wander` m to either side; the road runs along the corridor between two of them, within `band` m
 *  of a line `mid` m east of its middle, and rides up and down a dune's flank where it comes onto one (buildStage).
 *  A canyon: `width` m from rim to rim and `depth` m deep, its floor flat for `floor` m, its middle winding `wander` m to
 *  either side every `wave` m (canyonMid); the road runs along it, within `band` m of a line `mid` m to the right of the
 *  middle as it goes, and rides up the foot of that wall and down again. An island: a cap `diameter` m across and
 *  `height` m high, round which the land goes on down to `deep` m under its shore; the road runs round it, between
 *  `band[0]` and `band[1]` m from its middle, and rides up toward its top and down toward its shore. */
export type LandForm =
  | { kind: 'crater'; diameter: number; rim: number; depth: number; band: [inner: number, outer: number] }
  | { kind: 'dunes'; height: number; width: number; spacing: number; wander: number; band: number; mid: number }
  | { kind: 'canyon'; width: number; depth: number; floor: number; wander: number; wave: number; band: number; mid: number }
  | { kind: 'island'; diameter: number; height: number; deep: number; band: [inner: number, outer: number] };
/** The middle of a canyon `z` m south of where its road begins: how far east it is of its middle there, m, and how far
 *  it goes east for a metre south. */
export function canyonMid(f: { wander: number; wave: number }, z: number): [x: number, slope: number] {
  const a = 2 * Math.PI * z / f.wave;
  return [f.wander * (Math.cos(a) - 1), -f.wander * Math.sin(a) * 2 * Math.PI / f.wave];
}
/** A road laid for another gravity than Earth's. In a corner v² = μ g r, so on the Moon a corner of Earth's radius is
 *  taken at 0.41 of Earth's speed. Wider corners alone are faster but each lasts longer, so the angles shrink as the
 *  radii grow; and the faster car goes light over hills that a slower one rolls over (on crater-rim the road's bending
 *  down would take 0.64 of the car's weight with the other roads' shortest hills, and takes 0.07), so those are longer too.
 *  Read by layoutBand, buildStage, buildNotes and the pace; every number of it is chosen, by the stage that has it.
 *  corners: the seven grades, in place of CORNER: each one's radius, m, and its angles, degrees.
 *  jumps: straights laid for a jump, `len` m long, each after the first corner that ends past a share `at` of the stage's
 *  length, with a crest `h` m high and `w` m to each side at its middle, so that it is as good the other way. They are
 *  the road's only crests on straights (StageDef.crests is not read).
 *  corner: the half-length of a crest over a corner, m.  swell: the wavelength of the shortest of the road's hills, m.
 *  widest: the most the road runs to each side, m, in place of WIDTH_ENDS'.  long: how long a corner is called LONG
 *  from, m.  over: what the pace's speeds over jumps and crests are multiplied by (pace.ts). */
export interface Laying {
  corners: readonly CornerGrade[];
  jumps: { at: readonly number[]; len: number; h: readonly [least: number, most: number]; w: readonly [least: number, most: number] };
  corner: number; swell: number; widest: number; long: number; over: number;
}
export interface CornerGrade { r: number; a0: number; a1: number }
/** How many of each part a road has (the plan's step 9). They are placed from a random stream of their own, after the
 *  road's own, so a stage without them is as it was.
 *  dips: dips on the straights, which the pace takes at a speed where the dip adds no more than the gravity to the load.
 *  bumps: stretches of short bumps.  narrows: narrow places.  bridges: narrow bridges with stone parapets over a gully.
 *  drops: corners where the land falls away on the outside.  junctions: corners at a junction, where a side road goes
 *  on straight.  cuts: of the corners of grades 2 to 5, the share called "cut" (the inside is level, with no ditch) or
 *  "don't cut" (a rock at the apex), half and half.  lacets: a stack of `hairpins` hairpins up a slope at `at` of the
 *  stage's length, with legs of `leg` m between them, the road climbing at `grade` all the way up. */
export interface RoadDef {
  dips?: number; bumps?: number; narrows?: number; bridges?: number; drops?: number; junctions?: number; cuts?: number;
  lacets?: { at: number; hairpins: number; leg: number; grade: number };
  /** The road's surface changes, from `at` of the stage's length on, to `surface` (its road only: the verges and the
   *  ground beside the road stay the stage's own). */
  change?: { at: number; surface: Surface };
}
/** Where the parts of a road are (buildParts). Every s is in m along the road. */
export interface RoadParts {
  /** A dip: its bottom, its depth and its half-length (shaped as a crest upside down). */
  dips: { s: number; h: number; w: number }[];
  /** A stretch of bumps, each of height h and half-length w, one every `every` m. */
  bumps: { s0: number; s1: number; h: number; w: number; every: number }[];
  /** A narrow place or a bridge's deck: the road's half-width there. A bridge spans a gully `depth` m deep. */
  narrows: { s0: number; s1: number; hw: number; bridge?: boolean }[];
  bridges: { s0: number; s1: number; hw: number; depth: number }[];
  /** Where the land falls away beside the road: on its left (side −1) or right (1), by `depth` m. */
  drops: { s0: number; s1: number; side: number; depth: number }[];
  /** A side road at a junction: from (x, z) on the road straight on along (tx, tz) for `len` m, `hw` m to each side,
   *  from the road's height `y`. */
  side: { x: number; z: number; tx: number; tz: number; len: number; hw: number; y: number }[];
  /** A rock at the apex of each corner called "don't cut": x, z, its radius. */
  apex: number[];
  /** Where the road climbs a slope: from s0 to s1 at `grade`. */
  climbs: { s0: number; s1: number; grade: number }[];
  /** Where the road's surface changes, and to what: from s on the road is ZONE_OTHER. */
  change?: { s: number; surface: Surface };
}
// The parts' numbers, all chosen. A dip is 0.5 to 0.9 m deep over 32 to 44 m; the pace takes it where it adds no more than
// DIP_LOAD times the gravity to the load. Bumps 8 to 14 cm high over 6 m, one every 10 to 13 m, over 40 to 70 m. A narrow
// place is NARROW_HW m to each side over 30 to 70 m, tapering over 12 m; a bridge BRIDGE_HW over 16 to 26 m, tapering
// over 8, over a gully 4 to 7 m deep. A drop falls 10 to 16 m beside a corner. A side road is 70 m long, SIDE_HW to each
// side. A rock at an apex is 0.7 to 1 m across, its edge APEX_GAP m off the road.
export const DIP_LOAD = 1, NARROW_HW = 2.3, BRIDGE_HW = 2.5, SIDE_HW = 2.5, APEX_GAP = 0.25, LACET_R = 16;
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
/** The ground in mud: rougher and heaped as loose gravel is. A wheel sinks into it by its load, as into a soil (land.ts:
 *  MUD), to the road's bed under it at most, MUD_DEPTH m down. */
const MUD_ROUGH = 0.015, MUD_HEAP = 0.36;
/** How deep the mud in a dip is over the road's bed, m: chosen (a gravel road is let rut 25 to 50 mm, AASHTO as Skorseth
 *  & Selim give it; no measure of a dip's mud was found). A car's wheel sinks 3 to 4 cm into it, short of that. */
export const MUD_DEPTH = 0.1;
/** What the surface map makes of the ground at one point: the share of the grip that is left there, how much mud
 *  there is (0 to 1), what it adds to the ground's roughness, the heap there if it is more than the ground's, and how
 *  deep a rut is there and how it slopes across the road (dip, m, and its change with d, m per m). */
export interface Underfoot { grip: number; mud: number; rough: number; heap: number; dip: number; dipSlope: number }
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
  out.mud = 0; out.rough = 0; out.heap = 0; out.dip = 0; out.dipSlope = 0;
  if (zone === ZONE_ROAD && p.ruts) {
    const x = d - lineAt(p, i, t), u = (Math.abs(x) - RUT_APART) / RUT_HALF;
    if (u > -1 && u < 1) { const q = 1 - u * u; out.dip = p.ruts * q * q; out.dipSlope = -4 * p.ruts * u * q / RUT_HALF * (x < 0 ? -1 : 1); }
  }
  if (zone === ZONE_ROAD && p.loose) {
    const off = smooth(LINE_HALF, LINE_HALF + 1, Math.abs(d - lineAt(p, i, t))) * p.loose;
    f *= 1 + off * (Math.min(1, verge / mu) - 1);
    out.heap = off * GROUND.gravel[1].heap;
  }
  if (zone === ZONE_ROAD || zone === ZONE_VERGE || zone === ZONE_OTHER) {
    const ice = at(p.ice, i, t), mud = at(p.mud, i, t), shade = at(p.shade, i, t);
    if (ice) f *= 1 + ice * (Math.min(1, MU_ICE / mu) - 1);
    if (mud) { f *= 1 + mud * (Math.min(1, MU_MUD / mu) - 1); out.mud = mud; out.rough = MUD_ROUGH * mud; out.heap = Math.max(out.heap, MUD_HEAP * mud); }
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
export interface Straight { type: 's'; len: number; s0: number; s1: number; /** Laid for a jump (Laying). */ jump?: boolean }
export interface Corner {
  type: 'c'; sev: number; dir: number; ang: number; rad: number; k0: number; k1: number; shape: '' | 't' | 'o'; len: number; s0: number; s1: number; crest?: boolean;
  /** The parts of a road (RoadDef): called "cut" or "don't cut", at a junction, with a drop on the outside. */
  cut?: 'cut' | 'dont'; junction?: boolean; drop?: boolean;
}
export type Seg = Straight | Corner;
type Unplaced = Omit<Straight, 's0' | 's1'> | Omit<Corner, 's0' | 's1'>;
interface Layout {
  segs: Seg[]; total: number; startS: number; finishS: number; /** The middle of the dome, from where the road begins. */ dome?: [x: number, z: number];
  /** The crater's middle, or the corridor's, from where the road begins (layoutBand). */ form?: [x: number, z: number];
  /** A stack of hairpins up a slope: where it climbs, and its corners. */ lacets?: { s0: number; s1: number; grade: number; corners: Corner[] };
}
interface Trace { n: number; k: Float32Array; x: Float64Array; z: Float64Array; phi: Float64Array }
/** A crest: its top, its height and its half-length (shaped as cos² over ±w), and the corner it is on, if it is. Whether
 *  it is a jump depends on the speed and the gravity: the pace says (pace.ts: Pace.jumps). */
export interface Crest { s: number; h: number; w: number; corner?: Corner }
/** The speed at which a car leaves the ground at the top of a crest: where v²κ = g, with κ = h π² / 2w² its curvature
 *  there. */
export const liftSpeed = (c: Crest, gravity: number): number => c.w / Math.PI * Math.sqrt(2 * gravity / c.h);
/** What the co-driver calls a surface. */
export const SURFACE_NAMES: Record<Surface, string> = { gravel: 'GRAVEL', snow: 'SNOW', tarmac: 'TARMAC' };
export interface Note {
  s: number; s1: number; kind: 'turn' | 'crest' | 'finish' | 'dip' | 'bumps' | 'narrow' | 'bridge' | 'surface'; dir: number; sev?: number; text: string; sub: string; dist: number; link?: boolean; icon: string; spoken: string;
  /** The crest that the note is of, or that its corner is over: its place in Road.crests. The race calls it a jump or a
   *  crest by its pace (race.ts: callsOf). */
  crest?: number;
}
/** A point of the road: where it is, which way it runs, how wide it is, and the sample before it. */
export interface RoadPoint { x: number; y: number; z: number; tx: number; tz: number; hw: number; i: number }
/** What projectStage writes: the road sample before the point (below 0: nowhere near), how far to the next, the offset to the right, the station. */
export interface Projection { i: number; t: number; d: number; s: number }
/** What groundAt writes: the projection, and the height and the zone of the ground there. */
export interface Ground extends Projection { h: number; zone: number }
// The next four are built by world.ts.
/** The land on a grid of `cell` metres. `steep`: the steepest slope of any of its cells, rise per metre (the land is
 *  no steeper than that between its points; physics.ts finds where a wheel meets it by that). */
export interface Grid {
  nx: number; nz: number; cell: number; h: Float32Array; dm: Float32Array; steep: number;
  /** On a stage with zones: the road's sample nearest each point of the grid (of every third), or −1. */
  near?: Int32Array;
}
export interface Gate { s: number; kind: 'start' | 'finish'; q: RoadPoint; w: number; yl: number; yr: number }
/** Trees, rocks and posts: circles, three numbers each (x, z, r), in cells of `cell` m. `top`, one for each, is the
 *  height of its top over the sea (absolute y, as the car's), which a car whose lowest point is higher passes over
 *  (physics.ts: collideObstacles); one with none, or past its end, a car meets at any height. */
export interface Obstacles {
  list: number[]; cell: number; w: number; map: Map<number, number[]>; top?: number[];
  /** The fences' posts, which give way (physics.ts: breaks): each one's place in `list`, to its place in Stage.roadside. */
  gives?: Map<number, number>;
}
/** Walls (world.ts: walls): segments, five numbers each (x0, z0, x1, z1, and r, how far the wall reaches to either
 *  side of the line), which stop a car as a tree does (physics.ts: collideWalls). In cells of `cell` m, each wall
 *  listed in every cell that holds a point within its r and WALL_REACH of it: so a car's circle, which is smaller,
 *  meets every wall it touches in the one cell its middle is in. */
export interface Walls { list: number[]; cell: number; w: number; map: Map<number, number[]>; top?: number[] }
/** How high each thing that stops a car stands, m, from its foot to its top: as render draws them (render/models.ts,
 *  roadside.ts, stage-mesh.ts), which the tests hold it to. A rock's, a spruce's and a birch's are those of the model
 *  at a scale of 1 (an instance's scale and its height's scale multiply it); a house's wall a car never passes over,
 *  since inside it nothing stops the car. Chosen with the models (roadside.ts has the sizes, from memory). */
export const TOPS = { fence: 1.2, pole: 8, chevron: 1.7, km: 1.0, stone: 0.9, gate: 5.1, rock: 0.944, spruce: 12, birch: 11.3 } as const;
/** Beyond a car's circle (its bumperR), and more: how far a wall is listed in the cells around it. */
export const WALL_REACH = 1.5;
export type InstanceKind = 'spruce' | 'birch' | 'rock' | 'fern' | 'tuft';
/** The buildings (world.ts: farms), each a model of its own (render/models.ts). */
export type BuildingKind = 'house' | 'barn' | 'shed';
/** The things of a camp on another world and of a colony under a dome (world.ts: camps), each a model of its own
 *  (render/models.ts: buildBase): a habitat, a lander, an open rover for two, a rover that drives itself, a lander
 *  that flies, a solar array and a mast. */
export type BaseKind = 'habitat' | 'lander' | 'buggy' | 'rover' | 'rotorcraft' | 'array' | 'mast';
export const BASE_KINDS: readonly BaseKind[] = ['habitat', 'lander', 'buggy', 'rover', 'rotorcraft', 'array', 'mast'];
/** The life of LHS 1140 b (world.ts: life), each a model of its own (render/models.ts: buildLife): a dark mat on the
 *  snow, a low cushion as a stromatolite is, and a short stout frond. */
export type LifeKind = 'mat' | 'cushion' | 'frond';
export const LIFE_KINDS: readonly LifeKind[] = ['mat', 'cushion', 'frond'];
/** Things beside the road (world.ts: roadside): a fence's post with its rails to the next, a pole for wires, a chevron
 *  board on the outside of a tight corner, a post for the kilometres, a pole that marks the edge of a road in snow, and
 *  in a village a stone wall's stretch to the next (world.ts: villages). */
export type RoadsideKind = 'fence' | 'pole' | 'chevron' | 'km' | 'snowpole' | 'stone';
export interface RoadsideThing {
  kind: RoadsideKind;
  /** Where it stands, on the ground. */
  x: number; y: number; z: number;
  /** A level unit vector: a fence's rails and a pole's wires run along it to the next of the run, `len` m away (0: the
   *  last of its run), where the ground is at `y1`; a board or a plate faces along it. */
  ax: number; az: number; len: number; y1: number;
  /** A chevron's turn (1 to the right, −1 to the left); a kilometre post's number. */
  n: number;
}
export interface Instances { data: Float32Array; ranges: Map<number, [first: number, count: number]>; count: number }
/** A group of spectators (world.ts: spectators): where it stands, how far its people stand from its middle, and the
 *  ring round it that a car may not enter (race.ts puts a car back on the road before it does). */
export interface Crowd { x: number; z: number; r: number; ring: number; s: number }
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
  /** A test track with open ground (StageDef.test.open): how far to each side of the road the ground is the road's, m. */
  open?: number;
  /** A course on a landform (StageDef.form): the crater's middle, or a point on the middle of the dunes' corridor,
   *  which runs north and south. */
  form?: { x: number; z: number };
  /** The surface map of a road whose StageDef asks for one. */
  patch?: PatchMap;
  /** The parts of a road whose StageDef asks for them. */
  parts?: RoadParts;
  /** The zone of each sample (its number in ZONE_KINDS), on a stage whose zones are not forest throughout (zonesOf).
   *  A sample before the start has the first zone's, one past the finish the last's. */
  zone?: Float32Array;
  /** The land's zone of each sample (its number in LAND_ZONE_KINDS), where the stage's land is not plain throughout
   *  (landZonesOf); read on another world. */
  landZone?: Float32Array;
}
/** A whole stage, as generateStage in world.ts makes it: the road, the land, the obstacles and the scenery. */
export interface Stage extends Road {
  grid: Grid; gates: Gate[]; obst: Obstacles; walls: Walls; chunkSize: number; chunkW: number; inst: Record<InstanceKind, Instances>;
  /** What stands beside the road, as one list (drawn as one mesh: render/roadside.ts). */
  roadside: RoadsideThing[];
  /** Spectators: the groups, and the people standing and sitting, as instances (whose tint picks their clothes); off
   *  Earth none, and cameras on stands where they would be (world.ts: spectators). */
  crowds: Crowd[]; people: { stand: Instances; sit: Instances; cameras: Instances };
  /** Buildings, as instances of each kind (whose tint picks their paint: world.ts, paint), and the farms' yards. */
  buildings: Record<BuildingKind, Instances>; farms: { x: number; z: number }[];
  /** A camp's things on another world, or a colony's under a dome, as instances of each kind, and where each camp or
   *  group of the colony stands. */
  base: Record<BaseKind, Instances>; camps: { x: number; z: number }[];
  /** The life of LHS 1140 b by the road, as instances of each kind: none elsewhere. */
  life: Record<LifeKind, Instances>;
  /** The land it is built on (land.ts). */
  land: Land;
}

export const DS = 2;              // metres between road samples
export const RIB = 9;             // half width of the road ribbon: road + verge + ditch, shaped by the road
const CROWN = 0.05;        // the middle of the road stands this much higher than its edges
export const ZONE_ROAD = 0, ZONE_VERGE = 1, ZONE_OFF = 2;
/** The road past a change of surface (RoadDef.change). */
export const ZONE_OTHER = 3;
/** Off the road on Earth's land where things grow (softZones): a ploughed field, past the fence, FIELD_EDGE m and more
 *  beyond the road's edge where the stage's zone is farmland; and moor, off the road where it is moor. */
export const ZONE_FIELD = 4, ZONE_MOOR = 5;
/** A field begins this far beyond the road's edge, m: at its fence (world.ts: FENCE_BESIDE). */
export const FIELD_EDGE = 6;
const FARMLAND = ZONE_KINDS.indexOf('farmland'), MOOR = ZONE_KINDS.indexOf('moor');

/** What the ground of one zone is like, whatever drives on it.
 *  kind: for the sound and the dust.  rough: bump height in m.
 *  layer: loose stuff over a firm floor, which a wheel sinks into and a body ploughs (Layer).
 *  heap: loose ground that a sliding tyre pushes up in front of itself pushes back: with a full heap, by this share
 *  of the wheel's load, on top of what the tyre grips (see physics.ts, "the heap"). So on loose gravel a car stops
 *  shorter on locked wheels than with wheels held at the slip where the tyre grips best: on 5 cm of loose crushed
 *  limestone, nine cars with anti-lock brakes stopped 27% longer on average than with their wheels locked (SAE
 *  1999-01-1287), which 0.36 gives the four-wheel-drive car on the loose gravel of a verge here (test/tyre.test.ts).
 *  On a swept road there is about half as much loose stuff to push, and snow is taken to be as gravel: those numbers
 *  are chosen, not measured.
 *  No ground holds a wheel by its speed: what holds it back is the tyre's rolling resistance (TyreGrip.rr), which
 *  counts the give of the ground with it, and where the ground is soft, the work of pressing the rut (a soil's
 *  compaction, a layer's strength) and the momentum of what a wheel that leads sets moving (a layer's plough). Car
 *  tyres roll at 0.010 to 0.015 on concrete and 0.30 on sand (Gillespie, Fundamentals of Vehicle Dynamics, p. 117, as
 *  Wikipedia's table of rolling resistance quotes it). Until 2026-12-12 grass held a wheel by 45 N per m/s (chosen),
 *  which at 72 km/h held a car back as much as 0.37 of its weight, more than sand: the rear-wheel-drive car could not
 *  pass 33 km/h on it at full throttle, the four-wheel-drive 85 (docs/notes/driving.md: Grass); deep snow by 260 N per
 *  m/s until 2026-12-14 (Deep snow), and the verges, of gravel by 8 and of snow by 40, until later that day (The
 *  verges). */
export interface GroundZone { kind: 'gravel' | 'grass' | 'snow' | 'deepsnow' | 'tarmac'; rough: number; heap: number; /** Soft ground (soil.ts): it sets the grip, the sinkage and the resistance to rolling. */ soil?: Soil; layer?: Layer }
/** Loose stuff over a firm floor: deep snow, the loose snow of a snow course's verge, the loose gravel of a verge. A
 *  wheel presses it to `pressed` kg/m³, as dense as it gets under a tyre, so it sinks to the floor of a rut
 *  depth (1 − density / pressed) deep (`rut`, m) whatever its load (Richmond's equation 1, for snow); the body's points
 *  meet that floor as ground. `density`, kg/m³: of the stuff as it lies. `strength`, J/m³: the work it takes to press
 *  a cubic metre of it to the rut's floor, which holds back a wheel that leads by strength b z (it presses b z m³ a
 *  metre: b the tread, z how far it has sunk), and a point of the body that leads by strength w p. A wheel that
 *  follows rolls in the rut of the one ahead. What a wheel or the body that leads sets moving, it sets moving at the
 *  speed of its front (physics.ts: the plough). */
export interface Layer { depth: number; density: number; pressed: number; rut: number; strength: number }
const layerOf = (depth: number, density: number, pressed: number, strength: (rut: number) => number): Layer => {
  const rut = depth * (1 - density / pressed);
  return Object.freeze({ depth, density, pressed, rut, strength: strength(rut) });
};
/** Richmond's equation 4: what snow of `density` kg/m³ holds a wheel that leads back by, N, with `a` m of its tyre's
 *  arc in the snow and its tread `b` m wide (P. W. Richmond, "Motion Resistance of Wheeled Vehicles in Snow", CRREL
 *  Report 95-7, 1995; its pages read on 2026-12-14, as text taken from their scans). */
export const snowHold = (density: number, a: number, b: number): number => 68.083 * (density * a * b) ** 0.9135;
/** Snow's strength, J/m³, with a rut `rut` m deep: Richmond's equation 4 for a wheel of 0.31 m (the four-wheel-drive
 *  car's; the four cars' are 0.30 to 0.31), over the section it presses, b z. It is less in deeper snow: the tyre's
 *  arc in the snow grows as the square root of the rut. */
const snowStrength = (density: number) => (rut: number): number => snowHold(density, 0.31 * Math.acos(1 - rut / 0.31), TREAD) / (TREAD * rut);
/** The deep snow off a snow course's road: 37 cm of settled snow at 200 kg/m³ (chosen: the deepest snow of CRREL's
 *  tests of wheeled vehicles in snow, which were in 10 to 37 cm at 110 to 250 kg/m³). A wheel presses it to 500 kg/m³
 *  under a tyre at up to 210 kPa, so its rut is h (1 − ρ / ρf) = 22 cm deep (Richmond's equation 1 and the final
 *  densities by pressure), and the wheel sinks that far into it. Its strength, 19 kJ/m³, holds a wheel that leads by
 *  about 850 N, 0.26 to 0.33 of its load in the four cars; a wheel that follows rolls at Richmond's 0.017 of its load
 *  (the deep-snow tyre's `rr`, vehicle.ts). So pressing it takes 0.15 to 0.19 of the four cars' weight on Earth, and
 *  under another gravity the same newtons at the wheels that lead: pressing snow is work against the snow's bonds, not
 *  its weight (Richmond's equation has no load in it).
 *  The cars' bodies clear it at rest by 6.5 to 9.5 cm, over the wheels sunk 22 cm, and reach it as they pitch and over
 *  bumps.
 *  Until 2026-12-14 deep snow held a wheel by 260 N per m/s (chosen), which held every car to under 9 km/h off the road:
 *  the drive could not pass it whatever the power; from then the snow was 25 cm, its rut 15 cm, and a wheel rode on its
 *  top as the picture showed it, until the user asked that the cars sink into it; until later that day pressing it was
 *  the deep-snow tyre's `rr`, 0.16 of the load, under every gravity. */
export const DEEP_SNOW: Layer = layerOf(0.37, 200, 500, snowStrength(200));
/** The loose snow of a snow course's verge, over the road's packed snow: 15 cm at 200 kg/m³ (chosen, within Richmond's
 *  tests: no measure of the snow at a ploughed road's edge was found), pressed to 500 kg/m³ as the deep snow is, so a
 *  rut of 9 cm. Its strength is 30 kJ/m³, and holds a wheel that leads by about 540 N. */
export const VERGE_SNOW: Layer = layerOf(0.15, 200, 500, snowStrength(200));
/** The loose gravel of a verge, over the graded floor of the road's bed: 5 cm (chosen, as the loose crushed limestone of
 *  SAE 1999-01-1287, the heap's test; a gravel road's wearing course is 4 to 5 cm, Alzubaidi, VTI meddelande 852A,
 *  1999, read in full), at 1510 kg/m³, dry gravel as it lies loose (Caterpillar's tables of earthwork volumes, read on
 *  its page), which traffic and rain shrink by 20% at least (Skorseth & Selim, Gravel Roads Maintenance and Design
 *  Manual, 2000, appendix C, read in full): a rut of 1 cm. Pressing it is in the verge's tyre's `rr` (0.035, chosen;
 *  0.02 on rolled gravel and 0.04 to 0.08 on loose worn gravel, as the Engineering ToolBox gives them, with no
 *  source), so its strength here is none: the layer gives the sinking and the plough. */
export const VERGE_GRAVEL: Layer = layerOf(0.05, 1510, 1510 / 0.8, () => 0);
/** The ground of a stage, by its surface: road, verge, off the road. */
export const GROUND: Record<Surface, [road: GroundZone, verge: GroundZone, off: GroundZone]> = {
  gravel: [{ kind: 'gravel', rough: 0.010, heap: 0.18 }, { kind: 'gravel', rough: 0.022, heap: 0.36, layer: VERGE_GRAVEL }, { kind: 'grass', rough: 0.05, heap: 0 }],
  snow: [{ kind: 'snow', rough: 0.007, heap: 0.18 }, { kind: 'snow', rough: 0.02, heap: 0.36, layer: VERGE_SNOW }, { kind: 'deepsnow', rough: 0.04, heap: 0.36, layer: DEEP_SNOW }],
  tarmac: [{ kind: 'tarmac', rough: 0.003, heap: 0 }, { kind: 'gravel', rough: 0.02, heap: 0.36, layer: VERGE_GRAVEL }, { kind: 'grass', rough: 0.05, heap: 0 }],
};

/** Of a tyre's grip on dry ground, the share it keeps on the same ground wet (the plan's step 8). The average peak
 *  adhesion of a tyre on asphalt is 0.8 to 0.9 dry and 0.5 to 0.6 wet, and on an earth road 0.68 dry and 0.55 wet: the
 *  table of average values in Wong's Theory of Ground Vehicles, as a reproduction of it gives it
 *  (https://www.scribd.com/doc/273091975/Theory-of-Ground-Vehicles; not checked against the book). Tarmac takes the
 *  ratio of the middles (0.55 / 0.85); gravel and grass take the earth road's (0.81: the table has no wet gravel, so
 *  this is chosen); snow keeps its grip, as rain is not offered on snow. A soil (the other worlds) has no rain. */
export const WET: Record<GroundZone['kind'], number> = { tarmac: 0.65, gravel: 0.81, grass: 0.81, snow: 1, deepsnow: 1 };
/** The share of its grip that each zone keeps: in rain the wet share of its ground, and exactly 1 where it is dry. */
export function wetShares(zones: readonly (GroundZone | undefined)[], rain: boolean): Zoned<number> {
  const w = (z: GroundZone | undefined): number => rain && z && !z.soil ? WET[z.kind] : 1;
  return zones.length > 3 ? [w(zones[0]), w(zones[1]), w(zones[2]), ...zones.slice(3).map(z => z ? w(z) : undefined)] as Zoned<number> : [w(zones[0]), w(zones[1]), w(zones[2])];
}
/** Something for each zone of a stage's ground: the road, the verge and off the road; and where the stage has them,
 *  the road past a change of surface, a ploughed field and moor (ZONE_OTHER, ZONE_FIELD, ZONE_MOOR). */
export type Zoned<T> = [road: T, verge: T, off: T, other?: T, field?: T, moor?: T];
/** A stage has fields and moor off its road where its zones have them, on Earth's land where things grow, on a course
 *  that is not on snow (where the deep snow lies over them). */
export const softZones = (st: { def: StageDef; land: Land; zone?: Float32Array }): boolean =>
  !!st.zone && st.land.plants && st.def.surface !== 'snow' && !st.land.looseSnow;
/** A ploughed field: soil tilled to a plough's depth, which a wheel sinks into by its load (land.ts: TILLED_SOIL). */
export const FIELD_GROUND: GroundZone = { kind: 'gravel', rough: 0.05, heap: 0, soil: TILLED_SOIL };
/** Moor: grass and heather over peat (land.ts: PEAT). */
export const MOOR_GROUND: GroundZone = { kind: 'grass', rough: 0.05, heap: 0, soil: PEAT };

/** The ground of a stage on its land. Where nothing grows, the ground off the road is the land's loose ground, not
 *  grass, and where the land has a soil (soil.ts) it is that soil: as rough as Earth's grass (an assumption), for the
 *  soil sinks and holds the wheel by its load. Off a course on frost (Mars) it is the soil too, under frost far
 *  thinner than a tyre's tread, and its verge is loose stuff under the frost, as a gravel verge is; until 2026-12-14 it
 *  was Earth's deep snow. Where the loose ground is snow, the verge and the ground off a sealed road are a snow
 *  course's. The road and its verge are graded and are as on Earth. On Earth's land where things grow, fields and moor
 *  lie off the road where the stage's zones have them (softZones). */
export function groundOf(st: { def: StageDef; land: Land; zone?: Float32Array }): Zoned<GroundZone> {
  const base = groundBesides(st), change = st.def.road?.change, other = change ? GROUND[change.surface][0] : undefined;
  return softZones(st) ? [base[0], base[1], base[2], other, FIELD_GROUND, MOOR_GROUND] : other ? [base[0], base[1], base[2], other] : base;
}
function groundBesides(st: { def: StageDef; land: Land }): [road: GroundZone, verge: GroundZone, off: GroundZone] {
  const g = GROUND[st.def.surface];
  if (st.land.looseSnow && st.def.surface !== 'snow') return [g[0], GROUND.snow[1], GROUND.snow[2]];
  // frost on a soil (Mars): water frost 10 to 200 µm thick (Viking Lander 2 at 48° N: Svitek & Murray, JGR 95 (1990)
  // 1495, read in full), on the soil, which the wheel sinks into; beside the road the loose stuff of a verge under it
  if (st.land.soil && st.def.surface === 'snow') return [g[0], { ...g[1], layer: VERGE_GRAVEL }, { kind: 'snow', rough: GROUND.gravel[2].rough, heap: 0, soil: st.land.soil }];
  if (st.land.soil && st.def.surface !== 'snow') return [g[0], g[1], { kind: 'gravel', rough: GROUND.gravel[2].rough, heap: 0, soil: st.land.soil }];
  return st.land.plants || g[2].kind !== 'grass' ? g : [g[0], g[1], { ...g[2], kind: 'gravel' }];
}

// the reference's stages were forest throughout until 2026-12-15, so that the reference held; since then they have
// fields, villages and moor as the other stages on Earth (AX of docs/PLAN.md), each in its first fifth forest, where the
// driving school's lessons on NORTH CUT and FROST LINE drive (proving.ts: SCHOOL_TRACKS). The zones are chosen.
export const STAGES: StageDef[] = [
  { id: 'north-cut', name: 'NORTH CUT', surface: 'gravel', label: 'GRAVEL', km: 6.4, seed: 7, hw: 3.1, world: 'earth',
    relief: 13, A1: 16, L1: 520, A2: 2.2, L2: 95, climb: 0,
    sev: [0.5, 1, 2.2, 3, 3, 2.4, 1.6], straight: 150, crests: 6, trees: 1, birch: 0.3, rocks: 1,
    zones: [{ at: 0, kind: 'forest' }, { at: 0.3, kind: 'farmland' }, { at: 0.42, kind: 'village' }, { at: 0.48, kind: 'farmland' }, { at: 0.6, kind: 'forest' }, { at: 0.84, kind: 'moor' }] },
  { id: 'frost-line', name: 'FROST LINE', surface: 'snow', label: 'SNOW', km: 5.1, seed: 19, hw: 2.9, world: 'earth',
    relief: 9, A1: 10, L1: 600, A2: 1.6, L2: 110, climb: 0,
    sev: [0.15, 0.5, 1.4, 2.6, 3.2, 3, 2.4], straight: 210, crests: 5, trees: 0.9, birch: 0.1, rocks: 0.5,
    zones: [{ at: 0, kind: 'forest' }, { at: 0.28, kind: 'farmland' }, { at: 0.46, kind: 'village' }, { at: 0.53, kind: 'forest' }, { at: 0.78, kind: 'moor' }] },
  { id: 'ridge-road', name: 'RIDGE ROAD', surface: 'tarmac', label: 'TARMAC', km: 7.2, seed: 31, hw: 3.3, world: 'earth',
    relief: 22, A1: 24, L1: 640, A2: 2, L2: 120, climb: 0.012,
    sev: [1.3, 1.6, 2.6, 3, 2.4, 1.6, 1], straight: 120, crests: 3, trees: 0.75, birch: 0.2, rocks: 2.2,
    zones: [{ at: 0, kind: 'forest' }, { at: 0.22, kind: 'village' }, { at: 0.28, kind: 'farmland' }, { at: 0.45, kind: 'forest' }, { at: 0.72, kind: 'moor' }, { at: 0.9, kind: 'forest' }] },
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
  { id: 'col-descent', name: 'COL DESCENT', surface: 'tarmac', label: 'TARMAC', km: 10, seed: 61, hw: 3.0, world: 'earth',
    relief: 26, A1: 4, L1: 600, A2: 0.8, L2: 110, climb: -0.072,
    sev: [1.6, 1.5, 2.2, 2.4, 1.8, 1.1, 0.5], straight: 110, crests: 1, trees: 0.5, birch: 0.05, rocks: 2.6,
    valley: { grade: 0.45, height: 700 }, patches: { ice: 0.05, damp: 0.15 },
    zones: [{ at: 0, kind: 'village' }, { at: 0.04, kind: 'forest' }, { at: 0.35, kind: 'moor' }, { at: 0.55, kind: 'forest' }, { at: 0.88, kind: 'farmland' }, { at: 0.95, kind: 'village' }] },
];
/** Stages with more in the road (the plan's step 9; RoadDef). `mill-race`, gravel through a forest along a stream: dips,
 *  bumps, narrow places, bridges over the stream's gullies, junctions, and corners to cut and not to. `switchbacks`,
 *  tarmac up a hillside: a stack of eight hairpins climbing at 9%, drops beside its corners, a narrow place, dips, a
 *  bridge, and corners to cut and not to; past the hairpins the tarmac ends, and the rest is gravel on tarmac's tyres. Not in STAGES; the page numbers them after the mountain stage. */
export const ROAD_STAGES: StageDef[] = [
  { id: 'mill-race', name: 'MILL RACE', surface: 'gravel', label: 'GRAVEL', km: 5.6, seed: 71, hw: 3.0, world: 'earth',
    relief: 11, A1: 12, L1: 520, A2: 2, L2: 95, climb: 0,
    sev: [0.4, 1, 2.2, 3, 3, 2.2, 1.4], straight: 160, crests: 3, trees: 1, birch: 0.35, rocks: 1,
    road: { dips: 4, bumps: 3, narrows: 2, bridges: 3, junctions: 3, cuts: 0.35 },
    zones: [{ at: 0, kind: 'forest' }, { at: 0.28, kind: 'farmland' }, { at: 0.44, kind: 'village' }, { at: 0.52, kind: 'farmland' }, { at: 0.68, kind: 'forest' }] },
  { id: 'switchbacks', name: 'SWITCHBACKS', surface: 'tarmac', label: 'TARMAC AND GRAVEL', km: 5.2, seed: 83, hw: 3.1, world: 'earth',
    relief: 18, A1: 14, L1: 600, A2: 1.6, L2: 110, climb: 0.008,
    sev: [0.8, 1.4, 2.4, 2.8, 2.2, 1.4, 0.8], straight: 120, crests: 2, trees: 0.6, birch: 0.1, rocks: 2,
    road: { dips: 2, narrows: 1, bridges: 1, drops: 5, cuts: 0.3, lacets: { at: 0.3, hairpins: 8, leg: 55, grade: 0.09 }, change: { at: 0.6, surface: 'gravel' } },
    zones: [{ at: 0, kind: 'farmland' }, { at: 0.13, kind: 'village' }, { at: 0.21, kind: 'forest' }, { at: 0.66, kind: 'moor' }],
    sprint: 0.5 },      // so that its sprint has the hairpins, which begin at 0.3 of it
];
/** The Moon's road (crater-rim's): corners about 3.2 times as wide as Earth's that turn half to two thirds as far, and
 *  five jumps. A crest of 2.2 m over 30 m to each side throws a car from 41 km/h there (liftSpeed), and the pace takes it at
 *  59: a flight of about 30 m. Chosen from what was driven (docs/notes/stages.md: CRATER RIM for the Moon). */
const MOON_LAYING: Laying = {
  corners: [
    { r: 46, a0: 150, a1: 178 }, { r: 64, a0: 50, a1: 80 }, { r: 100, a0: 32, a1: 60 }, { r: 155, a0: 20, a1: 45 },
    { r: 235, a0: 14, a1: 34 }, { r: 360, a0: 10, a1: 24 }, { r: 560, a0: 7, a1: 16 },
  ],
  jumps: { at: [0.08, 0.27, 0.48, 0.7, 0.87], len: 250, h: [1.8, 2.5], w: [28, 33] },
  corner: 60, swell: 90, widest: 5, long: 115, over: 1.35,
};
/** Titan's road (dune-corridor's): the Moon's with radii 0.85 as wide. A car's speed there ends at the air and not at the
 *  grip: on flat gravel the electric car reaches 54 km/h and the Titan rover 73, so on wider corners they go flat out. Four jumps
 *  that throw a car from 34 to 41 km/h. Chosen from what was driven (docs/notes/stages.md: DUNE CORRIDOR for Titan). */
const TITAN_LAYING: Laying = {
  corners: [
    { r: 39, a0: 150, a1: 178 }, { r: 54, a0: 50, a1: 80 }, { r: 85, a0: 32, a1: 60 }, { r: 132, a0: 20, a1: 45 },
    { r: 200, a0: 14, a1: 34 }, { r: 306, a0: 10, a1: 24 }, { r: 476, a0: 7, a1: 16 },
  ],
  jumps: { at: [0.1, 0.35, 0.6, 0.84], len: 220, h: [2, 2.6], w: [26, 30] },
  corner: 60, swell: 90, widest: 5, long: 115, over: 1.35,
};
/** Mars's road (nanedi-canyon's): radii about 2.3 times Earth's, where 2.6 would give Earth's speeds, and angles between
 *  Earth's and the Moon's; five jumps that throw a car from 45 to 58 km/h. Chosen from what was driven (docs/notes/stages.md:
 *  NANEDI CANYON, for Mars). */
const MARS_LAYING: Laying = {
  corners: [
    { r: 35.6, a0: 150, a1: 178 }, { r: 46, a0: 62, a1: 100 }, { r: 69, a0: 42, a1: 85 }, { r: 103.5, a0: 28, a1: 70 },
    { r: 161, a0: 20, a1: 55 }, { r: 253, a0: 14, a1: 40 }, { r: 414, a0: 10, a1: 28 },
  ],
  jumps: { at: [0.1, 0.3, 0.5, 0.7, 0.88], len: 200, h: [1.8, 2.4], w: [22, 26] },
  corner: 35, swell: 60, widest: 4.5, long: 100, over: 1.15,
};
/** LHS 1140 b's road (ice-coast's), the other way from the Moon's: 1.87 g holds a car to the road, and on Earth's corners the pace is
 *  past 110 km/h half of the way, so the corners are a little tighter than Earth's and turn further, one after another; its hills are as short as
 *  Earth's, and its four jumps short. Chosen from what was driven (docs/notes/stages.md: ICE COAST, for LHS 1140 b). */
const HIGH_LAYING: Laying = {
  corners: [
    { r: 16.3, a0: 150, a1: 178 }, { r: 20.7, a0: 80, a1: 130 }, { r: 28.7, a0: 60, a1: 120 }, { r: 41.4, a0: 45, a1: 110 },
    { r: 62.1, a0: 35, a1: 95 }, { r: 94.3, a0: 25, a1: 75 }, { r: 149.5, a0: 18, a1: 52 },
  ],
  jumps: { at: [0.14, 0.38, 0.62, 0.85], len: 150, h: [1.2, 1.5], w: [16, 18] },
  corner: 18, swell: 31, widest: 4, long: 85, over: 0.87,
};
/** Courses laid on a landform of one world's land (StageDef.form), for that world: since 2026-12-18 offered on every
 *  world (choice.ts: `land`), elsewhere among the courses from other worlds. Not in COURSES, whose order the address
 *  numbers.
 *  `crater-rim`: round a crater on the Moon, 2 km across (chosen), on the outer flank of its rim. A fresh simple crater
 *  on the Moon is about 0.2 as deep as it is wide (an abstract of Pike's of 1977, as a search gave it: the apparent depth
 *  over the apparent diameter about 0.2 below 15 km, measured from the land around, not from the rim). Its depth, from the rim's crest to the floor, 0.196 D^1.010 km, and the rim's height,
 *  0.036 D^1.014 km, are Pike's fits, quoted from memory: 394 m and 73 m. The road keeps 0 to 240 m outside the crest
 *  (chosen), so the bowl is beside it, and the wall falls into it at 38° where it meets the rim (steeper than the 30 to
 *  35° that loose ground stands at; the shape is chosen).
 *  `dune-corridor`: along the foot of one of Titan's linear dunes, up its flank and down to the corridor beside it. They are 1 to 2 km wide, hundreds of
 *  kilometres long and about 100 m high (ESA, from Cassini's radar); over 7,000 measurements give a mean width of
 *  1.3 km and a mean spacing of their crests of 2.7 km (Savage et al. 2014, Icarus, from a summary of it): so 100 m,
 *  1.3 km and 2.7 km, and between two dunes 1.4 km of flat sand. The crests wander 150 m to either side (chosen), and
 *  so does the dune's foot, 700 m from the corridor's middle; the road keeps within 300 m of a line 800 m from it
 *  (chosen), so it is now on the flat and now up to 59 m up the dune.
 *  `nanedi-canyon`: along the floor of Nanedi Valles on Mars, a canyon near its equator, about 2.5 km wide where Mars Global
 *  Surveyor took it on 1998-01-08 (JPL's caption of PIA01169), 0.8 to 5 km wide along it and down to about 500 m deep (ESA's
 *  caption of Mars Express's picture, 2006; both as a search gave them, on 2026-12-17): so 2.5 km, and 400 m
 *  (chosen). The floor's width, its winding and the walls' shape are chosen; so is the road's line, 440 m to the right of the middle, within 250 m of it, which
 *  takes it three times up the apron under the wall.
 *  `ice-coast`: round an island of ice on LHS 1140 b, 2.3 km across and 190 m high (all chosen: nothing of that world's
 *  surface is known), from 70 to 430 m from its shore, the sea on the left. */
export const LAND_STAGES: readonly StageDef[] = [
  { id: 'crater-rim', name: 'CRATER RIM', surface: 'gravel', label: 'GRAVEL', km: 5.2, seed: 435, hw: 3.8,
    relief: 6, A1: 6, L1: 900, A2: 1.6, L2: 260, climb: 0,
    sev: [0.1, 0.8, 1.8, 3, 3, 2.2, 1], straight: 120, crests: 0, trees: 0, birch: 0, rocks: 1.4,
    form: { kind: 'crater', diameter: 2000, rim: 73, depth: 394, band: [0, 240] }, world: 'moon', laying: MOON_LAYING,
    splits: 4 },      // some 80 s apart, as NORTH CUT's are on Earth: with two they were 136 s apart
  { id: 'dune-corridor', name: 'DUNE CORRIDOR', surface: 'gravel', label: 'GRAVEL', km: 4.6, seed: 200, hw: 3.7,
    relief: 4, A1: 3, L1: 900, A2: 1.4, L2: 260, climb: 0,
    sev: [0.15, 0.8, 1.8, 3, 3, 2.2, 1], straight: 70, crests: 0, trees: 0, birch: 0, rocks: 0.4,
    form: { kind: 'dunes', height: 100, width: 1300, spacing: 2700, wander: 150, band: 300, mid: 800 }, world: 'titan', laying: TITAN_LAYING,
    splits: 4 },
  { id: 'nanedi-canyon', name: 'NANEDI CANYON', surface: 'gravel', label: 'GRAVEL', km: 5.6, seed: 13, hw: 3.4,
    relief: 5, A1: 4, L1: 700, A2: 1.6, L2: 180, climb: 0,
    sev: [0.3, 1, 2.2, 3, 2.8, 2, 1], straight: 130, crests: 0, trees: 0, birch: 0, rocks: 1.4,
    form: { kind: 'canyon', width: 2500, depth: 400, floor: 700, wander: 350, wave: 3600, band: 250, mid: 440 }, world: 'mars', laying: MARS_LAYING,
    splits: 4 },
  { id: 'ice-coast', name: 'ICE COAST', surface: 'snow', label: 'SNOW', km: 5, seed: 42, hw: 3.3,
    relief: 4, A1: 4, L1: 700, A2: 1.6, L2: 180, climb: 0,
    sev: [0.9, 1.6, 2.6, 3, 2.4, 1.4, 0.6], straight: 110, crests: 0, trees: 0, birch: 0, rocks: 1.4,
    form: { kind: 'island', diameter: 2300, height: 190, deep: 60, band: [720, 1080] }, world: 'lhs1140b', laying: HIGH_LAYING },
];
/** Every course, in the page's order: the open stages, the courses under a dome, the mountain stage, the stages with
 *  more in the road. */
export const COURSES: readonly StageDef[] = [...STAGES, ...DOME_STAGES, ...MOUNTAIN_STAGES, ...ROAD_STAGES];

/** How far the road under a dome keeps from the dome's wall. A car is put back on the road 38 m from it (OFF_ROAD in
 *  race.ts), so it never comes near the wall: a car that hits it endangers everyone inside. */
export const DOME_WALL = 70;
const DOME_APART = 28;     // two parts of the road under a dome keep this far apart where they come back (traceLayout: 25)
const DOME_RUN_OFF = 120;  // road after the finish line: the car brakes by itself for 3 s there

// Corner grades: 0 is a hairpin, then 1 (slowest) to 6 (fastest). Radius in metres, angle range in degrees.
const CORNER: readonly CornerGrade[] = [
  { r: 15.5, a0: 150, a1: 178 }, { r: 20, a0: 75, a1: 118 }, { r: 30, a0: 50, a1: 108 }, { r: 45, a0: 35, a1: 95 },
  { r: 70, a0: 25, a1: 75 }, { r: 110, a0: 18, a1: 55 }, { r: 180, a0: 12, a1: 38 },
];
/** How wide a course's corners are laid against Earth's: the geometric mean over the grades of its table's radius over
 *  CORNER's, 1 for a course laid with Earth's. A figure of the table the road is laid from, not of the road as built,
 *  whose corners are fitted to the land (layoutBand, layoutDome). The menu compares two courses by it. */
export function cornerScale(def: StageDef): number {
  const grades = def.laying?.corners ?? CORNER;
  let sum = 0;
  for (let i = 0; i < CORNER.length; i++) sum += Math.log(grades[i]!.r / CORNER[i]!.r);
  return Math.exp(sum / CORNER.length);
}

/** The road before the start line and after the finish of an open stage, m (layoutStage); under a dome, the road after
 *  the finish is DOME_RUN_OFF. */
const LEAD_IN = 40, RUN_OFF = 170;

/** A test track's layout: one straight, from the lead-in to the end of the run-off; or, with a bend (StageDef.test),
 *  the straight, the bend, and the straight on to the end of the run-off. The bend's severity is the corners' table's
 *  nearest to its radius, for its call. */
function layoutStraight(def: StageDef): Layout {
  const startS = LEAD_IN, finishS = startS + def.km * 1000, total = finishS + RUN_OFF, b = def.test?.bend;
  if (!b) return { segs: [{ type: 's', len: total, s0: 0, s1: total }], total, startS, finishS };
  const s0 = startS + b.at, len = b.ang * DEG * b.rad, s1 = s0 + len;
  const sev = CORNER.reduce((best, c, i) => Math.abs(c.r - b.rad) < Math.abs(CORNER[best]!.r - b.rad) ? i : best, 0);
  return {
    segs: [{ type: 's', len: s0, s0: 0, s1: s0 }, { type: 'c', sev, dir: b.dir, ang: b.ang * DEG, rad: b.rad, k0: 1, k1: 1, shape: '', len, s0, s1 }, { type: 's', len: total - s1, s0: s1, s1: total }],
    total, startS, finishS,
  };
}

function layoutStage(def: StageDef, seed: number): Layout {
  const R = rng(seed), startS = LEAD_IN, finishS = startS + def.km * 1000, total = finishS + RUN_OFF, stack = def.road?.lacets;
  let lacets: ReturnType<typeof layLacets> | null = null;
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
    if (stack && !lacets && len > startS + stack.at * def.km * 1000) { lacets = layLacets(stack, seed, heading, push, () => len); heading = lacets.heading; lastDir = lacets.lastDir; }
  }
  push({ type: 's', len: total - len });
  return { segs, total, startS, finishS, lacets: lacets ?? undefined };
}

/** A stack of hairpins up a slope, laid where the road has come to: a corner that turns it to run across the slope (east
 *  or west, whichever is nearer), then legs joined by hairpins of LACET_R m that turn it back and forth, each turning
 *  through north, so the stack climbs northward as the road does; then a corner back to the north. From a random
 *  stream of its own. */
function layLacets(stack: NonNullable<RoadDef['lacets']>, seed: number, heading: number, push: (u: Unplaced) => Seg, len: () => number):
  { s0: number; s1: number; grade: number; corners: Corner[]; heading: number; lastDir: number } {
  const R = rng(seed * 13 + 89), corners: Corner[] = [], across = heading >= 0 ? 90 * DEG : -90 * DEG;
  let lastDir = 1;
  const turn = (ang: number, rad: number, sev: number): void => {
    if (Math.abs(ang) < 5 * DEG) return;
    const g = push({ type: 'c', sev, dir: Math.sign(ang), ang: Math.abs(ang), rad, k0: 1, k1: 1, shape: '', len: Math.abs(ang) * rad });
    corners.push(g as Corner); heading += ang; lastDir = Math.sign(ang);
  };
  turn(across - heading, 25, 2);
  push({ type: 's', len: 40 });
  const s0 = len();
  let dir = -Math.sign(across);
  for (let k = 0; k < stack.hairpins; k++) {
    if (k > 0) push({ type: 's', len: stack.leg * (0.85 + 0.3 * R()) });
    turn(dir * Math.PI, LACET_R, 0); dir = -dir;
  }
  const s1 = len();
  push({ type: 's', len: 40 });
  turn(-heading, 25, 2);
  push({ type: 's', len: 60 });
  return { s0, s1, grade: stack.grade, corners, heading, lastDir };
}

// The layout of a course under a dome. Corners and straights as in layoutStage, without its rule that the road
// keeps going north: here each piece is walked before it is laid, and it must stay inside the dome and away from the
// road laid before it. Near the wall the road turns toward the middle. Returns null when it runs into a corner of
// its own making, and buildStage tries the next seed.
interface Walk { x: number; z: number; h: number; s: number; pts: number[] }
function layoutDome(def: StageDef, seed: number): Layout | null {
  const R = rng(seed), room = def.dome! - DOME_WALL, startS = LEAD_IN, finishS = startS + def.km * 1000, total = finishS + DOME_RUN_OFF;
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

// The layout of a course on a landform (StageDef.form): corners and straights as in layoutDome, each piece walked
// before it is laid, keeping to a band: round a crater, clockwise with its middle on the right, on the outer flank of
// its rim, or round an island the same way; or along the corridor between two dunes, north; or along a canyon, as it
// winds. Away from the band's middle, or heading too far from along
// it, the road turns back toward the middle; and it keeps BAND_GAP from where it began, so that round a crater the
// road never comes back to its start, and the land beside its two ends is its own. Returns null when it runs into a
// corner of its own making, and buildStage tries the next seed.
const BAND_GAP = 260, BAND_TURN = 100 * DEG;      // chosen
interface Guide { c: [number, number]; half: number; right: (x: number, z: number) => number; along: (x: number, z: number) => number }
function guideOf(form: LandForm): Guide {
  if (form.kind === 'dunes') return { c: [-form.mid, 0], half: form.band, right: x => x, along: () => 0 };
  if (form.kind === 'canyon') return {      // (how far it is to the side of a line that winds: across it, as if it were straight here)
    c: [-form.mid, 0], half: form.band, right: (x, z) => { const [m, k] = canyonMid(form, z); return (x - m) / Math.hypot(1, k); },
    along: (_, z) => Math.atan2(-canyonMid(form, z)[1], 1),
  };
  const mid = (form.kind === 'crater' ? form.diameter / 2 : 0) + (form.band[0] + form.band[1]) / 2, c: [number, number] = [mid, 0];
  return {
    c, half: (form.band[1] - form.band[0]) / 2,
    right: (x, z) => mid - Math.hypot(x - c[0], z - c[1]),                          // toward the middle, on the right
    along: (x, z) => Math.atan2(-(z - c[1]), -(x - c[0])),                          // clockwise: (−(z − cz), x − cx)
  };
}
const turned = (a: number): number => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
function layoutBand(def: StageDef, form: LandForm, seed: number): Layout | null {
  const R = rng(seed), g = guideOf(form), grades = def.laying?.corners ?? CORNER, jumpAt = def.laying?.jumps.at ?? [], startS = LEAD_IN, finishS = startS + def.km * 1000, total = finishS + RUN_OFF;
  const cell = 32, cells = new Map<number, number[]>(), laid: number[] = [];
  const key = (x: number, z: number): number => (Math.floor(x / cell) + 1024) + 2048 * (Math.floor(z / cell) + 1024);
  const ok = (x: number, z: number, h: number, s: number): boolean => Math.abs(g.right(x, z)) <= g.half && Math.abs(turned(h - g.along(x, z))) <= BAND_TURN
    && (s < 3 * BAND_GAP || (Math.hypot(x, z) > BAND_GAP && Math.hypot(x, z - REVERSE_ON.open) > BAND_GAP));
  const walk = (w: Walk, u: Unplaced): Walk | null => {
    const n = Math.max(1, Math.round(u.len)), ds = u.len / n, out: Walk = { x: w.x, z: w.z, h: w.h, s: w.s, pts: [] };
    for (let i = 0; i < n; i++) {
      const k = u.type === 'c' ? u.dir * lerp(u.k0, u.k1, (i + 0.5) / n) / u.rad : 0, m = out.h + k * ds * 0.5;
      out.x += Math.sin(m) * ds; out.z -= Math.cos(m) * ds; out.h += k * ds; out.s += ds;
      if ((i & 3) !== 3) continue;
      if (!ok(out.x, out.z, out.h, out.s)) return null;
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
  const push = (u: Unplaced): void => { const s = u as Seg; s.s0 = len; len += s.len; s.s1 = len; segs.push(s); };
  const first: Unplaced = { type: 's', len: startS + 50 + R() * 40 };
  const start = walk({ x: 0, z: 0, h: 0, s: 0, pts: [] }, first);
  if (!start) return null;
  let at: Walk = keep(start); push(first);
  const wsum = def.sev.reduce((a, b) => a + b, 0);
  let lastDir = R() < 0.5 ? -1 : 1, misses = 0, jumps = 0;
  for (let guard = 0; guard < 1500 && misses < 40; guard++) {
    let x = R() * wsum, sev = 0;
    while (sev < 6 && (x -= def.sev[sev]!) > 0) sev++;
    const c = grades[sev]!, ang = (c.a0 + R() * (c.a1 - c.a0)) * DEG;
    const rad = c.r * (sev === 0 ? 0.96 + R() * 0.12 : 0.9 + R() * 0.22);
    let k0 = 1, k1 = 1, shape: Corner['shape'] = '';
    const q = R();
    if (sev >= 2 && sev <= 5 && q < 0.14) { k0 = 0.6; shape = 't'; } else if (sev >= 2 && sev <= 5 && q < 0.24) { k1 = 0.6; shape = 'o'; }
    const clen = ang * rad / ((k0 + k1) / 2);
    let sl = R() < 0.26 ? 6 : 18 + Math.pow(R(), 1.8) * def.straight;
    // a straight for a jump, where the next one is due: whole, or not at all
    const jump = jumps < jumpAt.length && len + clen > startS + jumpAt[jumps]! * def.km * 1000;
    if (jump) sl = def.laying!.jumps.len;
    if (len + clen + sl > finishS - 60) { if (finishS - 60 - len < 90) break; sl = finishS - 60 - len - clen; if (sl < 6) continue; }
    // off the middle of the band or heading away from along it: back toward the middle; else mostly the other way
    // from the last corner
    const off = g.right(at.x, at.z) / g.half, dev = turned(at.h - g.along(at.x, at.z)), want = -40 * DEG * clamp(off, -1, 1);
    const dir = Math.abs(off) > 0.4 || Math.abs(dev) > 45 * DEG ? (want - dev > 0 ? 1 : -1) : R() < 0.6 ? -lastDir : lastDir;
    let done = false;
    for (const [d, l] of (jump ? [[dir, sl], [-dir, sl]] : [[dir, sl], [dir, 6], [-dir, sl], [-dir, 6]]) as [dir: number, len: number][]) {
      const corner: Unplaced = { type: 'c', sev, dir: d, ang, rad, k0, k1, shape, len: clen }, straight: Unplaced = { type: 's', len: l, ...(jump ? { jump } : {}) };
      const a = walk(at, corner), b: Walk | null = a && walk(a, straight);
      if (!a || !b) continue;
      keep(a); keep(b); push(corner); push(straight); at = b; lastDir = d; done = true; if (jump) jumps++;
      break;
    }
    misses = done ? 0 : misses + 1;
  }
  if (finishS - 60 - len >= 90 || jumps < jumpAt.length) return null;      // it ran into a corner before the stage was long enough, or has no room for its jumps
  const last: Unplaced = { type: 's', len: total - len };
  if (!walk(at, last)) return null;
  push(last);
  return { segs, total, startS, finishS, form: g.c };
}
// The road as traced, if it keeps to its band: traceLayout smooths the corners, and the road moves a little from where
// layoutBand walked it.
function inBand(tr: Trace | null, form: LandForm): Trace | null {
  if (!tr) return null;
  const g = guideOf(form);
  for (let i = 0; i < tr.n; i += 4) if (Math.abs(g.right(tr.x[i]!, tr.z[i]!)) > g.half + 15) return null;
  return tr;
}

/** How high a landform (StageDef.form) stands at (x, z), above the land around it. A crater: a bowl inside its rim,
 *  a paraboloid, as a simple crater nearly is (quoted from memory; chosen as its shape), whose wall stands at
 *  2 depth / radius where it meets the rim; outside it, the rim and its blanket of ejecta falling as the cube of the
 *  distance from the middle (McGetchin et al. 1973, quoted from memory). Dunes: ridges along the corridor, each of the
 *  shape cos² across its foot (chosen: Titan's dunes are seen from orbit, not in profile), its crest wandering and its
 *  height between 0.8 and 1 of `height` along it (chosen). A canyon: a flat floor, at 0; at each side an apron of
 *  what fell from the wall, CANYON_APRON of the depth high, and the wall over it to the rim, where the land goes on
 *  level (the shape chosen). An island: a paraboloid, 0 at its shore, going on down past it (chosen). */
const CANYON_APRON = 0.16;
export function formHeight(st: Road, x: number, z: number): number {
  const f = st.def.form, c = st.form;
  if (!f || !c) return 0;
  if (f.kind === 'crater') {
    const R = f.diameter / 2, r = Math.hypot(x - c.x, z - c.z), u = r / R;
    return r < R ? f.rim - f.depth * (1 - u * u) : f.rim / (u * u * u);
  }
  if (f.kind === 'island') { const u = Math.hypot(x - c.x, z - c.z) / (f.diameter / 2); return Math.max(-f.deep, f.height * (1 - u * u)); }
  if (f.kind === 'canyon') {
    const [m, k] = canyonMid(f, z - c.z), u = (Math.abs(x - c.x - m) / Math.hypot(1, k) - f.floor / 2) / ((f.width - f.floor) / 2);
    return f.depth * (CANYON_APRON * smooth(0, 0.4, u) + (1 - CANYON_APRON) * smooth(0.3, 1, u));
  }
  const a = x - c.x - f.spacing / 2, k = Math.round(a / f.spacing), m = a - k * f.spacing - f.wander * noise1((z - c.z) / 1800, st.seed + 40 + k);
  if (Math.abs(m) >= f.width / 2) return 0;
  const q = Math.cos(Math.PI * m / f.width);
  return f.height * (0.9 + 0.1 * noise1((z - c.z) / 2500, st.seed + 70 + k)) * q * q;
}
/** How much of the far land's hills stand at (x, z) (render/far-land.ts): none in a crater's bowl, and none among dunes,
 *  which are the relief there, nor on an island; over a canyon's rim, and none in it. */
export function formHills(st: Road, x: number, z: number): number {
  const f = st.def.form, c = st.form;
  if (!f || !c) return 1;
  if (f.kind === 'dunes' || f.kind === 'island') return 0;
  if (f.kind === 'canyon') return smooth(0.9, 1, formHeight(st, x, z) / f.depth);
  return smooth(0.9, 1.4, Math.hypot(x - c.x, z - c.z) / (f.diameter / 2));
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

/** How wide a road runs (2026-12-15, as the user asked; until then it was its def.hw all along, but for waves of 0.3 m).
 *  It goes by stretches, each WIDTH_RUN m long, narrow, ordinary or wide, never two of a kind in a row: `WIDTH_KINDS`
 *  has how often each comes and by how much the road's half-width differs there, m, on a road of WIDTH_HW to each side
 *  (a road with another def.hw in proportion); it changes over WIDTH_TAPER m. A road is laid wider in its bends: it
 *  is at least WIDTH_BEND m wider to each side than def.hw there, whatever the stretch (the autopilot ran off bends of
 *  grades 5 and 6 that were as narrow as their stretch, or only as wide as def.hw), and a tight corner is wider by WIDTH_CORNER, by its grade from
 *  the hairpin on, each coming in over the WIDTH_IN m before it and gone as far after. Never beyond WIDTH_ENDS, so a narrow stretch is wider than a narrow place or a bridge, which the co-driver calls (NARROW_HW, BRIDGE_HW), and
 *  the ribbon (RIB) has room for the widest road's verge and ditch to come to the land's height. The
 *  middle of the road stays where it is, and so do the reference speeds, which go by its curves. All chosen: the roads
 *  are from 5.1 to 8 m wide. */
export const WIDTH_ENDS: readonly [least: number, most: number] = [2.55, 4];
const WIDTH_HW = 3.1, WIDTH_RUN = [140, 420] as const, WIDTH_TAPER = 50, WIDTH_BEND = 0.35, WIDTH_IN = 35, WIDTH_CORNER = [0.7, 0.5, 0.3];
const WIDTH_KINDS: readonly { share: number; by: readonly [number, number] }[] = [{ share: 0.35, by: [-0.65, -0.45] }, { share: 0.3, by: [-0.1, 0.1] }, { share: 0.35, by: [0.5, 1] }];
/** The half-width of a road at s, before its waves, from a random stream of its own. */
function widthOf(def: StageDef, lay: Layout, seed: number): (s: number) => number {
  const R = rng(seed * 23 + 71), runs: { s0: number; by: number }[] = [], scale = def.hw / WIDTH_HW;
  for (let s = 0, last = -1; s < lay.total; s += lerp(WIDTH_RUN[0], WIDTH_RUN[1], R())) {
    const open = WIDTH_KINDS.map((k, i) => i === last ? 0 : k.share);
    let r = R() * open.reduce((a, b) => a + b, 0), k = 0;
    while (k < open.length - 1 && r >= open[k]!) r -= open[k++]!;
    if (k === last) k = last === 0 ? 1 : last - 1;      // (the sum's last bit)
    const by = WIDTH_KINDS[k]!.by; last = k;
    runs.push({ s0: s, by: scale * lerp(by[0], by[1], R()) });
  }
  const corners = lay.segs.filter((g): g is Corner => g.type === 'c');
  return s => {
    let w = def.hw + runs[0]!.by, more = 0, bend = 0;
    for (let j = 1; j < runs.length; j++) w += (runs[j]!.by - runs[j - 1]!.by) * smooth(runs[j]!.s0 - WIDTH_TAPER / 2, runs[j]!.s0 + WIDTH_TAPER / 2, s);
    for (const g of corners) {
      const on = smooth(g.s0 - WIDTH_IN, g.s0, s) * (1 - smooth(g.s1, g.s1 + WIDTH_IN, s));
      bend = Math.max(bend, on); more = Math.max(more, (WIDTH_CORNER[g.sev] ?? 0) * on);
    }
    return lerp(w, Math.max(w, def.hw + WIDTH_BEND), bend) + more;
  };
}

export function buildStage(def: StageDef): Road {
  if (def.reverse) return reverseRoad(buildStage(otherWay(def)), def);
  if (def.short) return shortRoad(buildStage(def.short), def);
  // the surface map's ruts and loose stones are the stage's own road's, and a road that changes its surface has none
  if (def.road?.change && def.patches) throw new RangeError(`${def.id}: a road that changes its surface cannot have patches`);
  let lay: Layout | undefined, tr: Trace | null = null, seed = 0;
  for (let attempt = 0; attempt < 500 && !tr; attempt++) {
    seed = def.seed * 1000 + attempt;
    if (def.dome) { lay = layoutDome(def, seed) ?? undefined; tr = lay ? insideDome(traceLayout(lay), lay.dome!, def.dome) : null; }
    else if (def.form) { lay = layoutBand(def, def.form, seed) ?? undefined; tr = lay ? inBand(traceLayout(lay), def.form) : null; }
    else if (def.test) { lay = layoutStraight(def); tr = traceLayout(lay); }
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
  const crests: Crest[] = [], laying = def.laying;
  for (const g of laying ? lay.segs : []) if (g.type === 's' && g.jump) crests.push({ s: (g.s0 + g.s1) / 2, h: lerp(laying!.jumps.h[0], laying!.jumps.h[1], R()), w: lerp(laying!.jumps.w[0], laying!.jumps.w[1], R()) });
  const straights = lay.segs.filter((g, i) => g.type === 's' && g.len >= 120 && i > 0 && i < lay.segs.length - 1);
  for (let i = straights.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)), t = straights[i]!; straights[i] = straights[j]!; straights[j] = t; }
  for (const g of laying ? [] : straights.slice(0, def.crests)) {
    const h = 0.9 + R() * 0.7, w = 17 + R() * 6;
    crests.push({ s: g.s0 + g.len * (0.4 + R() * 0.25), h, w });
  }
  for (const g of lay.segs) if (g.type === 'c' && g.sev >= 4 && R() < 0.16) { crests.push({ s: (g.s0 + g.s1) / 2, h: 0.55 + R() * 0.35, w: laying?.corner ?? 18, corner: g }); g.crest = true; }
  for (const c of def.test?.crests ?? []) crests.push({ s: lay.startS + c.at, h: c.h, w: c.w });
  crests.sort((a, b) => a.s - b.s);
  st.crests = crests;

  const parts = def.road ? buildParts(def.road, lay, crests, seed) : undefined;
  const elev = (s: number): number => {
    // (a test track is level but for its jumps)
    let y = def.test ? 0 : def.A1 * noise1(s / def.L1, seed + 11) + def.A2 * noise1(s / def.L2, seed + 12) + 0.45 * noise1(s / (laying?.swell ?? 31), seed + 13) + def.climb * s;
    for (const c of crests) { const u = (s - c.s) / c.w; if (u > -1 && u < 1) { const q = Math.cos(u * Math.PI / 2); y += c.h * q * q; } }
    if (parts) y += partsHeight(parts, s);
    return y;
  };
  const y0 = elev(0), snow = def.surface === 'snow';
  const wide = def.test ? null : widthOf(def, lay, seed);
  for (let i = 0; i < n; i++) {
    const j = Math.min(i * DS, tr.n - 1), s = i * DS;
    st.px[i] = tr.x[j]! - minX + margin; st.pz[i] = tr.z[j]! - minZ + margin; st.py[i] = 60 + elev(s) - y0;
    st.tx[i] = Math.sin(tr.phi[j]!); st.tz[i] = -Math.cos(tr.phi[j]!);
    st.kap[i] = tr.k[j]!;
    st.bank[i] = clamp(tr.k[j]! * 1.8, -0.07, 0.07) + 0.012 * noise1(s / 40, seed + 14);
    st.hw[i] = wide ? clamp(wide(s) + 0.3 * noise1(s / 70, seed + 15), WIDTH_ENDS[0], laying?.widest ?? WIDTH_ENDS[1]) : def.hw;
    const a = clamp(0.5 + 0.9 * noise1(s / 55, seed + 16), 0, 1), b = clamp(0.5 + 0.9 * noise1(s / 55, seed + 17), 0, 1);
    if (snow) { st.dl[i] = -(0.3 + 0.4 * a); st.dr[i] = -(0.3 + 0.4 * b); }
    else { const k = def.surface === 'tarmac' ? 0.36 : 0.5; st.dl[i] = k * a; st.dr[i] = k * b; }
  }
  if (def.test) { st.dl.fill(0); st.dr.fill(0); st.bank.fill(0); if (def.test.open) st.open = def.test.open; }
  if (parts) partsRoad(st, parts, lay.segs);
  st.heading0 = tr.phi[Math.round(st.startS)]!;
  if (lay.dome && def.dome) st.dome = { x: lay.dome[0] - minX + margin, z: lay.dome[1] - minZ + margin, r: def.dome };
  if (lay.form) st.form = { x: lay.form[0] - minX + margin, z: lay.form[1] - minZ + margin };
  // the road rides over the landform, but round a crater, whose flank it was levelled on: the landform's height where the
  // road is, from where it begins, is added to its own
  if (def.form && def.form.kind !== 'crater') { const from = formHeight(st, st.px[0]!, st.pz[0]!); for (let i = 0; i < n; i++) st.py[i] = st.py[i]! + formHeight(st, st.px[i]!, st.pz[i]!) - from; }

  hashRoad(st);
  if (def.patches) st.patch = buildPatches(st, def.patches);
  if (parts) { partsPlaced(st, parts, lay.segs); st.parts = parts; }
  // the zones, by the share of the stage's nominal length from its start (so a sprint, which is this road, has them
  // where its stage has)
  const zones = zonesOf(def);
  if (zones.some(z => z.kind !== 'forest')) {
    st.zone = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const share = (i * DS - st.startS) / (def.km * 1000);
      let k = 0; for (let j = 0; j < zones.length; j++) if (zones[j]!.at <= share) k = j;
      st.zone[i] = ZONE_KINDS.indexOf(zones[k]!.kind);
    }
  }
  // and the land's, the same way
  const lands = landZonesOf(def);
  if (lands.some(z => z.kind !== 'plain')) {
    st.landZone = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const share = (i * DS - st.startS) / (def.km * 1000);
      let k = 0; for (let j = 0; j < lands.length; j++) if (lands[j]!.at <= share) k = j;
      st.landZone[i] = LAND_ZONE_KINDS.indexOf(lands[k]!.kind);
    }
  }
  buildNotes(st);
  return st;
}

/** The lookup grid for "which road sample is near this point". */
function hashRoad(st: Road): void {
  st.hcell = 20; st.hw_ = Math.ceil(st.sizeX / st.hcell) + 1; st.hash = new Map();
  for (let i = 0; i < st.n; i++) {
    const key = Math.floor(st.px[i]! / st.hcell) + Math.floor(st.pz[i]! / st.hcell) * st.hw_;
    let l = st.hash.get(key); if (!l) st.hash.set(key, l = []); l.push(i);
  }
}

/** Where a stage's splits are, as shares of the way from its start line to its finish: at even parts of it. */
export const splitShares = (def: StageDef): number[] => { const n = def.splits ?? 2; return Array.from({ length: n }, (_, k) => (k + 1) / (n + 1)); };

/** A sprint is this share of its stage's length, to a tenth of a km, and is offered for a stage of at least `least` km
 *  that is not under a dome (those are short as they are). Chosen: a stage of three to five minutes becomes one of
 *  about one to two. */
export const SPRINT = { share: 0.35, least: 4 } as const;
/** How far the sprint's finish may move from its nominal length to stand on a straight, m (shortRoad). */
const SPRINT_SNAP = 250;
/** Whether a stage has a sprint: a stage driven the other way has one if the stage it reverses has. */
export const sprintable = (def: StageDef): boolean => !def.short && !def.dome && def.km >= SPRINT.least;
/** The sprint of a stage (not one driven the other way: otherWay turns a sprint): the same road from the same start,
 *  with the finish after SPRINT.share of its length. A road that changes its surface changes where it did, if that is
 *  before the sprint's finish; else the sprint is on the first surface only, and says so. */
export function sprintOf(def: StageDef): StageDef {
  if (def.reverse || !sprintable(def)) throw new RangeError(`${def.id} has no sprint`);
  const km = Math.round(def.km * (def.sprint ?? SPRINT.share) * 10) / 10, change = def.road?.change, at = change ? change.at * def.km / km : 0;
  const { change: _, ...road } = def.road ?? {};
  const { splits: _s, ...one } = def;      // a third of the stage has two splits, as any other sprint
  return {
    ...one, id: def.id + '-sprint', name: def.name + ' SPRINT', km, short: def,
    ...(change ? at < 1 ? { road: { ...road, change: { ...change, at } } } : { road, label: def.label.split(' AND ')[0]! } : {}),
  };
}
/** The road `f` of the stage that the sprint `def` shortens, with the finish where the sprint ends: the road goes on
 *  past it as it did, the run-off after the finish. The notes are made again, to the finish. */
function shortRoad(f: Road, def: StageDef): Road {
  // the finish goes to the middle of the straight nearest to where the sprint's length ends, if one of 25 m or more is
  // within SPRINT_SNAP m of it (not one laid for a jump, whose middle is the jump's top): so that the line is not in a
  // corner, nor the start of the sprint driven the other way
  const nominal = f.startS + def.km * 1000, mid = (g: Seg): number => (g.s0 + g.s1) / 2;
  const near = f.segs.filter(g => g.type === 's' && !g.jump && g.len >= 25 && Math.abs(mid(g) - nominal) <= SPRINT_SNAP).sort((x, y) => Math.abs(mid(x) - nominal) - Math.abs(mid(y) - nominal))[0];
  const finishS = near ? Math.round(mid(near)) : nominal, p = f.parts;
  const st: Road = { ...f, def, finishS };
  // a change of surface past the finish is not this stage's: the road stays as it began
  if (p?.change && p.change.s >= finishS) { const { change: _, ...rest } = p; st.parts = rest; }
  buildNotes(st);
  st.notes = st.notes.filter(n => n.s < finishS);
  return st;
}

/** A stage driven the other way, and back: the same road, its start where the finish was and its finish where the
 *  start was, as long as the stage it reverses. A road that changes its surface begins on the other surface and changes
 *  back where it changed; its label's two surfaces trade places. It climbs where it fell. */
export function otherWay(def: StageDef): StageDef {
  const change = def.road?.change, swap = (label: string): string => label.split(' AND ').reverse().join(' AND ');
  const turned: StageDef = {
    ...def, climb: -def.climb,
    ...(change ? { surface: change.surface, label: swap(def.label), road: { ...def.road, change: { at: 1 - change.at, surface: def.surface } } } : {}),
  };
  if (def.reverse) { const { reverse: _, ...rest } = turned; return { ...rest, id: def.id.replace(/-reverse$/, ''), name: def.name.replace(/ REVERSE$/, '') }; }
  return { ...turned, id: def.id + '-reverse', name: def.name + ' REVERSE', reverse: true };
}

/** How far the road goes on straight past where the stage it reverses began, m: so that the run-off after its finish
 *  is as long as in the open (RUN_OFF), and under a dome 90 m, ending 20 m inside the dome's wall (the road began
 *  DOME_WALL inside it, heading away from it). Chosen. */
export const REVERSE_ON = { open: RUN_OFF - LEAD_IN, dome: 50 };

/** The road `f`, built for the stage that `def` reverses, turned to run the other way: every sample in the other
 *  order, its direction, its curvature, its bank and its sides turned; each corner turning the other hand, tightening
 *  where it opened; the crests, the parts and the surface map where they were; and past where `f` began, the road
 *  going on straight (REVERSE_ON) at the grade it had there. The notes are made again. */
export function reverseRoad(f: Road, def: StageDef): Road {
  const n = f.n, more = Math.round((f.dome ? REVERSE_ON.dome : REVERSE_ON.open) / DS), N = n + more, L = f.length, at = (s: number): number => L - s;
  // the samples the other way, and then `more` going on: straight on, by `step`, or as the last
  const back = (a: Float32Array, sign = 1, step = 0): Float32Array => {
    const b = new Float32Array(N);
    for (let i = 0; i < n; i++) b[i] = sign * a[n - 1 - i]!;
    for (let k = 1; k <= more; k++) b[n - 1 + k] = b[n - 1]! + step * k;
    return b;
  };
  const tx = back(f.tx, -1), tz = back(f.tz, -1), grade = f.py[0]! - f.py[1]!;
  for (const g of f.segs) {
    [g.s0, g.s1] = [at(g.s1), at(g.s0)];
    if (g.type === 'c') { g.dir = -g.dir; [g.k0, g.k1] = [g.k1, g.k0]; g.shape = g.shape === 't' ? 'o' : g.shape === 'o' ? 't' : ''; }
  }
  const segs = f.segs.reverse();
  segs[segs.length - 1]!.s1 = (N - 1) * DS; segs[segs.length - 1]!.len = segs[segs.length - 1]!.s1 - segs[segs.length - 1]!.s0;
  for (const c of f.crests) c.s = at(c.s);
  const st: Road = {
    ...f, def, n: N, length: (N - 1) * DS, startS: L - f.finishS, finishS: L - f.startS, segs, crests: f.crests.sort((a, b) => a.s - b.s),
    px: back(f.px, 1, tx[n - 1]! * DS), py: back(f.py, 1, grade), pz: back(f.pz, 1, tz[n - 1]! * DS), tx, tz,
    kap: back(f.kap, -1), bank: back(f.bank, -1), hw: back(f.hw), dl: back(f.dr), dr: back(f.dl),
  };
  for (let k = 1; k <= more; k++) st.kap[n - 1 + k] = 0;
  const i0 = Math.round(st.startS / DS);
  st.heading0 = Math.atan2(st.tx[i0]!, -st.tz[i0]!);
  // the surface map where it was; on the road that goes on, none
  const map = (a: Float32Array, sign = 1): Float32Array => back(a, sign).fill(0, n);
  if (f.patch) st.patch = { ...f.patch, line: map(f.patch.line, -1), ice: map(f.patch.ice), mud: map(f.patch.mud), shade: map(f.patch.shade) };
  // the zones where they were; on the road that goes on, the last
  if (f.zone) st.zone = back(f.zone);
  if (f.landZone) st.landZone = back(f.landZone);
  const p = f.parts;
  if (p) {
    const span = <T extends { s0: number; s1: number }>(x: T): T => ({ ...x, s0: at(x.s1), s1: at(x.s0) });
    const byS = (a: { s0: number }, b: { s0: number }): number => a.s0 - b.s0;
    st.parts = {
      ...p, dips: p.dips.map(d => ({ ...d, s: at(d.s) })).sort((a, b) => a.s - b.s), bumps: p.bumps.map(span).sort(byS), narrows: p.narrows.map(span).sort(byS),
      bridges: p.bridges.map(span).sort(byS), drops: p.drops.map(d => ({ ...span(d), side: -d.side })).sort(byS), climbs: p.climbs.map(c => ({ ...span(c), grade: -c.grade })).sort(byS),
      // past the change, the road that the stage it reverses began on
      ...(p.change ? { change: { s: at(p.change.s), surface: f.def.surface } } : {}),
    };
  }
  hashRoad(st);
  buildNotes(st);
  // a sprint the other way begins where the sprint ended: what the road has before that is not called
  if (def.short) st.notes = st.notes.filter(n => n.s1 > st.startS);
  return st;
}

/** Where the parts of a road go, from a random stream of their own: dips, bumps, narrow places and bridges each on a
 *  straight of its own (one with no crest, and none in the stack of hairpins); junctions at corners of grades 1 to 3
 *  after a straight of 40 m or more, drops at corners of grades 2 to 4, and the corners to cut and not to. */
function buildParts(def: RoadDef, lay: Layout, crests: Crest[], seed: number): RoadParts {
  const R = rng(seed * 17 + 97), p: RoadParts = { dips: [], bumps: [], narrows: [], bridges: [], drops: [], side: [], apex: [], climbs: [] };
  const stack = lay.lacets, inStack = (g: Seg): boolean => !!stack && g.s1 > stack.s0 - 80 && g.s0 < stack.s1 + 80;
  if (stack) p.climbs.push({ s0: stack.s0, s1: stack.s1, grade: stack.grade });
  const shuffle = <T>(a: T[]): T[] => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)), t = a[i]!; a[i] = a[j]!; a[j] = t; } return a; };
  const straights = shuffle(lay.segs.filter((g, i) => g.type === 's' && g.len >= 80 && i > 1 && i < lay.segs.length - 1 && g.s0 > lay.startS + 60
    && g.s1 < lay.finishS - 40 && !inStack(g) && !crests.some(c => c.s > g.s0 - 30 && c.s < g.s1 + 30)));
  const take = (n = 0): Seg[] => straights.splice(0, n);
  for (const g of take(def.dips)) { const w = 16 + 6 * R(); p.dips.push({ s: g.s0 + g.len * (0.35 + 0.3 * R()), h: 0.5 + 0.4 * R(), w }); }
  for (const g of take(def.bumps)) { const l = Math.min(g.len - 30, 40 + 30 * R()), s0 = g.s0 + 15 + (g.len - 30 - l) * R(); p.bumps.push({ s0, s1: s0 + l, h: 0.08 + 0.06 * R(), w: 3, every: 10 + 3 * R() }); }
  for (const g of take(def.narrows)) { const l = Math.min(g.len - 40, 30 + 40 * R()), s0 = g.s0 + 20 + (g.len - 40 - l) * R(); p.narrows.push({ s0, s1: s0 + l, hw: NARROW_HW }); }
  for (const g of take(def.bridges)) {
    const l = Math.min(g.len - 40, 16 + 10 * R()), s0 = g.s0 + 20 + (g.len - 40 - l) * R();
    p.bridges.push({ s0, s1: s0 + l, hw: BRIDGE_HW, depth: 4 + 3 * R() }); p.narrows.push({ s0: s0 - 4, s1: s0 + l + 4, hw: BRIDGE_HW, bridge: true });
  }
  const corners = lay.segs.map((g, i) => [g, lay.segs[i - 1]] as const).filter((x): x is readonly [Corner, Seg] =>
    x[0].type === 'c' && !inStack(x[0]) && !x[0].crest && x[0].s0 > lay.startS + 60 && x[0].s1 < lay.finishS - 40 && !!x[1]);
  for (const [c] of shuffle(corners.filter(([c, before]) => c.sev >= 1 && c.sev <= 3 && before.type === 's' && before.len >= 40)).slice(0, def.junctions ?? 0)) c.junction = true;
  for (const [c] of shuffle(corners.filter(([c]) => c.sev >= 2 && c.sev <= 4 && !c.junction)).slice(0, def.drops ?? 0)) c.drop = true;
  if (def.cuts) for (const [c] of corners) if (c.sev >= 2 && c.sev <= 5 && !c.junction && R() < def.cuts) c.cut = R() < 0.5 ? 'cut' : 'dont';
  if (def.change) p.change = { s: lay.startS + def.change.at * (lay.finishS - lay.startS), surface: def.change.surface };
  return p;
}
/** What the parts add to the road's height at s: dips, bumps, and the climb of a stack of hairpins. */
function partsHeight(p: RoadParts, s: number): number {
  let y = 0;
  for (const d of p.dips) { const u = (s - d.s) / d.w; if (u > -1 && u < 1) { const q = Math.cos(u * Math.PI / 2); y -= d.h * q * q; } }
  for (const b of p.bumps) if (s > b.s0 - b.w && s < b.s1 + b.w) {
    const k = Math.round((s - b.s0) / b.every), at = b.s0 + k * b.every, u = (s - at) / b.w;
    if (at <= b.s1 && u > -1 && u < 1) { const q = Math.cos(u * Math.PI / 2); y += b.h * q * q; }
  }
  for (const c of p.climbs) y += c.grade * (clamp(s, c.s0, c.s1) - c.s0);
  return y;
}
/** What the parts make of the road's width and its ditches: narrow at a narrow place and a bridge; no ditch on a
 *  bridge, on the outside where a drop is or a side road leaves, or on the inside of a corner called "cut". */
function partsRoad(st: Road, p: RoadParts, segs: Seg[]): void {
  const ditch = (s0: number, s1: number, side: number): void => {
    for (let i = Math.max(0, Math.floor(s0 / DS)); i <= Math.min(st.n - 1, Math.ceil(s1 / DS)); i++) {
      const f = 1 - smooth(s0, s0 + 4, i * DS) * (1 - smooth(s1 - 4, s1, i * DS));
      if (side <= 0) st.dl[i] = st.dl[i]! * f;
      if (side >= 0) st.dr[i] = st.dr[i]! * f;
    }
  };
  for (const w of p.narrows) {
    const taper = w.bridge ? 8 : 12;
    for (let i = Math.max(0, Math.floor((w.s0 - taper) / DS)); i <= Math.min(st.n - 1, Math.ceil((w.s1 + taper) / DS)); i++) {
      const s = i * DS; st.hw[i] = lerp(st.hw[i]!, Math.min(st.hw[i]!, w.hw), smooth(w.s0 - taper, w.s0, s) * (1 - smooth(w.s1, w.s1 + taper, s)));
    }
  }
  for (const b of p.bridges) ditch(b.s0 - 8, b.s1 + 8, 0);
  for (const g of segs) if (g.type === 'c') {
    if (g.drop) { p.drops.push({ s0: g.s0 - 10, s1: g.s1 + 10, side: -g.dir, depth: 0 }); ditch(g.s0 - 14, g.s1 + 14, -g.dir); }
    if (g.junction) ditch(g.s0 - 6, g.s0 + 30, -g.dir);
    if (g.cut === 'cut') ditch(g.s0 - 4, g.s1 + 4, g.dir);
  }
}
/** The parts that need the road laid: a drop's depth, a side road's line, a rock at an apex (from a random stream of
 *  their own). */
function partsPlaced(st: Road, p: RoadParts, segs: Seg[]): void {
  const R = rng(st.seed * 19 + 101);
  for (const d of p.drops) d.depth = 10 + 6 * R();
  for (const g of segs) if (g.type === 'c') {
    if (g.junction) { const q = roadAt(st, g.s0); p.side.push({ x: q.x, z: q.z, tx: q.tx, tz: q.tz, len: 70, hw: SIDE_HW, y: q.y }); }
    if (g.cut === 'dont') {
      const q = roadAt(st, (g.s0 + g.s1) / 2), r = 0.35 + 0.15 * R(), d = g.dir * (q.hw + APEX_GAP + r);
      p.apex.push(q.x - q.tz * d, q.z + q.tx * d, r);
    }
  }
}
/** Where a point is on a side road: how far along it, m, or −1 where it is not on one (within its half-width, and
 *  `edge` m more). */
export function onSideRoad(p: RoadParts, x: number, z: number, edge = 0): number {
  for (const r of p.side) {
    const dx = x - r.x, dz = z - r.z, a = dx * r.tx + dz * r.tz;
    if (a < 0 || a > r.len) continue;
    if (Math.abs(dx * r.tz - dz * r.tx) < r.hw + edge) return a;
  }
  return -1;
}
/** How far a point is from the edge of the nearest side road beside it, m (below 0: on it); Infinity where it is beside
 *  none. */
export function sideRoadEdge(p: RoadParts, x: number, z: number): number {
  let best = Infinity;
  for (const r of p.side) {
    const dx = x - r.x, dz = z - r.z, a = dx * r.tx + dz * r.tz;
    if (a >= 0 && a <= r.len) best = Math.min(best, Math.abs(dx * r.tz - dz * r.tx) - r.hw);
  }
  return best;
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
    if (g.len > (st.def.laying?.long ?? 85) && g.sev >= 2) sub.push('LONG');
    const crest = g.crest ? st.crests.findIndex(c => c.corner === g) : -1;
    if (g.crest) sub.push('OVER CREST');
    if (g.cut) sub.push(g.cut === 'cut' ? 'CUT' : 'DON\'T CUT');
    if (g.junction) sub.push('AT JUNCTION');
    if (g.drop) sub.push('CARE DROP');
    const prev = corners[i - 1], next = corners[i + 1];
    const link = !!prev && g.s0 - prev.s1 < 22;
    const gap = (next ? next.s0 : st.finishS) - g.s1;
    const dist = gap > 70 ? clamp(Math.round(gap / 50) * 50, 50, 400) : 0;
    if (sub.length) spoken += ' ' + sub.join(' ').toLowerCase();
    if (dist) spoken += ', ' + dist;
    notes.push({ s: g.s0, s1: g.s1, kind: 'turn', dir: g.dir, sev: g.sev, text, sub: sub.join(' · '), dist, link, icon, spoken: (link ? 'into ' : '') + spoken, ...(crest >= 0 ? { crest } : {}) });
  });
  st.crests.forEach((c, crest) => { if (!c.corner) notes.push({ s: c.s - c.w * 0.9, s1: c.s + c.w * 0.5, kind: 'crest', dir: 0, text: 'CREST', sub: '', dist: 0, icon: 'crest', spoken: 'crest', crest }); });
  const p = st.parts;
  if (p) {
    const part = (s: number, s1: number, kind: Note['kind'], text: string, spoken: string): void => { notes.push({ s, s1, kind, dir: 0, text, sub: '', dist: 0, icon: kind, spoken }); };
    for (const d of p.dips) part(d.s - d.w * 1.2, d.s + d.w * 0.5, 'dip', 'DIP', 'dip');
    for (const b of p.bumps) part(b.s0 - 5, b.s1, 'bumps', 'BUMPS', 'bumps');
    for (const w of p.narrows) if (!w.bridge) part(w.s0 - 12, w.s1, 'narrow', 'NARROWS', 'narrows');
    for (const b of p.bridges) part(b.s0 - 12, b.s1, 'bridge', 'OVER BRIDGE', 'over bridge');
    if (p.change) part(p.change.s - 20, p.change.s + 10, 'surface', 'ONTO ' + SURFACE_NAMES[p.change.surface], 'onto ' + SURFACE_NAMES[p.change.surface].toLowerCase());
  }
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
  if (out.i < 0 || ad >= RIB) {
    out.h = gridH(st, x, z); out.zone = (st.parts?.side.length && onSideRoad(st.parts, x, z) >= 0) || (st.open !== undefined && (out.i < 0 || ad < st.open)) ? ZONE_ROAD : ZONE_OFF;      // (too far from an open ground's road to find it: the car is put back before its edge)
    if (out.zone === ZONE_OFF && out.i >= 0 && st.zone && softZones(st)) out.zone = softZone(st.zone[out.i]!, ad - st.hw[out.i]!);
    return out;
  }
  const i = out.i, t = out.t;
  const hw = st.hw[i]! + (st.hw[i + 1]! - st.hw[i]!) * t, yc = st.py[i]! + (st.py[i + 1]! - st.py[i]!) * t;
  const bank = st.bank[i]! + (st.bank[i + 1]! - st.bank[i]!) * t;
  const dl = st.dl[i]! + (st.dl[i + 1]! - st.dl[i]!) * t, dr = st.dr[i]! + (st.dr[i + 1]! - st.dr[i]!) * t;
  let h = ribbonProfile(out.d, hw, yc, bank, dl, dr);
  const e = ad - hw;
  if (e > 2.6) { const g = gridH(st, x, z); if (g === g) h = lerp(h, g, smooth(2.6, RIB - hw, e)); }
  out.h = h;
  out.zone = e < -0.05 ? ZONE_ROAD : e < ((out.d < 0 ? dl : dr) < 0 ? 0.15 : 0.7) ? ZONE_VERGE : ZONE_OFF;
  if (out.zone !== ZONE_ROAD && (st.open !== undefined || (st.parts?.side.length && onSideRoad(st.parts, x, z) >= 0))) out.zone = ZONE_ROAD;
  else if (out.zone === ZONE_ROAD && st.parts?.change && out.s >= st.parts.change.s) out.zone = ZONE_OTHER;
  else if (out.zone === ZONE_OFF && st.zone && softZones(st)) out.zone = softZone(st.zone[i]!, e);
  return out;
}
/** Off the road, in the stage's zone `kind` (its number in ZONE_KINDS), `e` m beyond the road's edge. */
const softZone = (kind: number, e: number): number => kind === MOOR ? ZONE_MOOR : kind === FARMLAND && e >= FIELD_EDGE ? ZONE_FIELD : ZONE_OFF;

// Position and direction of the road at station s (for cameras, resets, signs).
export function roadAt(st: Road, s: number): RoadPoint {
  const f = clamp(s / DS, 0, st.n - 1.001), i = Math.floor(f), t = f - i;
  const tx = lerp(st.tx[i]!, st.tx[i + 1]!, t), tz = lerp(st.tz[i]!, st.tz[i + 1]!, t), l = Math.hypot(tx, tz) || 1;
  return { x: lerp(st.px[i]!, st.px[i + 1]!, t), y: lerp(st.py[i]!, st.py[i + 1]!, t), z: lerp(st.pz[i]!, st.pz[i + 1]!, t), tx: tx / l, tz: tz / l, hw: lerp(st.hw[i]!, st.hw[i + 1]!, t), i };
}
