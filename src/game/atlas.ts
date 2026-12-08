// The chart of where the worlds are: the bodies on it, where each is drawn, and where the keys go. Numbers only;
// src/ui/atlas.ts draws it.

import { WORLDS, type Environment } from '../sim/environment.ts';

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
  colour: string;
  /** Drawn small and not named large: a body that is there to find the others by. */
  quiet: boolean;
}

/** The chart's width and height, in its units. */
export const CHART = [1600, 900] as const;
/** The custom world's id on the chart: a world with a gravity, an air and a temperature of the driver's own. */
export const CUSTOM = 'custom';

export const ATLAS: readonly Body[] = [
  ...WORLDS.map((w, i): Body => ({ id: w.id, name: w.name, kind: 'planet', world: w.id, parent: '', what: '', x: 300 + i * 250, y: 450, r: 40, colour: '#9db0bc', quiet: false })),
  { id: CUSTOM, name: 'Custom world', kind: 'custom', world: '', parent: '', what: 'A gravity, an air and a temperature of your own', x: 1400, y: 140, r: 40, colour: '#2a4152', quiet: false },
];

/** The body that the keys go to from `from`: a world to drive on, or the custom world. Left and right go along the
 *  chart; up and down go to the custom world and back. */
export function atlasStep(from: string, key: 'left' | 'right' | 'up' | 'down'): string {
  const worlds = ATLAS.filter(b => b.world), i = worlds.findIndex(b => b.id === from);
  if (key === 'up') return CUSTOM;
  if (key === 'down') return from === CUSTOM ? worlds[0]!.id : from;
  if (i < 0) return worlds[key === 'left' ? worlds.length - 1 : 0]!.id;
  return worlds[Math.max(0, Math.min(worlds.length - 1, i + (key === 'left' ? -1 : 1)))]!.id;
}

/** One thing to say of a world on its card: "Gravity", "3.71 m/s²", and for a bar, its share of the largest among the
 *  worlds, 0 to 1. */
export interface Fact { label: string; value: string; share?: number }

/** What a world's card says of it. */
export function worldFacts(w: Environment): Fact[] {
  const most = (f: (x: Environment) => number): number => Math.max(...WORLDS.map(f));
  return [
    { label: 'Gravity', value: `${+w.gravity.toPrecision(3)} m/s\u00b2`, share: w.gravity / most(x => x.gravity) },
    { label: 'Air', value: w.airDensity > 0 ? `${+w.airDensity.toPrecision(2)} kg/m\u00b3` : 'None', share: w.airDensity / most(x => x.airDensity) },
    { label: 'By day', value: `${Math.round(w.temperature - 273.15)} \u00b0C` },
  ];
}
