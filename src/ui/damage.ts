// What the page shows of the damage (sim/physics.ts: "damage"): the parts that are broken, in a few words. No DOM
// here, so the tests can run it.

import { coolantShare, faceLoss, hurtParts, type Car } from '../sim/physics.ts';

const CORNERS = ['FL', 'FR', 'RL', 'RR'];
const ORDINAL = ['1st', '2nd', '3rd', '4th', '5th', '6th'];

/** The broken parts, the worst first: "body 23% · flat FR · steering · radiator · wing", or '' with nothing broken. */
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
  // the parts of the aero kit that the faces' crush has broken 30% or more of (FACES), as a damper is named, and a fan
  // car's skirts a tenth or more of, which on Earth takes more than half of what the fans press with (physics.ts: skirtLeak)
  const lost = p.faces.map(faceLoss), sp = car.spec, broken = (x: number): boolean => x >= 0.3;
  if (sp.floor && broken(lost[0]!)) out.push('splitter');
  if (sp.wing && broken(lost[1]!)) out.push('wing'); else if (sp.floor && broken(lost[1]!)) out.push('diffuser');
  if (sp.floor && broken(lost[4]!)) out.push('floor');
  if (sp.fan) ['L', 'R'].forEach((side, i) => { if (1 - (1 - lost[2 + i]!) * (1 - lost[4]!) >= 0.1) out.push('skirt ' + side); });
  if (car.damage) out.unshift('body ' + Math.round(car.damage * 100) + '%');
  return out.join(' · ');
}
