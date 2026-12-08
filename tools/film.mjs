// Makes a film of the game with its own engine: loads the built site with ?film (src/film.ts) in headless Chrome on
// the graphics card, asks the page for each frame in order, and hands the frames to ffmpeg. One drive by the
// autopilot on Earth, shown on one world after another, a short shot of each cut to the next with a flash, then the
// game's name: a trailer of about 15 s.
//
//   npm run build && node tools/film.mjs [--out out/film.mp4] [--scenes earth,mars,moon,...] [--seconds 2.2]
//        [--title 6] [--course north-cut] [--from 1750] [--size 1920x1080] [--fps 60] [--skill 0.9]
//        [--supersample 2] [--crf 16] [--preview 15] [--swiftshader]
//
// --scenes, --seconds, --title, --course, --from, --size, --fps and --skill are the page's (src/film.ts says what each
// is). --supersample 2 draws each view at twice the frame's width and height and shrinks it, for smoother edges (2 is
// the most: the views' pixel ratio is held to 2, as in the game).
// --preview n draws only every nth frame and writes them as pictures into the folder of --out, with no film, for a
// quick look. --swiftshader draws on the processor, where there is no graphics card (many times slower).
//
// Needs google-chrome (or CHROME=<binary>) and ffmpeg on the path. No dependencies: it speaks the DevTools protocol.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { base } = (await import('../vite.config.ts')).default;
const args = process.argv.slice(2), arg = name => args.includes(name) ? args[args.indexOf(name) + 1] : '';
const output = resolve(arg('--out') || join(root, 'out', 'film.mp4')), preview = +arg('--preview') || 0, scale = +arg('--supersample') || 1;
const crf = arg('--crf') || '16', size = arg('--size') || '1920x1080', [width, height] = size.split('x').map(Number);
const page = new URLSearchParams({ film: '', size });
for (const k of ['scenes', 'seconds', 'title', 'course', 'from', 'fps', 'skill']) if (arg('--' + k)) page.set(k, arg('--' + k));
if (!existsSync(join(root, 'dist', 'index.html'))) { console.error('there is no dist/: run `npm run build` first'); process.exit(2); }
if (!(width > 0 && height > 0)) { console.error('--size is width x height, as 1920x1080'); process.exit(2); }
mkdirSync(dirname(output), { recursive: true });

const sleep = ms => new Promise(r => setTimeout(r, ms));
const port = 4300 + Math.floor(Math.random() * 500), debugPort = port + 1000, site = `http://127.0.0.1:${port}${base}`;
const server = spawn(process.execPath, [join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort', '--bypass-lock'], { cwd: root, stdio: 'ignore' });
const profile = mkdtempSync(join(tmpdir(), 'ht-film-'));
const gpu = args.includes('--swiftshader') ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--enable-gpu', '--ignore-gpu-blocklist'];
const chrome = spawn(process.env.CHROME || 'google-chrome', ['--headless=new', '--no-sandbox', '--hide-scrollbars', '--mute-audio', '--no-first-run', ...gpu, '--enable-webgl',
  '--user-data-dir=' + profile, '--remote-debugging-port=' + debugPort, `--window-size=${width},${height}`, 'about:blank'], { stdio: 'ignore' });

const problems = [];
let ws, id = 0, ffmpeg = null;
const pending = new Map();
const ANSWER = 120000;      // a frame, or building the scenes, that takes longer than this has hung
const send = (method, params = {}) => new Promise((res, rej) => {
  const i = ++id, late = setTimeout(() => { pending.delete(i); rej(new Error(`the page did not answer ${method} in ${ANSWER / 1000} s: its graphics may be stuck`)); }, ANSWER);
  pending.set(i, { res: v => { clearTimeout(late); res(v); }, rej: e => { clearTimeout(late); rej(e); } });
  ws.send(JSON.stringify({ id: i, method, params }));
});
// Chrome's profile is removed once Chrome has gone, which it does a moment after it is told to
const gone = new Promise(r => chrome.once('exit', r));
const stop = async () => {
  try { ws && ws.close(); } catch { /* closing */ }
  chrome.kill(); server.kill();
  await Promise.race([gone, sleep(5000)]);
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* Chrome still holds it */ }
};
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, async () => { ffmpeg?.kill(); await stop(); process.exit(130); });
const evaluate = async expression => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
async function until(what, ok, tries = 400) {
  for (let i = 0; i < tries; i++) { try { const v = await ok(); if (v) return v; } catch { /* not yet */ } await sleep(250); }
  throw new Error('timed out: ' + what);
}
const PIECE = 1 << 20;      // characters of base64 in each answer
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

let code = 0;
try {
  await until('the preview server', async () => (await fetch(site)).ok);
  const target = await until('Chrome', async () => (await (await fetch(`http://127.0.0.1:${debugPort}/json`)).json()).find(t => t.type === 'page'));
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = e => {
    const m = JSON.parse(e.data), p = m.params;
    if (m.id && pending.has(m.id)) { const q = pending.get(m.id); pending.delete(m.id); m.error ? q.rej(new Error(m.error.message)) : q.res(m.result); }
    else if (m.method === 'Runtime.consoleAPICalled' && p.type === 'error') problems.push('console error: ' + p.args.map(a => a.value ?? a.description ?? '').join(' '));
    else if (m.method === 'Runtime.exceptionThrown') problems.push('script error: ' + (p.exceptionDetails.exception?.description || p.exceptionDetails.text));
    else if (m.method === 'Log.entryAdded' && (p.entry.level === 'error' || /WebGL|GL_INVALID/.test(p.entry.text))) problems.push('page: ' + p.entry.text);
  };
  await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: false });
  await send('Page.navigate', { url: site + '?' + page.toString().replace('film=&', 'film&') });
  const film = await until('the film\'s scenes to be built', async () => JSON.parse(await evaluate('window.film ? JSON.stringify({ ...window.film, frame: undefined }) : ""') || 'null'));
  if (film.error) throw new Error(film.error);
  const renderer = await evaluate(`(() => { const gl = document.createElement('canvas').getContext('webgl2'); const e = gl && gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown'; })()`);
  console.log(`film   ${film.about}`);
  console.log(`film   ${film.count} frames of ${film.width}x${film.height} at ${film.fps} fps${scale > 1 ? `, each view drawn at ${scale} times that` : ''}, on ${renderer}`);

  if (!preview) {
    // the frames go to ffmpeg as pictures: H.264 for any player, its colours marked as the web's (BT.709)
    ffmpeg = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(film.fps), '-c:v', 'png', '-i', '-',
      '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', crf, '-tune', 'film',
      '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-movflags', '+faststart', output], { stdio: ['pipe', 'inherit', 'inherit'] });
    ffmpeg.on('error', e => problems.push('ffmpeg: ' + e.message));
  }
  const began = Date.now();
  let said = began;
  for (let i = film.first; i < film.count; i++) {
    const draw = preview ? i >= 0 && i % preview === 0 : true;
    const length = await evaluate(`window.film.frame(${i}, ${draw})`);
    if (problems.length) throw new Error(problems[0]);
    if (i < 0 || !length) continue;
    // in pieces of a megabyte: a frame whose base64 was a little over 4.18 million characters, asked for whole, never
    // came back, with Chrome idle (where it was dropped was not traced: src/film.ts, piece)
    let text = '';
    for (let at = 0; at < length; at += PIECE) text += await evaluate(`window.film.piece(${at}, ${at + PIECE})`);
    const png = Buffer.from(text, 'base64');
    if (preview) writeFileSync(join(dirname(output), `frame-${String(i).padStart(5, '0')}.png`), png);
    else if (!ffmpeg.stdin.write(png)) await new Promise(r => ffmpeg.stdin.once('drain', r));
    if (Date.now() - said > 5000 || i === film.count - 1) {
      said = Date.now();
      const s = (said - began) / 1000, left = s / (i - film.first + 1) * (film.count - 1 - i);
      console.log(`frame  ${i + 1} of ${film.count} · ${clock(s)} so far · ${clock(left)} to go`);
    }
  }
  if (ffmpeg) {
    ffmpeg.stdin.end();
    const exit = await new Promise(r => ffmpeg.on('close', r));
    if (exit !== 0) throw new Error(`ffmpeg ended with ${exit}`);
    console.log(`ok     ${output} · ${(statSync(output).size / 1e6).toFixed(1)} MB · ${(film.count / film.fps).toFixed(1)} s, made in ${clock((Date.now() - began) / 1000)}`);
  } else console.log(`ok     every ${preview}th frame in ${dirname(output)}`);
} catch (e) { console.error('FAIL   ' + e.message); for (const p of [...new Set(problems)].slice(1)) console.error('FAIL   ' + p); code = 1; ffmpeg?.kill(); }
finally { await stop(); }
process.exit(code);
