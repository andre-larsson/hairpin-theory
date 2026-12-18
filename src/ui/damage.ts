// What the page shows of the damage (sim/physics.ts: "damage"): the parts that are broken, in a few words. No DOM
// here, so the tests can run it.

import { coolantShare, hurtParts, type Car } from '../sim/physics.ts';

const CORNERS = ['FL', 'FR', 'RL', 'RR'];
const ORDINAL = ['1st', '2nd', '3rd', '4th', '5th', '6th'];

/** The broken parts, the worst first: "body 23% · flat FR · steering · radiator", or '' with nothing broken. */
export function damageText(car: Car): string {
  const p = car.parts, out: string[] = [];
  if (!car.damage && !car.pull && !hurtParts(p)) return '';      // a service can mend the body and leave the rest
  p.flat.forEach((f, i) => { if (f) out.push('flat ' + CORNERS[i]); });
  if (p.lost) out.push(ORDINAL.filter((_, g) => p.lost & (1 << g)).join(', ') + ' gone');
  if (car.pull) out.push('steering');
  p.rearToe.forEach((t, i) => { if (t) out.push('arm ' + CORNERS[i + 2]); });
  if (p.radiator) out.push(car.spec.powertrain === 'combustion' && coolantShare(p.coolant) < 1 ? 'radiator · hot' : 'radiator');
  const dampers = p.damper.map((d, i) => d >= 0.3 ? CORNERS[i] : '').filter(Boolean);
  if (dampers.length) out.push('damper ' + dampers.join(' '));
  if (car.damage) out.unshift('body ' + Math.round(car.damage * 100) + '%');
  return out.join(' · ');
}
