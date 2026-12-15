// The chart of where the worlds are: the Sun and its planets, Titan by Saturn, and past a break the red dwarf LHS 1140
// and its planet b; and off the chart, a world of the driver's own. What is on it, where each body is drawn and where
// its name goes, where the keys go, and what a world's card says of it. Numbers only; src/ui/atlas.ts draws it.
//
// The chart is not to scale. A body's distance from its star is drawn on a log scale (each tenfold step in distance
// is the same width, DECADE), and the bodies are drawn far larger than they are. Every distance and radius here was
// looked up on 2026-12-08, and each says where it is from and how it was read; docs/notes/menu-atlas.md has them all.

import { EARTH, R_EARTH, WORLDS, type Environment } from '../sim/environment.ts';
import { engineRuns } from '../sim/physics.ts';
import { VEHICLES, WORLD_CARS, setUpFor } from '../sim/vehicle.ts';
import { andList, carInText, celsius, nameInText } from './choice.ts';

export interface Body {
  id: string; name: string;
  kind: 'star' | 'planet' | 'moon' | 'custom';
  /** The world to drive on (WORLDS' id), or '' for a body that is only on the chart. */
  world: string;
  /** The body it goes round, or ''. */
  parent: string;
  /** What it is, in a few words: "Moon of Saturn". */
  what: string;
  /** Where it is drawn, in the chart's units (CHART), and its radius there. */
  x: number; y: number; r: number;
  /** The colour of its disc: what the game draws of its ground, in its own light. */
  colour: string;
  /** The colour of its sky at the horizon, as the game draws it, for a thin ring round the disc; '' where it has no air
   *  to see. */
  sky: string;
  /** Drawn small and not named large: a body that is there to find the others by. */
  quiet: boolean;
  /** Where its name goes: over the disc, under it, or to its left or right. */
  label: 'above' | 'below' | 'left' | 'right';
  /** Its mean distance from the body it goes round (for a star, from the Sun), m; 0 for the Sun and the custom world. */
  distance: number;
}

/** The chart's width and height, in its units. */
export const CHART = [1600, 900] as const;
/** The custom world's id on the chart: a world with a gravity, an air and a temperature of the driver's own. */
export const CUSTOM = 'custom';

/** The astronomical unit, m: the IAU's definition (2012, Resolution B2). A light-year, m: what light goes at
 *  299,792,458 m/s in a Julian year of 365.25 days, the IAU's. A parsec, m: 648,000 / π au (IAU 2015, Resolution B2).
 *  All three are definitions, written from memory. */
export const AU = 149_597_870_700, LIGHT_YEAR = 299_792_458 * 365.25 * 86_400, PARSEC = 648_000 / Math.PI * AU;

/** Each planet's mean distance from the Sun, m: "Distance from Sun (10^6 km)" in NASA's Planetary Fact Sheet
 *  (nssdc.gsfc.nasa.gov/planetary/factsheet/, metric, last updated 13 November 2026), which its notes call the
 *  semi-major axis; read in the page itself. */
const FROM_SUN = { mercury: 57.9e9, venus: 108.2e9, earth: 149.6e9, mars: 228.0e9, jupiter: 778.5e9, saturn: 1432.0e9, uranus: 2867.0e9, neptune: 4515.0e9 };
/** The Moon's mean distance from Earth, m: the semi-major axis of its orbit, 0.3844 × 10^6 km, in NASA's Moon Fact
 *  Sheet (last updated 11 January 2024). Titan's from Saturn: 1,221.87 × 10^3 km, in NASA's Saturnian Satellite Fact
 *  Sheet (last updated 22 July 2025). Both read in the pages. */
const MOON_FROM_EARTH = 384.4e6, TITAN_FROM_SATURN = 1221.87e6;
/** LHS 1140's distance: Gaia DR3's parallax of the star (source 2371032916186181760), 66.8287 ± 0.0479 mas, as the
 *  Gaia archive gave it to a query of gaiadr3.gaia_source within 0.2° of the star, and as Cadieux et al. 2024 (ApJL
 *  960, L3, table C1, read in the arXiv PDF) give it: 1 / parallax, 14.964 pc, 48.8 light-years. */
export const LHS_1140_PARALLAX = 66.8287e-3;
const LHS_1140_FROM_SUN = PARSEC / LHS_1140_PARALLAX;
/** The semi-major axis of LHS 1140 b's orbit, 0.0946 au (Cadieux et al. 2024, ApJL 960, L3, table D1), as
 *  render/light.ts and docs/notes/cars-and-worlds.md have it. */
const B_FROM_STAR = 0.0946 * AU;
/** Each world's mean radius, m: the volumetric mean radii of NASA's fact sheets for Earth (6371.0 km), the Moon
 *  (1737.4 km) and Mars (3389.5 km), Titan's 2575 km in the Saturnian Satellite Fact Sheet, all read in the pages; LHS
 *  1140 b's is 1.730 of Earth's (environment.ts: R_EARTH, as its gravity is worked out). */
const RADIUS: Record<string, number> = { earth: 6371.0e3, moon: 1737.4e3, mars: 3389.5e3, titan: 2575e3, lhs1140b: 1.730 * R_EARTH };

/** The log scale: how far from its star a body at `d` metres is drawn, in the chart's units. Each tenfold step is
 *  DECADE wide, and a body 1 au out is drawn AT_AU from its star. */
export const DECADE = 470, AT_AU = 640;
export const reach = (d: number): number => AT_AU + DECADE * Math.log10(d / AU);
/** Where the Sun is drawn, and how large: its middle is off the chart's left edge, so that its edge shows there
 *  (chosen). Its planets are drawn round it at the angle each has here, from the line through the chart's middle,
 *  degrees, down positive: chosen so that their names do not meet. */
const SUN_AT = [-330, 500] as const, SUN_R = 390;
/** LHS 1140, past the break: where its middle is drawn, and how large (chosen). Its planet b is drawn round it on the
 *  same log scale as the Sun's planets, so the chart shows how much nearer its star b goes than Mercury goes to the
 *  Sun. */
const STAR_AT = [1330, 640] as const, STAR_R = 44;
/** The moons are drawn this far from their planets: chosen, not to scale, Titan's a little wider as its orbit is. */
const MOON_RING = 98, TITAN_RING = 104;
/** The size of a world's disc: as its radius to the power 0.4, Earth's 34, so that the Moon is not lost and LHS
 *  1140 b is not too large (chosen). The bodies that are only there to find the others by are dots. */
const discOf = (id: string): number => 34 * (RADIUS[id]! / RADIUS.earth!) ** 0.4;
const DOT = 9;

/** The colour of each world's disc and the ring of its sky. The disc is the mean of the ground texture of its land
 *  (render/textures.ts: L.FOREST on Earth, L.REGOLITH on the Moon, L.MARS, L.TITAN, L.SNOW on LHS 1140 b), lit as a
 *  level surface is at noon in its light (render/light.ts: lightAt with the sun where the place has it by day, 51° up
 *  but on LHS 1140 b, 79.6° since 2026-12-14, the exposure the picture has),
 *  as the shader adds it (gl.ts: the texture decoded as a 2.2 power, times the light, and back); the ring is the sky
 *  at the horizon (Lighting.horizon), the same way. Worked out once with those functions, on 2026-12-08: so Earth is
 *  its forest under a pale sky, the Moon grey with none, Mars rust under butterscotch, Titan dark sand under an orange
 *  haze, and LHS 1140 b its snow, tan under a red star, under a thin dark sky. The Sun is white, as the game takes
 *  its light to be (light.ts: starLight), and LHS 1140 is the colour that starLight gives a black body of 3096 K. The
 *  bodies the game does not draw are the menu's quiet grey, and the custom world, which is no place yet, its slate. */
const LOOK: Record<string, [disc: string, sky: string]> = {
  earth: ['#515c3a', '#97a5b4'], moon: ['#656464', ''], mars: ['#98603f', '#d7b9a7'], titan: ['#673c11', '#ffaa3c'], lhs1140b: ['#deb07c', '#494b46'],
  sun: ['#ffffff', ''], lhs1140: ['#ffc384', ''], custom: ['#15232f', ''],
};
const QUIET = '#9db0bc';

/** Where a body is drawn round another at `d` chart units, at `deg` degrees. */
const round = (at: readonly [number, number], d: number, deg: number): [number, number] => [at[0] + d * Math.cos(deg * Math.PI / 180), at[1] + d * Math.sin(deg * Math.PI / 180)];

function bodies(): Body[] {
  const out: Body[] = [];
  const add = (b: Omit<Body, 'colour' | 'sky' | 'x' | 'y'> & { at: [number, number] }): Body => {
    const [colour, sky] = LOOK[b.id] ?? [QUIET, ''], { at, ...rest } = b, body = { ...rest, x: at[0], y: at[1], colour, sky };
    out.push(body);
    return body;
  };
  const world = (id: string): Environment => WORLDS.find(w => w.id === id)!;
  const planet = (id: keyof typeof FROM_SUN, deg: number, label: Body['label'], what: string): Body => {
    const w = WORLDS.find(x => x.id === id);
    return add({ id, name: w?.name ?? id[0]!.toUpperCase() + id.slice(1), kind: 'planet', world: w?.id ?? '', parent: 'sun', what, at: round(SUN_AT, reach(FROM_SUN[id]), deg), r: w ? discOf(id) : DOT, quiet: !w, label, distance: FROM_SUN[id] });
  };
  add({ id: 'sun', name: 'Sun', kind: 'star', world: '', parent: '', what: 'Our star', at: [SUN_AT[0], SUN_AT[1]], r: SUN_R, quiet: true, label: 'right', distance: 0 });
  planet('mercury', 13, 'right', 'First planet from the Sun');
  planet('venus', -9, 'below', 'Second planet from the Sun');
  const earth = planet('earth', -17, 'above', 'Third planet from the Sun');
  add({ id: 'moon', name: world('moon').name, kind: 'moon', world: 'moon', parent: 'earth', what: 'Moon of Earth', at: round([earth.x, earth.y], MOON_RING, -15), r: discOf('moon'), quiet: false, label: 'right', distance: MOON_FROM_EARTH });
  planet('mars', 11, 'below', 'Fourth planet from the Sun');
  planet('jupiter', -15, 'above', 'Fifth planet from the Sun');
  const saturn = planet('saturn', 8, 'below', 'Sixth planet from the Sun');
  add({ id: 'titan', name: world('titan').name, kind: 'moon', world: 'titan', parent: 'saturn', what: 'Moon of Saturn, its largest', at: round([saturn.x, saturn.y], TITAN_RING, -70), r: discOf('titan'), quiet: false, label: 'above', distance: TITAN_FROM_SATURN });
  planet('uranus', -10, 'above', 'Seventh planet from the Sun');
  planet('neptune', -3, 'above', 'Eighth planet from the Sun');
  add({ id: 'lhs1140', name: 'LHS 1140', kind: 'star', world: '', parent: '', what: 'A red dwarf', at: [STAR_AT[0], STAR_AT[1]], r: STAR_R, quiet: true, label: 'below', distance: LHS_1140_FROM_SUN });
  add({ id: 'lhs1140b', name: world('lhs1140b').name, kind: 'planet', world: 'lhs1140b', parent: 'lhs1140', what: 'Planet of the red dwarf LHS 1140', at: round(STAR_AT, reach(B_FROM_STAR), -90), r: discOf('lhs1140b'), quiet: false, label: 'above', distance: B_FROM_STAR });
  add({ id: CUSTOM, name: 'Custom world', kind: 'custom', world: '', parent: '', what: 'A world of your own', at: [1530, 110], r: 34, quiet: false, label: 'left', distance: 0 });
  return out;
}
export const ATLAS: readonly Body[] = bodies();

/** An orbit, drawn round the body it goes round; the chart cuts off what is outside it. */
export interface Orbit { body: string; x: number; y: number; r: number }
export const ORBITS: readonly Orbit[] = ATLAS.filter(b => b.parent).map(b => {
  const p = ATLAS.find(x => x.id === b.parent)!;
  return { body: b.id, x: p.x, y: p.y, r: Math.hypot(b.x - p.x, b.y - p.y) };
});

/** The break between the Solar System and LHS 1140: where its mark is drawn, what it says (the distance, from the
 *  parallax), and where that is written, over the mark. */
export const GAP = { x: 1130, y: 640, text: `${(LHS_1140_FROM_SUN / LIGHT_YEAR).toFixed(1)} light-years`, textY: 590 } as const;
/** What the chart says of itself, and where: the note, and what follows it while the chart is drawn large. */
export const NOTE = { x: 24, y: 876, text: 'Not to scale', more: ': distances on a log scale' } as const;

/** The size of a body's name against the page's lettering (rem): the worlds' and the custom world's 1, the others'
 *  0.75. The page keeps it the same on the screen however large the chart is drawn. */
export const nameSize = (b: Body): number => b.quiet ? 0.75 : 1;
/** The page's lettering (rem) in chart units past which the chart is drawn small, as on a phone: then only the worlds,
 *  the custom world and the bodies that a world goes round are named, and the lines under the custom world's name and
 *  after the note are left out. Chosen so that none of them meet (test/atlas.test.ts). */
export const SMALL_CHART = 36;
/** Whether a body is named when the page's lettering is `rem` chart units high. */
export const named = (b: Body, rem: number): boolean => rem <= SMALL_CHART || !b.quiet || ATLAS.some(c => c.parent === b.id && c.world !== '');
/** How wide the chart's lettering is, in ems a character, at most: the capitals of Chakra Petch, bold and spaced as
 *  src/atlas.css has them, measured in Chrome on 2026-12-08 (getComputedTextLength): 0.57 for "LHS 1140 B", 0.71 for
 *  "CUSTOM WORLD", 0.79 for "MOON", the widest. The lines in small letters (the distance at the break, the note, the
 *  custom world's lines) measured 0.48 to 0.49: 0.52. */
export const EM_PER_CHAR = 0.8, SMALL_PER_CHAR = 0.52;
/** The space between a disc and its name, and the ring that marks the world the keys are on, in ems. */
export const RING = 0.35, GAP_EM = 0.7;
/** The radius of the ring round a world that is chosen or that the keys are on: RING out from its disc, but no more
 *  than 18 chart units, so that the rings of the Moon and Earth do not meet on a small chart. */
export const ringOf = (b: Body, rem: number): number => b.r + Math.min(RING * rem, 18);
/** A line of lettering under a name (the custom world's), against the name's size, and how far apart such lines are. */
export const SMALL = 0.75, LEADING = 1.3;

export interface Label {
  /** Where the first line's baseline starts, and which way the lettering runs from it. */
  x: number; y: number; anchor: 'start' | 'middle' | 'end';
  /** The box that the lettering takes: left, top, right, bottom. */
  box: [number, number, number, number];
}
/** Where a body's name goes, and what room it takes, when its lettering is `em` chart units high: beside the disc on
 *  its `label` side, past the ring. `lines` are the name and the small lines under it; the capitals stand 0.72 em over
 *  the baseline. */
export function labelOf(b: Body, em: number, lines: readonly string[] = [b.name]): Label {
  const g = b.r + GAP_EM * em, cap = 0.72 * em, small = SMALL * em, rows = lines.length - 1;
  const width = Math.max(...lines.map((t, i) => t.length * (i ? SMALL_PER_CHAR * small : EM_PER_CHAR * em)));
  const height = cap + rows * LEADING * small;
  const anchor = b.label === 'left' ? 'end' : b.label === 'right' ? 'start' : 'middle';
  const x = b.label === 'left' ? b.x - g : b.label === 'right' ? b.x + g : b.x;
  const top = b.label === 'above' ? b.y - g - height : b.label === 'below' ? b.y + g : b.y - height / 2;
  const left = anchor === 'start' ? x : anchor === 'end' ? x - width : x - width / 2;
  return { x, y: top + cap, anchor, box: [left, top, left + width, top + height] };
}

/** What the custom world's lines say while there is none. */
export const NO_CUSTOM = 'A gravity, an air and a temperature of your own';
/** The lines under the custom world's name: what it is now (`customOf`), or NO_CUSTOM, its words on lines of 24
 *  characters or fewer (a longer word on a line of its own). */
export function customLines(custom: string): string[] {
  const lines: string[] = [];
  for (const word of (custom || NO_CUSTOM).split(' ')) {
    const last = lines[lines.length - 1];
    if (last !== undefined && last.length + 1 + word.length <= 24) lines[lines.length - 1] = last + ' ' + word;
    else lines.push(word);
  }
  return lines;
}

/** The worlds to drive on, in the order of the keys: along the chart, by their distance from the Sun (a moon after
 *  its planet). */
export const ALONG: readonly string[] = ATLAS.filter(b => b.world).map(b => b.id);

/** The body that the keys go to from `from`: a world to drive on, or the custom world. Left and right go along the
 *  chart and stop at its ends; up goes to the custom world, in the top right corner, and down comes back from it to
 *  the world nearest it, as left does. From a body that is not one of these, the first world. */
export function atlasStep(from: string, key: 'left' | 'right' | 'up' | 'down'): string {
  const i = ALONG.indexOf(from), last = ALONG.length - 1;
  if (from === CUSTOM) return key === 'down' || key === 'left' ? ALONG[last]! : CUSTOM;
  if (key === 'up') return CUSTOM;
  if (i < 0) return ALONG[0]!;
  if (key === 'down') return from;
  return ALONG[Math.max(0, Math.min(last, i + (key === 'left' ? -1 : 1)))]!;
}

/** One thing to say of a world on its card: "Gravity", "3.71 m/s²", and for a bar, its share of the largest among the
 *  worlds, 0 to 1. */
export interface Fact { label: string; value: string; share?: number }

/** What a course on each land is on (sim/land.ts: its names for loose ground and snow, and tarmac, which every world
 *  has), and what lies round it. */
const AROUND: Record<string, string> = {
  earth: 'in forest', bare: 'on bare ground', moon: 'among craters and boulders', mars: 'among rocks', titan: 'among cobbles of ice', lhs1140b: 'on ice', dome: 'under a dome',
};
/** How each world drives, after its corners: what the driver sees and feels there, in a clause (the user asked on
 *  2026-12-14 for no talk of the game's workings here: it said what cools the brakes). */
const DRIVING: Record<string, string> = {
  earth: 'the grip and the jumps the cars were built for, and the only rain and fog',
  moon: 'crests throw the car far and it comes down slowly; with no air the aero kit does nothing',
  mars: 'the air is too thin for the aero kit, and dust storms hide the road',
  titan: 'thick air drags on every straight and presses the car down hard; the light is dim and orange',
  lhs1140b: 'short, hard jumps on snow, under a star that never moves',
};

/** What each world is, for its card on the chart: a few sentences of what is known of the place, to read (the user
 *  asked on 2026-12-14 for facts and flavour here, at more length than the rest of the menu). How each fact was read is
 *  in docs/notes/menu-atlas.md (What a world's card tells). LHS 1140 b's surface has not been seen: what is measured
 *  and what is thought is said as such, and then what the game has there is said as it is. Its islands are natural:
 *  the ice at the ocean's edge, broken up. */
const ABOUT: Record<string, readonly string[]> = {
  earth: [
    'The home world, and the only one whose air an engine can breathe. The stages run through forest on gravel, snow and tarmac, past farms, villages and the people who came out to watch.',
    'It is also the only world here where water falls from the sky: rain and fog are Earth\'s alone.',
  ],
  moon: [
    'Earth\'s one moon, close enough to reach in three days. There is no air: the sky is black at noon, the shadows have hard edges, and nothing carries a sound.',
    'A day lasts two weeks, and so does the night. The ground is regolith, rock that meteoroids have broken to powder; the Apollo crews said it smelled of spent gunpowder.',
  ],
  mars: [
    'A cold desert the colour of rust. Its air is carbon dioxide, a sixtieth as dense as Earth\'s: too thin to breathe, and too thin for an engine to burn fuel in.',
    'By day the sky is butterscotch, and at sunset it turns blue round the Sun. Now and then a dust storm grows until it covers the whole planet, as one did in 2018.',
  ],
  titan: [
    'Saturn\'s largest moon, and the only moon anywhere with thick air: nitrogen at half again Earth\'s pressure, under an orange haze that lets through a thousandth of the sunlight Earth gets.',
    'Lakes and seas of liquid methane lie near its poles. Round the equator, dunes of dark sand a hundred metres high run for hundreds of kilometres over bedrock of water ice. The Huygens probe landed here in 2005.',
  ],
  lhs1140b: [
    'A planet of a red dwarf star in Cetus, found in 2017: 1.7 times as wide as Earth and 5.6 times as heavy, with a year of 25 days. It is thought to keep one face to its star, which then never moves in the sky.',
    'No one has seen its surface. Its density points to a world rich in water, most likely wrapped in ice with one open ocean facing the star.',
    'Where that ice meets the ocean it breaks into islands of old ice under fresh snow. Low dark growths spread over them and live on the red light.',
  ],
};
/** What a world is, in a few sentences, for its card; none for a world of the driver's own. */
export const worldAbout = (w: Environment): readonly string[] => isOwn(w) ? [] : ABOUT[w.id] ?? [];

/** The world as it is that `w` is, or is made from (environment.ts: ownWorld, inConditions, underDome). */
const homeOf = (w: Environment): Environment => WORLDS.find(x => x.id === w.id.split('-')[0]) ?? EARTH;
/** Whether `w` is a world of the driver's own: its id has a gravity, an air or a temperature in it. */
const isOwn = (w: Environment): boolean => /-[gat]\d/.test(w.id);
const n3 = (x: number): number => +x.toPrecision(3);
const AIR_NAMES: Record<string, string> = { 0.25: '¼', 0.5: '½' };

/** What a world of the driver's own is: "Mars with 5 m/s², air ×2, −23 °C", what differs from the world it is made
 *  from; '' for a world as it is. */
export function customOf(w: Environment): string {
  if (!isOwn(w)) return '';
  const home = homeOf(w), k = home.airDensity > 0 ? w.airDensity / home.airDensity : 1, parts: string[] = [];
  if (w.gravity !== home.gravity) parts.push(`${n3(w.gravity)} m/s²`);
  if (k !== 1) parts.push(k === 0 ? 'no air' : `air ×${AIR_NAMES[String(k)] ?? n3(k)}`);
  if (w.temperature !== home.temperature) parts.push(celsius(w.temperature));
  return `${home.name} with ${parts.join(', ')}`;
}

/** How far a world is, in words: a planet of the Sun from the Sun, the Moon from Earth, Titan from the Sun (as Saturn
 *  is), and LHS 1140 b by its star's light-years. */
function far(id: string): string {
  const b = ATLAS.find(x => x.id === id), parent = ATLAS.find(x => x.id === b?.parent);
  if (!b || !parent) return '';
  if (parent.kind === 'star' && parent.id !== 'sun') return `${GAP.text} away`;
  if (b.parent === 'earth') return `${thousands(b.distance / 1e3)} km from Earth`;
  const d = b.kind === 'moon' ? parent.distance : b.distance;
  return d >= 1e12 ? `${n3(d / 1e12)} billion km from the Sun` : `${Math.round(d / 1e9)} million km from the Sun`;
}
/** A whole number with its thousands set apart: "384,400". */
const thousands = (x: number): string => String(Math.round(x)).replace(/\B(?=(\d{3})+$)/g, ',');

/** What a world's card says of it: what it is, how far it is, its gravity and its air (each with a bar against the
 *  most of the five), its temperature by day, the ground, the cars that run there, and one line of how it drives. A
 *  world of the driver's own says what it is made from, and has no distance. */
export function worldFacts(w: Environment): Fact[] {
  const home = homeOf(w), own = isOwn(w), body = ATLAS.find(b => b.id === home.id);
  const most = (f: (x: Environment) => number): number => Math.max(...WORLDS.map(f));
  const share = (x: number, m: number): number => Math.max(0, Math.min(1, x / m));
  const land = w.land, names = [land.looseName, land.snow && !land.looseSnow ? land.snowName : '', 'TARMAC'].filter(Boolean).map(s => s.toLowerCase());
  const ground = `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}, ${AROUND[land.id] ?? ''}`;
  // the cars offered everywhere that run here, and those made for this world (not for a world of the driver's own)
  const runs = VEHICLES.filter(v => engineRuns(setUpFor(v, w.gravity), w)), made = own ? [] : WORLD_CARS.filter(v => v.home === w.id);
  const listed = andList([...runs, ...made].map(nameInText));
  const cars = runs.length === VEHICLES.length ? 'Every car' + (made.length ? ` and the ${andList(made.map(carInText))}` : '') : `${listed[0]!.toUpperCase()}${listed.slice(1)} only`;
  // a tyre holds in proportion to the weight on it, so a car set up for the world takes a corner at the square root of
  // the gravity's share of Earth's (the pace has it so: docs/notes/cars-and-worlds.md, Environment and vehicle)
  const pc = Math.round(Math.sqrt(w.gravity / EARTH.gravity) * 100);
  const corners = pc === 100 ? 'Corners at the speed they take on Earth' : pc < 100 ? `Corners at ${pc}% of the speed they take on Earth` : `Corners ${pc - 100}% faster than on Earth`;
  const air = w.airDensity <= 0 ? 'with no air the aero kit does nothing' : w.airDensity < 0.1 ? 'the air is too thin for the aero kit to matter' : w.airDensity > 2 * EARTH.airDensity ? 'the thick air holds the car back and presses it hard to the ground' : 'the air presses the car down as on Earth';
  return [
    { label: 'Body', value: own ? customOf(w) : body?.what ?? '' },
    ...(own ? [] : [{ label: 'Distance', value: far(home.id) }]),
    { label: 'Gravity', value: `${n3(w.gravity)} m/s²`, share: share(w.gravity, most(x => x.gravity)) },
    { label: 'Air', value: w.airDensity > 0 ? `${+w.airDensity.toPrecision(2)} kg/m³` : 'None', share: share(w.airDensity, most(x => x.airDensity)) },
    { label: 'By day', value: celsius(w.temperature) },
    { label: 'Ground', value: ground[0]!.toUpperCase() + ground.slice(1) },
    { label: 'Cars', value: cars },
    { label: 'Driving', value: `${corners}; ${own ? air : DRIVING[home.id] ?? air}.` },
  ];
}
