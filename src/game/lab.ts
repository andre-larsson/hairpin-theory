// The lab: parts of the physics switched off, to find out what each does to a car. It is part of the choice (the
// address has it, as ?lab=damage.heat), since it rebuilds the car; a run with any of it keeps no best time and no
// ghost. Nothing here needs a browser.
//
//   damage  the car is whole again after every step: nothing bends, bursts or leaks (physics.ts: Options.whole)
//   heat    nothing fades or grips by its temperature: brakes, motors, tyres, the battery's pack (vehicle.ts: withLab)
//   air     the body has neither drag nor downforce, and no aero kit; the engine still breathes the world's air
//   lag     the turbo gives its boost at once

import type { Options } from '../sim/physics.ts';
import type { LabOff } from '../sim/vehicle.ts';

export type LabKey = 'damage' | 'heat' | 'air' | 'lag';
// the names of the switches as the user chose them on 2026-12-14 (docs/PLAN.md, AN): until then "Air on the body"
// and "Turbo lag"
export const LAB_KEYS: readonly LabKey[] = ['damage', 'heat', 'air', 'lag'];
export const LAB_LABELS: Record<LabKey, string> = { damage: 'Damage', heat: 'Heat', air: 'Aerodynamics', lag: 'Simulate boost pressure' };
export const LAB_NOTES: Record<LabKey, string> = {
  damage: 'Off: nothing on the car bends, bursts or leaks, whatever it hits.',
  heat: 'Off: the brakes and the motors do not fade, and the tyres and the battery\'s pack grip and give as at their best temperature.',
  air: 'Off: the body has no drag and no downforce, and there is no aero kit. The engine still breathes the air of the world.',
  lag: 'On: the boost pressure builds up with the revs and the throttle, so the turbo lags. Off: the turbo gives its boost at once, at any revs. Only the four-wheel-drive car has a turbo.',
};
/** What is switched off, in the words of the status line: "no damage", "no heat". */
const LAB_WORDS: Record<LabKey, string> = { damage: 'no damage', heat: 'no heat', air: 'no aerodynamics', lag: 'boost at once' };

/** What a choice's `lab` switches off: the keys it names, in LAB_KEYS' order. */
export const labOf = (lab: string): LabKey[] => { const named = lab.split('.'); return LAB_KEYS.filter(k => named.includes(k)); };
/** As the choice and the address write it: the keys switched off, joined by full stops; '' with none. */
export const labText = (keys: readonly LabKey[]): string => LAB_KEYS.filter(k => keys.includes(k)).join('.');
/** With `key` switched off, or on again. */
export const labToggle = (lab: string, key: LabKey): string => { const now = labOf(lab); return labText(now.includes(key) ? now.filter(k => k !== key) : [...now, key]); };
/** "no damage, no heat", or '' with nothing switched off. */
export const labWords = (lab: string): string => labOf(lab).map(k => LAB_WORDS[k]).join(', ');
/** What the vehicle is built without, and what the step is given. */
export function labParts(lab: string): { off: LabOff; options: Pick<Options, 'whole'> } {
  const k = labOf(lab);
  return { off: { heat: k.includes('heat'), air: k.includes('air'), lag: k.includes('lag') }, options: k.includes('damage') ? { whole: true } : {} };
}
