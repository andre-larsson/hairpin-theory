// The stops of the driving school's chapter on braking, measured again from this code and printed as src/game/school.ts
// keeps them (Lesson.stops): each variation's car flat out from rest on its strip to each speed, then the brake held to
// rest (src/game/measure-stops.ts). Run it after a change to the driving, when test/school-chapter.test.ts says that
// the figures kept are not the car's, and put what it prints in place of them.
//
//   node tools/stops.ts

import { FIRST_CHOICE, resolveLesson } from '../src/game/choice.ts';
import { CHAPTERS, lessonAssists, variationsOf } from '../src/game/school.ts';
import { measureStops } from '../src/game/measure-stops.ts';

/** The speeds measured, km/h, as far as the car reaches within 290 m of the start line: the box's end is at 270 m. */
const SPEEDS = [20, 30, 40, 45, 50, 60, 70, 80, 100, 120, 140, 160];

for (const c of CHAPTERS) for (const l of variationsOf(c).filter(x => x.stops)) {
  const t = measureStops(resolveLesson(FIRST_CHOICE, l), lessonAssists(l), SPEEDS, 290);
  console.log(`${l.id.padEnd(14)} [${t.map(([kmh, m]) => `[${kmh}, ${m}]`).join(', ')}]`);
}
