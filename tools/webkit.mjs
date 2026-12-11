// The menu in WebKit, the engine of Safari: after a build, the game in WebKitGTK's MiniBrowser on a virtual display,
// walked with keys from a page of its own (tools/webkit-walk.html), and a picture of each step in out/webkit/.
//
//   npm run build && node tools/webkit.mjs
//
// Each picture has, under the game, the step, the script errors so far and the screen each step found: look at them.
// It is WebKit on Linux, not Safari on a Mac or a phone. It needs MiniBrowser (webkitgtk), xvfb-run and ffmpeg.

import { execFileSync, spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), out = join(root, 'out', 'webkit'), page = join(root, 'dist', 'webkit-walk.html');
const browser = ['webkitgtk-6.0', 'webkit2gtk-4.1'].map(d => `/usr/lib/x86_64-linux-gnu/${d}/MiniBrowser`).find(existsSync);
if (!browser) { console.error('no MiniBrowser of WebKitGTK found'); process.exit(2); }
mkdirSync(out, { recursive: true });
copyFileSync(join(root, 'tools', 'webkit-walk.html'), page);
const port = 4799, server = spawn('npx', ['vite', 'preview', '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore', detached: true });
try {
  await new Promise(r => setTimeout(r, 4000));
  // ten steps, 6 s apart after 6 s; a picture every 6 s from 10 s on, so that each is taken 4 s into its step
  execFileSync('xvfb-run', ['-a', '-s', '-screen 0 1040x760x24', 'bash', '-c',
    `${browser} --geometry=1040x760 http://127.0.0.1:${port}/hairpin-theory/webkit-walk.html >/dev/null 2>&1 & sleep 10; ffmpeg -y -loglevel error -f x11grab -framerate 1 -video_size 1040x760 -i $DISPLAY -t 66 -vf fps=1/6 ${join(out, 'step-%02d.png')}; kill %1`], { stdio: 'inherit' });
  console.log('pictures in ' + join('out', 'webkit'));
} finally { process.kill(-server.pid); rmSync(page, { force: true }); }
