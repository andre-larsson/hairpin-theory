// A picture of the built site in headless Chrome, after some keys: for looking at a screen or a place.
//
//   npm run build && node tools/shot.mjs out/menu.png [--query world=mars] [--keys Escape,ArrowDown,ArrowRight]
//                                                     [--wait 800] [--size 1280x720] [--eval "document.title"]
//                                                     [--blur] [--busy 2000] [--do "…"]
//
// --cpu draws on the processor (SwiftShader) and not on the graphics card (tools/chrome.mjs); the `gl` line says which.
// --query is what the page is loaded with (none: the bare address, which opens on the menu), --keys are pressed one
// after the other once the first frame is drawn (a number among them waits that many ms), --wait is how long it runs
// after them, --do runs an expression in the page after the keys and before the wait (to put the car somewhere, say), and --eval prints what an expression gives in the page. --blur tells the page, after the keys, that its window is no
// longer the one in use; --busy prints the processor time that Chrome and its processes took over that many ms after
// the wait, and how many pictures the page drew (read it against another state, not as a figure). It prints the page's errors and fails on any.
// Needs google-chrome on the path, or CHROME=<binary>.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RENDERER, glFlags, onCpu, sayGl } from './chrome.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { base } = (await import('../vite.config.ts')).default;
const args = process.argv.slice(2), arg = name => args.includes(name) ? args[args.indexOf(name) + 1] : '';
const out = args[0] && !args[0].startsWith('--') ? args[0] : '', query = arg('--query'), wait = +arg('--wait') || 800, keys = (arg('--keys') || '').split(',').filter(Boolean), expression = arg('--eval'), act = arg('--do'), busy = +arg('--busy') || 0, blur = args.includes('--blur');
const [width, height] = (arg('--size') || '1280x720').split('x').map(Number), cpu = onCpu(args);
if (!out) { console.error('usage: node tools/shot.mjs out/picture.png [--query …] [--keys …] [--wait ms] [--size WxH] [--eval …]'); process.exit(2); }
if (!existsSync(join(root, 'dist', 'index.html'))) { console.error('there is no dist/: run `npm run build` first'); process.exit(2); }

const sleep = ms => new Promise(r => setTimeout(r, ms));
const port = 4800 + Math.floor(Math.random() * 500), debugPort = port + 1000, site = `http://127.0.0.1:${port}${base}`;
const server = spawn(process.execPath, [join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' });
const chrome = spawn(process.env.CHROME || 'google-chrome', ['--headless=new', '--no-sandbox', '--hide-scrollbars', '--mute-audio', '--no-first-run',
  ...glFlags(cpu),
  '--user-data-dir=' + mkdtempSync(join(tmpdir(), 'ht-')), '--remote-debugging-port=' + debugPort, `--window-size=${width},${height}`, 'about:blank'], { stdio: 'ignore' });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { chrome.kill(); server.kill(); process.exit(130); });

const problems = [], pending = new Map();
let ws, id = 0, code = 0;
const send = (method, params = {}) => new Promise((res, rej) => {
  const i = ++id, late = setTimeout(() => { pending.delete(i); rej(new Error(`the page did not answer ${method} in 60 s`)); }, 60000);
  pending.set(i, { res: v => { clearTimeout(late); res(v); }, rej: e => { clearTimeout(late); rej(e); } });
  ws.send(JSON.stringify({ id: i, method, params }));
});
const evaluate = async e => { const r = await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
async function until(what, ok, tries = 200) {
  for (let i = 0; i < tries; i++) { try { const v = await ok(); if (v) return v; } catch { /* not yet */ } await sleep(150); }
  throw new Error('timed out: ' + what);
}
const VK = { Enter: 13, Escape: 27, Space: 32, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 };
const vk = c => VK[c] ?? (/^Key[A-Z]$/.test(c) ? c.charCodeAt(3) : 0);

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
    else if (m.method === 'Log.entryAdded' && (p.entry.level === 'error' || /WebGL|GL_INVALID/.test(p.entry.text))) problems.push('page error: ' + p.entry.text + ' ' + (p.entry.url || ''));
  };
  await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: site + (query ? '?' + query : '') });
  sayGl(await until('the page', () => evaluate(RENDERER)), cpu);
  await until('the first frame', () => evaluate('document.documentElement.dataset.state === "running"'));
  for (const c of keys) {
    if (+c) { await sleep(+c); continue; }
    for (const type of ['rawKeyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, code: c, key: c, windowsVirtualKeyCode: vk(c) });
    await sleep(60);
  }
  // --blur: the window is no longer the one in use, as when the driver goes to another window
  if (blur) await evaluate('window.dispatchEvent(new Event("blur"))');
  if (act) await evaluate(act);
  await sleep(wait);
  if (busy) {
    // the main thread's time in tasks over `busy` ms, and the pictures drawn in it: what the page costs while it is so
    // the processor time of Chrome and every process under it (the pictures are drawn in another process than the
    // page's), from ps, as a share of one processor
    const cpu = () => {
      const rows = execFileSync('ps', ['-eo', 'pid=,ppid=,cputimes=']).toString().trim().split('\n').map(l => l.trim().split(/\s+/).map(Number));
      const under = new Set([chrome.pid]);
      for (let grew = true; grew;) { grew = false; for (const [pid, ppid] of rows) if (under.has(ppid) && !under.has(pid)) { under.add(pid); grew = true; } }
      return rows.filter(([pid]) => under.has(pid)).reduce((t, r) => t + r[2], 0);
    };
    const t0 = cpu(), d0 = await evaluate('window.hairpin?.draws?.() ?? 0'), from = Date.now();
    await sleep(busy);
    const share = (cpu() - t0) / ((Date.now() - from) / 1000), drawn = await evaluate('window.hairpin?.draws?.() ?? 0') - d0;
    console.log(`busy   ${(share * 100).toFixed(0)}% of a processor (to the second, by ps), ${drawn} pictures drawn in ${busy} ms`);
  }
  if (expression) console.log(await evaluate(expression));
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  console.log('shot   ' + out);
  if (problems.length) { for (const p of new Set(problems)) console.error('FAIL   ' + p); code = 1; }
} catch (e) { console.error('FAIL   ' + (e.message || e)); code = 1; }
chrome.kill(); server.kill();
process.exit(code);
