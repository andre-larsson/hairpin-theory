// The figures of the driving school's questions, measured again from this code (src/game/measure-probes.ts) and printed
// beside those that src/game/school.ts keeps (Quiz.figures): each step's car on its world with the assists it fixes,
// the figure its question asks about and the one it gives. Run it after a change to the driving, when
// test/school-questions.test.ts says that the figures kept are not the car's, and put what it prints in place of them;
// then see that each question's words and answer still hold. A stop's figures are the stops' (tools/stops.ts).
//
//   node tools/probes.ts [lesson …]

import { LESSONS, lessonOf } from '../src/game/school.ts';
import { keptFigure as round, measureProbe } from '../src/game/measure-probes.ts';
const only = process.argv.slice(2);
for (const l of LESSONS) {
  const q = l.quiz;
  if (!q || q.ask.kind === 'stop' || (only.length && !only.includes(l.id))) continue;
  const here = round(q.ask, measureProbe(l, q.ask)), there = round(q.given.probe, measureProbe(lessonOf(q.given.lesson)!, q.given.probe));
  const kept = q.figures ?? [NaN, NaN], same = Object.is(kept[0], here) && Object.is(kept[1], there);
  console.log(`${l.id.padEnd(17)} figures: [${here}, ${there}]${same ? '' : `   kept [${kept[0]}, ${kept[1]}]`}`);
}
