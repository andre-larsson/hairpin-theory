// Loads the built site in headless Chrome, at the path it has on the web, and fails on any error:
// a script error, a console error, a file that did not load, or a file asked for outside the site's path.
//
//   npm run build && node tools/smoke.mjs [--shot out/smoke.png]
//
// Needs google-chrome on the path, or CHROME=<binary>. No dependencies: it speaks the DevTools protocol.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { base } = (await import('../vite.config.ts')).default;
const args = process.argv.slice(2), shot = args.includes('--shot') ? args[args.indexOf('--shot') + 1] : '';
if (!existsSync(join(root, 'dist', 'index.html'))) { console.error('there is no dist/: run `npm run build` first'); process.exit(2); }

const sleep = ms => new Promise(r => setTimeout(r, ms));
const port = 4300 + Math.floor(Math.random() * 500), debugPort = port + 1000, site = `http://127.0.0.1:${port}${base}`;
const server = spawn(process.execPath, [join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' });
const chrome = spawn(process.env.CHROME || 'google-chrome', ['--headless=new', '--no-sandbox', '--hide-scrollbars', '--mute-audio', '--no-first-run',
  '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl',
  '--user-data-dir=' + mkdtempSync(join(tmpdir(), 'ht-')), '--remote-debugging-port=' + debugPort, '--window-size=1280,720', 'about:blank'], { stdio: 'ignore' });

const problems = [], loaded = [];
let ws, id = 0, code = 0;
const pending = new Map();
const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
const evaluate = async expression => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
async function until(what, ok, tries = 100) {
  for (let i = 0; i < tries; i++) { try { const v = await ok(); if (v) return v; } catch (e) { /* not yet */ } await sleep(150); }
  throw new Error('timed out: ' + what);
}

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
    else if (m.method === 'Log.entryAdded' && p.entry.level === 'error') problems.push('page error: ' + p.entry.text + ' ' + (p.entry.url || ''));
    else if (m.method === 'Network.loadingFailed' && !p.canceled) problems.push('did not load: ' + p.errorText);
    else if (m.method === 'Network.responseReceived' && /^https?:/.test(p.response.url)) {
      const url = p.response.url, path = url.replace(/^https?:\/\/[^/]+/, '');
      loaded.push(p.response.status + ' ' + path);
      if (p.response.status >= 400) problems.push(p.response.status + ' for ' + path);
      if (!url.startsWith(site)) problems.push('asked for a file outside ' + base + ': ' + url);
    }
  };
  await send('Runtime.enable'); await send('Log.enable'); await send('Network.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: site });
  await until('the first frame', () => evaluate('document.documentElement.dataset.state === "running"'));
  await sleep(500);
  if (!await evaluate('document.fonts.check(\'700 20px "Chakra Petch"\')')) problems.push('the typeface did not load');
  if (shot) { mkdirSync(dirname(shot), { recursive: true }); writeFileSync(shot, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); console.log('shot   ' + shot); }
  for (const l of loaded) console.log('loaded ' + l);
} catch (e) { problems.push(e.message); }
finally { try { ws && ws.close(); } catch (e) { /* closing */ } chrome.kill(); server.kill(); }

for (const p of [...new Set(problems)]) { console.error('FAIL   ' + p); code = 1; }
if (!code) console.log('ok     ' + site + ' runs with no errors');
process.exit(code);
