// The pictures of the stages on the menu's cards (src/pictures/): each taken by the game itself, in headless Chrome,
// from the chase camera some way along the stage with nothing over the picture, and made a small JPEG.
//
//   npm run build && node tools/pictures.mjs [north-cut.moon …]
//
// With no id, all of them (some 150, half an hour): every course on every world, a landform on its own world, each again in the weathers and at the hours it has, and the four cars (car.classic). `--conditions` takes only those in a weather or at an hour. It needs google-chrome and ffmpeg. Look at each picture
// after it is taken: where the car faces a bank or a tree, give the stage another place here.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), out = join(root, 'src', 'pictures'), tmp = join(root, 'out', 'pictures');
// the address of each, named course.world: every course on every world (by its number in the page's order, stage.ts:
// COURSES; 3 and 4 are the two under a dome), and a landform on its own world; in the electric car off Earth, which
// runs everywhere
const WORLDS = ['earth', 'moon', 'mars', 'titan', 'lhs1140b'];
const COURSES = ['north-cut', 'frost-line', 'ridge-road', 'crater-ring', 'basalt-yard', 'col-descent', 'mill-race', 'switchbacks'];
const SHOTS = {};
for (const w of WORLDS) COURSES.forEach((id, i) => { SHOTS[`${id}.${w}`] = `stage=${i}&world=${w}${w === 'earth' ? '' : '&car=electric'}&at=${i === 3 || i === 4 ? 700 : 1200}`; });
SHOTS['crater-rim.moon'] = 'land=crater-rim&world=moon&car=electric&at=1200';
SHOTS['dune-corridor.titan'] = 'land=dune-corridor&world=titan&car=electric&at=1200';
// each of them again in every weather and at every hour that the game offers there (rain and fog on Earth, dust on
// Mars, a low sun and night where the world turns; none under a dome): north-cut.earth.rain.night
const { FIRST_CHOICE, resolve } = await import('../src/game/choice.ts');
for (const [id, query] of Object.entries(SHOTS)) for (const weather of ['clear', 'rain', 'fog', 'dust']) for (const hour of ['day', 'low', 'night']) {
  if (weather === 'clear' && hour === 'day') continue;
  const q = new URLSearchParams(query), c = resolve({ ...FIRST_CHOICE, stage: +(q.get('stage') ?? 0), land: q.get('land') ?? '', world: q.get('world'), car: 'electric', weather, hour }).conditions;
  if (c.weather === weather && c.hour === hour) SHOTS[`${id}.${weather}.${hour}`] = `${query}&weather=${weather}&hour=${hour}`;
}
// the five cars, each from its front quarter on NORTH CUT on Earth, standing at the same place, but the fan car from its
// rear quarter, where its fans are; a car made for one world on NORTH CUT there (AL: vehicle.ts, WORLD_CARS)
for (const id of ['rally-car', 'classic', 'front', 'electric', 'fan']) SHOTS['car.' + id] = `stage=0&car=${id}&at=1200&look=${id === 'fan' ? 30 : 150}`;
for (const [id, world] of [['moon-rover', 'moon'], ['mars-rover', 'mars'], ['titan-rover', 'titan'], ['high-g', 'lhs1140b']]) SHOTS['car.' + id] = `stage=0&world=${world}&car=${id}&at=1200&look=150`;
const asked = process.argv.slice(2), ids = asked[0] === '--conditions' ? Object.keys(SHOTS).filter(id => id.split('.').length === 4) : asked.length ? asked : Object.keys(SHOTS);
mkdirSync(out, { recursive: true }); mkdirSync(tmp, { recursive: true });
for (const id of ids) {
  // --conditions goes on where an earlier run stopped
  if (asked[0] === '--conditions' && existsSync(join(out, id + '.jpg'))) continue;
  if (!SHOTS[id]) { console.error('no such stage: ' + id); process.exit(2); }
  const png = join(tmp, id + '.png');
  execFileSync(process.execPath, [join(root, 'tools', 'shot.mjs'), png, '--query', SHOTS[id] + (id.startsWith('car.') ? '' : '&auto=0.9'), '--size', '960x540', '--wait', '1500',
    '--eval', "(document.querySelectorAll('#panel, #hud, #menu').forEach(e => { e.style.display = 'none'; }), 'clean')"], { stdio: 'inherit' });
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', png, '-vf', 'scale=480:270:flags=lanczos', '-q:v', '5', join(out, id + '.jpg')]);
  rmSync(png);
  console.log('picture ' + join('src', 'pictures', id + '.jpg'));
}
