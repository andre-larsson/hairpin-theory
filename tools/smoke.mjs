// Loads the built site in headless Chrome, at the path it has on the web, and fails on any error:
// a script error, a console error, an error of the graphics card, a file that did not load, or a file asked for outside
// the site's path.
// Then it loads the page with ?check, which runs one whole race by the autopilot, and says how far that race is
// from the one in the reference, which Node recorded.
//
//   npm run build && node tools/smoke.mjs [--shot out/smoke.png] [--query auto=0.9] [--wait 12000]
//
// --query is what the page is loaded with, and --wait is how long it runs before the picture is taken.
//
// Needs google-chrome on the path, or CHROME=<binary>. No dependencies: it speaks the DevTools protocol.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { base } = (await import('../vite.config.ts')).default;
const args = process.argv.slice(2), arg = name => args.includes(name) ? args[args.indexOf(name) + 1] : '';
const shot = arg('--shot'), query = arg('--query'), wait = +arg('--wait') || 500;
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
// Every call to the page has a time limit: a page whose graphics card is stuck (a shader that does not link can do
// it in headless Chrome) answers nothing, and the smoke fails rather than waiting for ever.
const ANSWER = 60000;
const send = (method, params = {}) => new Promise((res, rej) => {
  const i = ++id, late = setTimeout(() => { pending.delete(i); rej(new Error(`the page did not answer ${method} in ${ANSWER / 1000} s: its graphics may be stuck`)); }, ANSWER);
  pending.set(i, { res: v => { clearTimeout(late); res(v); }, rej: e => { clearTimeout(late); rej(e); } });
  ws.send(JSON.stringify({ id: i, method, params }));
});
// stopped from outside (timeout, Ctrl-C): Chrome and the server go too
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { chrome.kill(); server.kill(); process.exit(130); });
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
    // the graphics card's errors come as warnings, and a draw that fails draws nothing
    else if (m.method === 'Log.entryAdded' && /WebGL|GL_INVALID/.test(p.entry.text)) problems.push('graphics error: ' + p.entry.text);
    else if (m.method === 'Runtime.consoleAPICalled' && p.type === 'warning' && /WebGL|GL_INVALID/.test(p.args.map(a => a.value ?? '').join(' '))) problems.push('graphics warning: ' + p.args.map(a => a.value ?? '').join(' '));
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
  await send('Page.navigate', { url: site + (query ? '?' + query : '') });
  await until('the first frame', () => evaluate('document.documentElement.dataset.state === "running"'));
  // the keys drive the car: hold the throttle from before GO until the car moves
  if (!query) {
    const cell = label => evaluate(`[...document.querySelectorAll('#race div')].find(d => d.firstChild.textContent === '${label}')?.lastChild.textContent`);
    const key = (type, code, vk) => send('Input.dispatchKeyEvent', { type, code, key: code, windowsVirtualKeyCode: vk });
    await key('rawKeyDown', 'ArrowUp', 38);
    try { await until('the car to move under the throttle key', async () => +(await cell('km/h')) > 8, 400); console.log('keys   the throttle key drives the car: ' + await cell('km/h') + ' km/h at ' + await cell('time')); }
    finally { await key('keyUp', 'ArrowUp', 38); }
    await key('rawKeyDown', 'KeyR', 82); await key('keyUp', 'KeyR', 82);
    const said = await until('R to put the car back on the road', async () => { const m = await cell(''); return /\+5 s/.test(m) && m; }, 40);
    console.log('keys   R: "' + said + '"');
    // P pauses: the clock stops and says so; P again goes on; paused, Enter starts the stage again
    const press = async (code, vk) => { await key('rawKeyDown', code, vk); await key('keyUp', code, vk); };
    await press('KeyP', 80);
    const held = await until('P to pause', async () => /^Paused/.test(await cell('')) && await cell('time'), 20);
    await sleep(1200);
    if (await cell('time') !== held) problems.push('the clock ran on while it was paused: ' + held + ', then ' + await cell('time'));
    await press('KeyP', 80);
    await until('P to go on', async () => await cell('time') !== held, 40);
    await press('KeyP', 80);
    await until('P to pause again', async () => /^Paused/.test(await cell('')), 20);
    await press('Enter', 13);
    const again = await until('Enter to start again', async () => { const t = await cell('time'); return /^(ready|\d)$/.test(t) && t; }, 20);
    console.log(`pause  P held the clock at ${held}; P went on; paused, Enter started again: "${again}"`);
    // a gamepad, made up in the page: the right trigger drives the car, and Start pauses
    await evaluate(`(() => { const b = () => Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), pad = { connected: true, axes: [0.3, 0, 0, 0], buttons: b() };
      pad.buttons[7] = { pressed: true, value: 1 }; window.__pad = pad; navigator.getGamepads = () => [pad]; })()`);
    await until('the car to move under the right trigger', async () => +(await cell('km/h')) > 8, 400);
    await evaluate(`window.__pad.buttons[9] = { pressed: true, value: 1 }`);
    await until('Start to pause', async () => /^Paused/.test(await cell('')), 20);
    console.log('pad    the right trigger drives the car: ' + await cell('km/h') + ' km/h; Start pauses');
    await evaluate(`navigator.getGamepads = () => []`);
  }
  await sleep(wait);
  if (!await evaluate('document.fonts.check(\'700 20px "Chakra Petch"\')')) problems.push('the typeface did not load');
  if (shot) { mkdirSync(dirname(shot), { recursive: true }); writeFileSync(shot, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); console.log('shot   ' + shot); }
  for (const l of loaded) console.log('loaded ' + l);
  // the links to the other stages, the courses under a dome, the worlds, the cars, the wing's settings, the weather and
  // the hours: each stays on the site, and the Moon's is the Moon
  if (!query) {
    const links = await evaluate(`[...document.querySelectorAll('#choose a')].map(a => [a.textContent, a.href])`);
    if (links.length !== 21) problems.push('the page has ' + links.length + ' links to other stages, domes, worlds, cars, wings, weathers and hours, not 21');
    // the row of the panel that a label names
    const row = label => `[...document.querySelectorAll('#choose p')].find(p => p.firstChild.textContent === '${label}')`;
    for (const [name, href] of links) if (!href.startsWith(site)) problems.push('the link to ' + name + ' leaves the site: ' + href);
    await evaluate(`[...document.querySelectorAll('#choose a')].find(a => a.textContent === 'Moon').click()`);
    const world = await until('the Moon after its link', async () => { const t = await evaluate(`document.documentElement.dataset.state === 'running' && document.querySelector('#env').textContent`); return /^Moon/.test(t) && t; }, 100);
    // no engine burns its fuel on the Moon: the electric car drives there, and the others are shown but not offered
    const cars = await evaluate(`JSON.stringify({ on: ${row('car')}.querySelector('b')?.textContent, off: [...${row('car')}.querySelectorAll('s')].map(s => s.textContent), status: document.querySelector('#status').textContent })`);
    const moonCars = JSON.parse(cars);
    if (moonCars.on !== 'Electric' || moonCars.off.length !== 3 || !/oxygen/.test(moonCars.status)) problems.push('on the Moon the cars are not as they should be: ' + cars);
    // the weather and the hours are Earth's: on the Moon they are shown but not offered
    const moonSky = await evaluate(`[${row('weather')}, ${row('hour')}].map(r => r.querySelectorAll('s').length).join()`);
    if (moonSky !== '2,2') problems.push('on the Moon the weather and the hours are offered: ' + moonSky);
    console.log('links  ' + links.map(l => l[0]).join(', ') + '; the Moon: "' + world + '", in the ' + moonCars.on + ' car');
    // under a dome on the Moon the air is Earth's, and every car is offered
    await evaluate(`[...document.querySelectorAll('#choose a')].find(a => a.textContent === 'CRATER RING').click()`);
    const dome = await until('the dome after its link', async () => { const t = await evaluate(`document.documentElement.dataset.state === 'running' && document.querySelector('#env').textContent`); return /under a dome/.test(t) && t; }, 100);
    const domeCars = JSON.parse(await evaluate(`JSON.stringify({ off: [...${row('car')}.querySelectorAll('s')].map(s => s.textContent), links: [...${row('car')}.querySelectorAll('a')].map(a => a.textContent), status: document.querySelector('#status').textContent })`));
    if (!/^Moon · under a dome gravity 1\.62 m\/s² · air 1\.2 kg\/m³$/.test(dome) || domeCars.off.length || domeCars.links.length !== 3 || !/under a dome/.test(domeCars.status)) problems.push('under a dome on the Moon the air or the cars are not as they should be: ' + dome + ' ' + JSON.stringify(domeCars));
    console.log('dome   "' + dome + '": every car is offered');
  }
  // the race, in this browser
  const reference = JSON.parse(readFileSync(join(root, 'test', 'fixtures', 'reference-earth.json'), 'utf8'));
  await send('Page.navigate', { url: site + '?check' });
  const got = JSON.parse(await until('the race in the browser', () => evaluate('document.documentElement.dataset.check'), 400));
  const want = reference.stages.find(s => s.id === got.stage).races.find(r => r.name === 'autopilot');
  const version = await send('Browser.getVersion');
  console.log(`race   ${got.stage} by the autopilot in ${version.product} (V8 ${version.jsVersion}): GO at tick ${got.goTick}, finish at ${got.finishTick}, result at ${got.doneTick}, time ${got.time}`);
  if (!got.done) problems.push('the race in the browser came to no result');
  // Another engine need not compute to the same last bit (see AGENTS.md, Determinism), so this measures and
  // reports. It fails only when the race is another race: a finish more than a second away.
  const ticks = ['goTick', 'finishTick', 'doneTick'].filter(k => got[k] !== want[k]).map(k => `${k} ${got[k]}, not ${want[k]}`);
  if (got.every !== want.checkpointEvery) problems.push('the page and the reference do not sample the race alike');
  // where the car is every ten seconds: tick, s, d and speed are columns 0, 11, 12 and 13 of a checkpoint
  const where = want.checkpoints.map(c => [c[0], c[11], c[12], c[13]]), n = Math.min(where.length, got.rows.length);
  let first = -1, far = 0, farAt = 0;
  for (let i = 0; i < n; i++) {
    if (first < 0 && JSON.stringify(where[i]) !== JSON.stringify(got.rows[i])) first = i;
    const d = Math.hypot(got.rows[i][1] - where[i][1], got.rows[i][2] - where[i][2]); if (d > far) { far = d; farAt = where[i][0]; }
  }
  if (first < 0 && !ticks.length && got.time === want.time) console.log(`race   the same as the reference to the last bit, at each of ${n} samples`);
  else console.log(`race   not the same bits as the reference (recorded by Node ${reference.source.node}, V8 ${reference.source.v8}): ${ticks.join('; ') || 'the same ticks'}; the first sample that differs is at tick ${first < 0 ? 'none' : where[first][0]}; at the samples the car is at most ${far.toExponential(2)} m from the reference, along and across the road (at tick ${farAt})`);
  if (Math.abs(got.finishTick - want.finishTick) > 60) problems.push(`the race in the browser is not the reference race: it finishes at tick ${got.finishTick}, not ${want.finishTick}`);
} catch (e) { problems.push(e.message); }
finally { try { ws && ws.close(); } catch (e) { /* closing */ } chrome.kill(); server.kill(); }

for (const p of [...new Set(problems)]) { console.error('FAIL   ' + p); code = 1; }
if (!code) console.log('ok     ' + site + ' runs with no errors');
process.exit(code);
