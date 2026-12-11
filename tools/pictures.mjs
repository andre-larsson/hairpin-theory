// The pictures of the stages on the menu's cards (src/pictures/): each taken by the game itself, in headless Chrome,
// from the chase camera some way along the stage with nothing over the picture, and made a small JPEG.
//
//   npm run build && node tools/pictures.mjs [id …]
//
// With no id, all of them. The open stages are taken on Earth and the courses under a dome on the Moon, where the
// dome is against a black sky; a landform on its own world. It needs google-chrome and ffmpeg. Look at each picture
// after it is taken: where the car faces a bank or a tree, give the stage another place here.

import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), out = join(root, 'src', 'pictures'), tmp = join(root, 'out', 'pictures');
// the address of each: the stage by its number in the page's order (stage.ts: COURSES) or its landform, and the place
const SHOTS = {
  'north-cut': 'stage=0&at=1200', 'frost-line': 'stage=1&at=1200', 'ridge-road': 'stage=2&at=1200',
  'crater-ring': 'stage=3&world=moon&car=electric&at=700', 'basalt-yard': 'stage=4&world=moon&car=electric&at=700',
  'col-descent': 'stage=5&at=1200', 'mill-race': 'stage=6&at=1200', 'switchbacks': 'stage=7&at=1200',
  'crater-rim': 'land=crater-rim&world=moon&car=electric&at=1200', 'dune-corridor': 'land=dune-corridor&world=titan&car=electric&at=1200',
};
const asked = process.argv.slice(2), ids = asked.length ? asked : Object.keys(SHOTS);
mkdirSync(out, { recursive: true }); mkdirSync(tmp, { recursive: true });
for (const id of ids) {
  if (!SHOTS[id]) { console.error('no such stage: ' + id); process.exit(2); }
  const png = join(tmp, id + '.png');
  execFileSync(process.execPath, [join(root, 'tools', 'shot.mjs'), png, '--query', SHOTS[id] + '&auto=0.9', '--size', '960x540', '--wait', '1500',
    '--eval', "(document.querySelectorAll('#panel, #hud, #menu').forEach(e => { e.style.display = 'none'; }), 'clean')"], { stdio: 'inherit' });
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', png, '-vf', 'scale=480:270:flags=lanczos', '-q:v', '5', join(out, id + '.jpg')]);
  rmSync(png);
  console.log('picture ' + join('src', 'pictures', id + '.jpg'));
}
