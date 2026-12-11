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

import { SURFACE_NAMES, type StageDef, type Surface } from '../sim/stage.ts';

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
