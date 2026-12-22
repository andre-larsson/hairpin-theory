// The test tracks: places to find out what a car does, in place of a stage. Each is one straight road on level ground
// with nothing to hit, on the surface that the driver chooses.
//
//   strip   a straight of 1.2 km: from rest to a speed, and from a speed to rest (measure.ts says the figures)
//   jumps   a straight of 1.5 km with six jumps, each higher than the one before
//   open    level ground of the road's own surface, 80 m to each side of a road of 0.8 km, to drive as one likes:
//           no clock to beat, no finish, no wrong way
//
// A track is a StageDef of its own for each surface, with an id of its own, so that the strip and the jumps keep a
// best time. The lengths, the widths and the jumps are chosen. Nothing here needs a browser.

import { COURSES, SURFACE_NAMES, sprintOf, type StageDef, type Surface } from '../sim/stage.ts';

export type TestKind = 'strip' | 'jumps' | 'open';
export const TEST_KINDS: readonly TestKind[] = ['strip', 'jumps', 'open'];
export const TEST_NAMES: Record<TestKind, string> = { strip: 'STRAIGHT', jumps: 'JUMPS', open: 'OPEN GROUND' };
export const TEST_NOTES: Record<TestKind, string> = {
  strip: 'A level straight of 1.2 km. The readout says the time from rest to 100 km/h, and the distance to stop from it.',
  jumps: 'A level straight with six jumps, each higher than the last: the first throws a car at 85 km/h, the last at 40. The readout says how far it flew.',
  open: 'Level ground, 160 m wide and a kilometre long, to drive as you like: no clock to beat, no finish and nothing to hit.',
};
/** The surfaces a test track is offered on, in the order the menu steps through. */
export const TEST_GROUNDS: readonly Surface[] = ['tarmac', 'gravel', 'snow'];

/** The jumps: m past the start line, the height and the half-length of each, m. A car leaves the ground over one at
 *  w / π · √(2 g / h) (stage.ts: liftSpeed): on Earth 24, 19, 16, 14, 13 and 11 m/s. */
export const JUMPS: readonly { at: number; h: number; w: number }[] = [
  { at: 260, h: 0.5, w: 12 }, { at: 470, h: 0.8, w: 12 }, { at: 680, h: 1.1, w: 12 }, { at: 890, h: 1.4, w: 12 }, { at: 1100, h: 1.8, w: 12 }, { at: 1310, h: 2.2, w: 12 },
];
/** The open ground reaches this far to each side of its road, m. */
export const OPEN_HALF = 80;

const KM: Record<TestKind, number> = { strip: 1.2, jumps: 1.5, open: 0.8 };

/** The test track of a kind on a surface. */
export function testStage(kind: TestKind, surface: Surface): StageDef {
  return {
    id: `test-${kind}-${surface}`, name: TEST_NAMES[kind], surface, label: SURFACE_NAMES[surface], km: KM[kind], seed: 2_000_000 + TEST_KINDS.indexOf(kind), hw: 5,
    // the land beyond the track rolls a little; the road itself is level (stage.ts: StageDef.test)
    relief: 3, A1: 0, L1: 500, A2: 0, L2: 100, climb: 0, sev: [1, 1, 1, 1, 1, 1, 1], straight: 100, crests: 0, trees: 0, birch: 0, rocks: 0,
    test: kind === 'jumps' ? { crests: JUMPS.map(j => ({ ...j })) } : kind === 'open' ? { open: OPEN_HALF } : {},
  };
}

// The driving school's own tracks (school.ts), shorter than the test tracks and the stages they are cut from, as the
// user asked on 2026-12-14 (AQ of docs/PLAN.md: "make track shorter (maybe total time 15s max)"). They are not in
// COURSES and not offered among the stages: a lesson names them by id (rally.ts: courseById), and each has an id of its
// own, so that nothing kept for a stage or a test track is taken for them.

/** The school's straight: the test strip's, 0.30 km long, for the box (school.ts: BOX). Chosen. */
export const SCHOOL_STRIP_KM = 0.3;
/** The school's jumps: three, 0.8, 1.4 and 2.2 m high and 180 m apart, the test track's second, fourth and sixth, on
 *  0.7 km. Chosen; a car leaves the ground over each at w / π · √(2 g / h): on Earth 19, 14 and 15 m/s. The third is
 *  16 m to each side since 2026-12-21, where it was 12, as the user asked it "a bit more lenient": its slope 12° at
 *  its steepest, where it was 16°, so it throws the car less high; the four-wheel-drive car as built passes it held to
 *  110 km/h where 90, and flat out it still breaks (docs/notes/game.md: The jumps made more lenient). */
export const SCHOOL_JUMPS: readonly { at: number; h: number; w: number }[] = [{ at: 180, h: 0.8, w: 12 }, { at: 360, h: 1.4, w: 12 }, { at: 540, h: 2.2, w: 16 }];
const SCHOOL_JUMPS_KM = 0.7;
/** The school's bend (step 4 of AR: a track that turns): straight for `at` m from the start line, then one bend to the
 *  left of 180° at a radius of `rad` m, and the finish `after` m past its end. Chosen: a radius that the electric car on
 *  Titan takes at about 40 km/h with no aero kit, under its top speed there with the kit (school.ts: THE WING). */
export const SCHOOL_BEND = { at: 80, rad: 100, ang: 180, dir: -1, after: 30 } as const;
const BEND_KM = (SCHOOL_BEND.at + SCHOOL_BEND.ang * Math.PI / 180 * SCHOOL_BEND.rad + SCHOOL_BEND.after) / 1000;

/** The first part of a stage, as its sprint is with another share (stage.ts: sprintOf), under an id and a name of its
 *  own: `km` is its nominal length, and its finish moves to the nearest straight as a sprint's does. */
function firstPart(id: string, course: string, km: number): StageDef {
  const def = COURSES.find(c => c.id === course)!;
  return { ...sprintOf({ ...def, sprint: km / def.km }), id, name: def.name };
}
/** The hairpins' course: SWITCHBACKS' numbers on 1.0 km of tarmac, with a stack of four hairpins up a slope a fifth of
 *  the way along (SWITCHBACKS' stack of eight begins 1.6 km in, so its first kilometre has none). */
function hairpins(): StageDef {
  const def = COURSES.find(c => c.id === 'switchbacks')!, { change: _, ...road } = def.road ?? {}, { sprint: _s, ...rest } = def;
  return { ...rest, id: 'school-hairpins', name: 'HAIRPINS', label: SURFACE_NAMES.tarmac, km: 1, road: { ...road, lacets: { at: 0.2, hairpins: 4, leg: 55, grade: 0.09 } } };
}

export const SCHOOL_TRACKS: readonly StageDef[] = ([
  ...(['tarmac', 'gravel'] as const).map(s => ({ ...testStage('strip', s), id: `school-strip-${s}`, km: SCHOOL_STRIP_KM })),
  { ...testStage('jumps', 'gravel'), id: 'school-jumps-gravel', km: SCHOOL_JUMPS_KM, test: { crests: SCHOOL_JUMPS.map(j => ({ ...j })) } },
  { ...testStage('strip', 'gravel'), id: 'school-bend-gravel', name: 'BEND', km: BEND_KM, test: { bend: { at: SCHOOL_BEND.at, rad: SCHOOL_BEND.rad, ang: SCHOOL_BEND.ang, dir: SCHOOL_BEND.dir } } },
  // NORTH CUT's first 0.96 km and FROST LINE's first 0.75 km, as their finishes stand on a straight
  firstPart('school-corners', 'north-cut', 1), hairpins(), firstPart('school-snow', 'frost-line', 0.8),
] as StageDef[]).map(d => ({ ...d, calm: true }));
