// Loads the built site in headless Chrome, at the path it has on the web, and fails on any error:
// a script error, a console error, an error of the graphics card, a file that did not load, or a file asked for outside
// the site's path.
// The bare address opens on the menu: it drives the first choice with Enter, then the keys and a gamepad, then
// chooses the Moon and a course under a dome in the menu with the keys, and changes the stage ten times to see that
// what a stage holds on the graphics card is freed. Then a rally, driven by the autopilot from just before each
// stage's finish (?at): its tyres, its service and its result. Then the cockpit and a look behind, and a replay: a run
// from just before the finish, shown again with V, through its cameras, stopped, jumped back and left. With
// --ghost-shot, a ghost too: a small driver in the page drives a short stage of the driver's own with a made-up
// gamepad to a best time, and the next run has that run's car beside it (some minutes; it is not run without the
// option). Then it loads the page with ?check, which runs one whole race by
// the autopilot, and says how far that race is from the one in the reference, which Node recorded.
//
//   npm run build && node tools/smoke.mjs [--shot out/smoke.png] [--query auto=0.9] [--wait 12000] [--size 390x844]
//                                         [--service-shot out/service.png] [--split-shot out/split.png]
//                                         [--setup-shot out/setup.png] [--own-shot out/own.png]
//                                         [--replay-shot out/replay.png] [--ghost-shot out/ghost.png]
//
// --query is what the page is loaded with, --wait is how long it runs before the picture is taken, and --size the
// window's (1280x720 if not given).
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
const [width, height] = (arg('--size') || '1280x720').split('x').map(Number), serviceShot = arg('--service-shot'), splitShot = arg('--split-shot'), setupShot = arg('--setup-shot'), landShot = arg('--land-shot'), ownShot = arg('--own-shot'), replayShot = arg('--replay-shot'), ghostShot = arg('--ghost-shot');
if (!existsSync(join(root, 'dist', 'index.html'))) { console.error('there is no dist/: run `npm run build` first'); process.exit(2); }

const sleep = ms => new Promise(r => setTimeout(r, ms));
const port = 4300 + Math.floor(Math.random() * 500), debugPort = port + 1000, site = `http://127.0.0.1:${port}${base}`;
const server = spawn(process.execPath, [join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' });
const chrome = spawn(process.env.CHROME || 'google-chrome', ['--headless=new', '--no-sandbox', '--hide-scrollbars', '--mute-audio', '--no-first-run',
  '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl',
  '--user-data-dir=' + mkdtempSync(join(tmpdir(), 'ht-')), '--remote-debugging-port=' + debugPort, `--window-size=${width},${height}`, 'about:blank'], { stdio: 'ignore' });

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
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: site + (query ? '?' + query : '') });
  await until('the first frame', () => evaluate('document.documentElement.dataset.state === "running"'));
  const key = (type, code, vk) => send('Input.dispatchKeyEvent', { type, code, key: code, windowsVirtualKeyCode: vk });
  const press = async (code, vk) => { await key('rawKeyDown', code, vk); await key('keyUp', code, vk); };
  const VK = { Enter: 13, Escape: 27, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, KeyF: 70 };
  const keysIn = async (...codes) => { for (const c of codes) await press(c, VK[c]); };
  // the menu as the page shows it: whether it is open, its rows, the row the keys are on, and its lines
  const menu = () => evaluate(`JSON.stringify((() => { const m = document.querySelector('#menu'), rows = [...m.querySelectorAll('.row')];
    return { open: !m.hidden, focus: rows.findIndex(r => r.classList.contains('focus')), about: m.querySelector('.about')?.textContent, why: m.querySelector('.why')?.textContent,
      rows: rows.map(r => ({ label: r.firstChild.textContent, on: [...r.querySelectorAll('button[aria-pressed=true]')].map(b => b.textContent), off: [...r.querySelectorAll('button[aria-disabled=true]')].map(b => b.textContent), n: r.querySelectorAll('button').length })) }; })())`).then(JSON.parse);
  const row = (m, label) => m.rows.find(r => r.label === label);
  const text = id => evaluate(`document.querySelector('#${id}').textContent`);
  if (!query) {
    // a bare address opens on the menu, on its first row, with the first stage chosen; Enter drives it
    const first = await menu();
    if (!first.open || first.rows.length !== 13 || first.focus !== 0 || !/^NORTH CUT · /.test(first.about)) problems.push('the bare address does not open on the menu as it should: ' + JSON.stringify(first));
    console.log(`menu   open on the bare address: ${first.rows.map(r => r.label + ' ' + r.n).join(', ')}; "${first.about}"`);
    await keysIn('Enter');
    await until('Enter to drive', async () => !(await menu()).open, 20);
  }
  // the keys drive the car: hold the throttle from before GO until the car moves
  if (!query) {
    const cell = label => evaluate(`[...document.querySelectorAll('#race div')].find(d => d.firstChild.textContent === '${label}')?.lastChild.textContent`);
    await key('rawKeyDown', 'ArrowUp', 38);
    try { await until('the car to move under the throttle key', async () => +(await cell('km/h')) > 8, 400); console.log('keys   the throttle key drives the car: ' + await cell('km/h') + ' km/h at ' + await cell('time')); }
    finally { await key('keyUp', 'ArrowUp', 38); }
    await key('rawKeyDown', 'KeyR', 82); await key('keyUp', 'KeyR', 82);
    const said = await until('R to put the car back on the road', async () => { const m = await cell(''); return /\+5 s/.test(m) && m; }, 40);
    console.log('keys   R: "' + said + '"');
    // P pauses: the clock stops and says so; P again goes on; paused, Enter starts the stage again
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
  // the menu, with the keys: Esc opens it; the Moon, where only the electric car runs and the weather and the hours are
  // Earth's; then a course under a dome on the Moon, where the air is Earth's and every car is offered; the address
  // follows each choice
  if (!query) {
    await keysIn('Escape');
    const opened = await until('Esc to open the menu', async () => { const m = await menu(); return m.open && m; }, 20);
    if (await evaluate(`getComputedStyle(document.querySelector('#race')).display`) !== 'none') problems.push('the race\'s numbers show under the menu');
    await keysIn('ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowRight', 'ArrowDown', 'ArrowDown');
    const moon = await menu();
    if (moon.focus !== 7 || row(moon, 'world').on[0] !== 'Moon' || row(moon, 'car').on[0] !== 'Electric' || row(moon, 'car').off.length !== 3 || !/oxygen/.test(moon.why)
      || row(moon, 'weather').off.length !== 3 || row(moon, 'hour').off.length !== 0 || !/^Moon/.test(await text('env'))) problems.push('the Moon in the menu is not as it should be: ' + JSON.stringify(moon));
    await keysIn('Enter');
    const world = await until('the Moon after Enter', async () => { const t = !(await menu()).open && await text('env'); return /^Moon gravity/.test(t) && t; }, 100);
    const address = await evaluate('location.search'), status = await text('status');
    if (address !== '?world=moon' || !/only the electric car runs here/.test(status)) problems.push('on the Moon the address or the panel is not as it should be: ' + address + ' ' + status);
    console.log(`menu   Esc opened it on "${opened.rows[opened.focus].label}"; the Moon: "${world}", in the ${row(moon, 'car').on[0]} car, ${row(moon, 'car').off.join(', ')} struck: "${moon.why}"; the address ${address}`);
    await keysIn('Escape', 'ArrowDown', 'ArrowRight', 'Enter');
    const dome = await until('the dome after Enter', async () => { const t = !(await menu()).open && await text('env'); return /under a dome/.test(t) && t; }, 100);
    await keysIn('Escape');
    const domeMenu = await until('Esc to open the menu again', async () => { const m = await menu(); return m.open && m; }, 20);
    if (!/^Moon · under a dome gravity 1\.62 m\/s² · air 1\.2 kg\/m³ · 20 °C$/.test(dome) || row(domeMenu, 'car').off.length || row(domeMenu, 'car').n !== 4 || !/^CRATER RING · .* under a dome/.test(domeMenu.about))
      problems.push('under a dome on the Moon the air or the cars are not as they should be: ' + dome + ' ' + JSON.stringify(domeMenu));
    console.log('dome   "' + dome + '": every car is offered; the address ' + await evaluate('location.search'));
    // Esc goes back to the run as it was, paused
    await keysIn('Escape');
    await until('Esc to go back, paused', async () => !(await menu()).open && /^Paused/.test(await evaluate(`[...document.querySelectorAll('#race div')].find(d => d.firstChild.textContent === '')?.lastChild.textContent`)), 20);
    // the two courses under a dome, five times each: what the graphics card holds is the same on the same course
    const memory = () => evaluate('JSON.stringify(window.hairpin.memory())');
    await sleep(500);
    const held = await memory();
    for (let i = 0; i < 10; i++) {
      await keysIn('Escape', 'ArrowDown', 'ArrowRight', 'Enter');
      const name = i % 2 ? 'CRATER RING' : 'BASALT YARD';
      await until(name + ' after Enter', async () => !(await menu()).open && (await text('status')).includes(name), 100);
    }
    await sleep(500);
    const after = await memory();
    if (after !== held) problems.push('after ten changes of stage the graphics card holds ' + after + ', not ' + held);
    console.log('memory ten changes of stage, and the graphics card holds what it held: ' + after);
    // the setup: from the menu's last row, its own screen; stiffer springs, then back to the menu and drive
    await keysIn('Escape', 'ArrowUp', 'ArrowRight');
    const setup = await until('the setup\'s screen', async () => { const m = await menu(); return m.open && m.rows[0]?.label === 'ride height' && m; }, 20);
    await keysIn('ArrowDown', 'ArrowRight');
    const stiff = await menu();
    if (setup.rows.map(r => r.label).join() !== 'ride height,springs,front brakes,differentials,gearing' || setup.rows.some(r => r.n !== 5 || (r.label === 'front brakes' ? !/^\d+%$/.test(r.on[0]) : r.on[0] !== 'As built')) || row(stiff, 'springs').on[0] !== 'Stiff' || !/stiffer|Stiffer/.test(stiff.why))
      problems.push('the setup\'s screen is not as it should be: ' + JSON.stringify(stiff));
    if (setupShot) { mkdirSync(dirname(setupShot), { recursive: true }); writeFileSync(setupShot, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); }
    await keysIn('Escape');
    const back = await menu();
    if (back.rows[back.focus]?.label !== 'setup' || row(back, 'setup').on[0] !== 'Own') problems.push('back from the setup, the menu is not on its own setup: ' + JSON.stringify(back));
    await keysIn('Enter');
    await until('the run with the setup', async () => !(await menu()).open && /springs=1/.test(await evaluate('location.search')), 100);
    console.log(`setup  ${setup.rows.map(r => r.label).join(', ')}; springs ${row(stiff, 'springs').on[0]}: "${stiff.why}"; the address ${await evaluate('location.search')}`);
  }
  // a rally, from the address, each stage driven by the autopilot from 10 m before its finish: the tyres for the first
  // loop, two stages, the service, the tyres for the second, two stages and the result, all with the keys
  if (!query) {
    await send('Page.navigate', { url: site + '?rally=forest-hills&auto=0.9&at=99999' });
    const tyres = await until('the rally\'s first tyres', async () => { const m = await menu(); return m.open && m.rows[0]?.label === 'tyres' && m; }, 100);
    if (row(tyres, 'tyres').on[0] !== 'Gravel' || row(tyres, 'spares').on[0] !== 'One' || !/^FOREST AND HILLS · loop 1 of 2$/.test(tyres.about)) problems.push('the rally\'s first screen is not as it should be: ' + JSON.stringify(tyres));
    const message = () => evaluate(`[...document.querySelectorAll('#race div')].find(d => d.firstChild.textContent === '')?.lastChild.textContent`);
    const stage = async (n, next) => {
      await until(`stage ${n} to start`, async () => !(await menu()).open && (await text('status')).includes(`stage ${n} of 4`), 100);
      await until(`stage ${n} to finish: "${next}"`, async () => (await message()) === next, 400);
      await keysIn('Enter');
    };
    await keysIn('ArrowDown', 'ArrowRight', 'Enter');      // two spares
    await stage(1, 'Enter: the next stage · V: see it again');
    await stage(2, 'Enter: to service · V: see it again');
    const service = await until('the service', async () => { const m = await menu(); return m.open && /^Service/.test(m.about) && m; }, 100);
    await keysIn('Enter');
    const second = await until('the second loop\'s tyres', async () => { const m = await menu(); return m.open && /loop 2 of 2/.test(m.about) && m; }, 40);
    await keysIn('ArrowRight', 'Enter');      // tarmac
    await stage(3, 'Enter: the next stage · V: see it again');
    await stage(4, 'Enter: the result · V: see it again');
    const result = await until('the result', async () => { const m = await menu(); return m.open && m.rows.length === 0 && m; }, 100);
    const lines = await evaluate(`[...document.querySelectorAll('#menu .line')].map(l => l.textContent).join(' | ')`);
    // the stages' times, and the standings: the driver and the seven rivals, each with a time or out
    if (!/^FOREST AND HILLS · \d\d:\d\d\.\d · \d\w\w of 8$/.test(result.about) || lines.split(' | ').length !== 12 || lines.split(' | ').filter(l => / · (\d\d:\d\d\.\d|out)/.test(l) && /^[–\d] · /.test(l)).length !== 8) problems.push('the rally\'s result is not as it should be: ' + result.about + ' ' + lines);
    console.log(`rally  ${tyres.about}, two spares; service: "${service.about}"; ${second.about}, tarmac; the result: "${result.about}": ${lines}`);
  }
  // a rally driven with the keys from 10 m before each finish: before GO a flat, which F mends with the spare; a damper
  // broken on the first stage that the second still has, and that the service repairs in 8 of its 30 minutes
  if (!query) {
    await send('Page.navigate', { url: site + '?rally=forest-hills&at=99999' });
    await until('the rally\'s first tyres', async () => { const m = await menu(); return m.open && m.rows[0]?.label === 'tyres'; }, 100);
    await keysIn('Enter');
    const car = expr => evaluate(`(() => { const c = window.hairpin.car(); return ${expr}; })()`);
    const message = () => evaluate(`[...document.querySelectorAll('#race div')].find(d => d.firstChild.textContent === '')?.lastChild.textContent`);
    const toFinish = async next => {
      await key('rawKeyDown', 'ArrowUp', 38);
      try { await until(`the finish: "${next}"`, async () => (await message()) === next, 400); } finally { await key('keyUp', 'ArrowUp', 38); }
    };
    await until('stage 1 to start', async () => !(await menu()).open && (await text('status')).includes('stage 1 of 4'), 100);
    await car('c.parts.flat[2] = 1');
    await keysIn('KeyF');
    const fitted = await until('F to fit the spare', async () => { const m = await message(); return /^Spare fitted/.test(m) && m; }, 20);
    if (await car('c.parts.flat[2]') !== 0 || !/no spare/.test(await text('status'))) problems.push('F did not fit the spare: ' + await text('status'));
    await car('c.parts.damper[0] = 0.5');
    await toFinish('Enter: the next stage · V: see it again');
    await keysIn('Enter');
    await until('stage 2 to start', async () => (await text('status')).includes('stage 2 of 4'), 100);
    const carried = await car('c.parts.damper[0]');
    if (carried !== 0.5) problems.push('the second stage\'s car has not the damper the first broke: ' + carried);
    await toFinish('Enter: to service · V: see it again');
    await keysIn('Enter');
    await until('the service', async () => { const m = await menu(); return m.open && /^Service/.test(m.about); }, 100);
    await keysIn('ArrowRight');
    const service = await menu();
    if (service.rows[0]?.label !== 'front left damper' || service.rows[0].on[0] !== 'Repair · 8 min' || service.about !== 'Service · 8 of 30 min') problems.push('the service is not as it should be: ' + JSON.stringify(service));
    if (serviceShot) { mkdirSync(dirname(serviceShot), { recursive: true }); writeFileSync(serviceShot, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); }
    await keysIn('Enter', 'Enter');
    await until('stage 3 to start', async () => (await text('status')).includes('stage 3 of 4'), 100);
    const repaired = await car('c.parts.damper[0]');
    if (repaired !== 0) problems.push('the service did not repair the damper: ' + repaired);
    // the first split, from just before it: the time, the place among the rivals and the gap to the one ahead or behind
    await send('Page.navigate', { url: site + '?auto=0.9&at=2120' });
    const said = () => evaluate(`[...document.querySelectorAll('#race div')].find(d => d.firstChild.textContent === '')?.lastChild.textContent`);
    const split = await until('the first split', async () => { const m = await said(); return /^Split 1/.test(m ?? '') && m; }, 600);
    if (!/^Split 1 · \d\d:\d\d\.\d · \d\w\w, \d+\.\d s (behind|ahead of) [A-Z]\. [A-Z]+$/.test(split)) problems.push('the split does not say the place and the gap: ' + split);
    if (splitShot) { mkdirSync(dirname(splitShot), { recursive: true }); writeFileSync(splitShot, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); }
    console.log(`split  "${split}"`);
    // a stage the other way, from the address: its name, and the menu's way row on Reverse
    await send('Page.navigate', { url: site + '?reverse&auto=0.9' });
    await until('the stage the other way', async () => (await text('status')).startsWith('NORTH CUT REVERSE · 6.4 km'), 100);
    await keysIn('Escape');
    const way = await until('the menu on the other way', async () => { const m = await menu(); return m.open && m; }, 20);
    if (row(way, 'way').on[0] !== 'Reverse' || !/^NORTH CUT REVERSE/.test(way.about)) problems.push('the way is not in the menu: ' + JSON.stringify(way));
    console.log(`way    "${way.about}"`);
    // the stage of a day, from the address, and the menu's stage row offers today's
    await send('Page.navigate', { url: site + '?day=2026-12-08&auto=0.9' });
    const daily = await until('the stage of the day', async () => { const t = await text('status'); return / · the stage of 2026-12-08 · /.test(t) && t; }, 100);
    await keysIn('Escape');
    const dayMenu = await until('the menu on the stage of the day', async () => { const m = await menu(); return m.open && m; }, 20);
    if (row(dayMenu, 'stage').on.length !== 1 || row(dayMenu, 'stage').n !== 7 || !dayMenu.about.includes('the stage of 2026-12-08')) problems.push('the stage of the day is not in the menu: ' + JSON.stringify(dayMenu));
    console.log(`day    "${daily.split(' · the autopilot')[0]}"; the stage row: ${row(dayMenu, 'stage').on[0]} of ${row(dayMenu, 'stage').n}`);
    // a course on a landform, on its own world: the Moon's crater rim, current in the stage row
    await send('Page.navigate', { url: site + '?world=moon&land=crater-rim&auto=0.9' });
    await until('the crater rim', async () => (await text('status')).includes('CRATER RIM · 5.2 km of regolith'), 100);
    await keysIn('Escape');
    const rimMenu = await until('the menu on the crater rim', async () => { const m = await menu(); return m.open && m; }, 20);
    if (row(rimMenu, 'stage').on[0] !== 'CRATER RIM') problems.push('the crater rim is not in the menu: ' + JSON.stringify(rimMenu));
    console.log(`land   the stage row on the Moon: ${row(rimMenu, 'stage').on[0]} of ${row(rimMenu, 'stage').n}`);
    if (landShot) { mkdirSync(dirname(landShot), { recursive: true }); writeFileSync(landShot, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); }
    // what the driver makes, from the address: a stage, a world and a build of the driver's own; the menu's rows are on
    // them; then the stage's screen with the keys: a longer stage, back to the menu and drive
    await send('Page.navigate', { url: site + '?track=tarmac&km=3&corners=2&gravity=5&air=2&temperature=250&mass=1.2&power=1.5&car=electric&auto=0.9' });
    await until('the stage of the driver\'s own', async () => (await text('status')).startsWith('OWN STAGE · 3 km of tarmac'), 100);
    const ownEnv = await text('env');
    await keysIn('Escape');
    const ownMenu = await until('the menu on the own stage', async () => { const m = await menu(); return m.open && m; }, 20);
    if (ownEnv !== 'Earth · changed gravity 5 m/s² · air 2.4 kg/m³ · −23 °C' || row(ownMenu, 'track').on[0] !== 'Own' || row(ownMenu, 'planet').on[0] !== 'Own' || row(ownMenu, 'build').on[0] !== 'Own'
      || row(ownMenu, 'stage').on.length || row(ownMenu, 'weather').off.length !== 3 || !/^OWN STAGE · 3 km of tarmac/.test(ownMenu.about)) problems.push('the driver\'s own stage, world and build are not as they should be: ' + ownEnv + ' ' + JSON.stringify(ownMenu));
    await keysIn('ArrowDown', 'ArrowDown', 'ArrowRight');
    const track = await until('the own stage\'s screen', async () => { const m = await menu(); return m.open && m.rows[0]?.label === 'surface' && m; }, 20);
    await keysIn('ArrowDown', 'ArrowRight');
    const longer = await menu();
    if (track.rows.map(r => r.label).join() !== 'surface,length,layout,corners,width,hills,crests,in the road,trees' || track.rows.map(r => r.on[0]).join() !== 'Tarmac,3 km,1,Tightest,Ordinary,Rolling,Some,Nothing more,Forest'
      || row(longer, 'length').on[0] !== '4 km' || !/^A stage of your own · OWN STAGE · 4 km of tarmac/.test(longer.about)) problems.push('the own stage\'s screen is not as it should be: ' + JSON.stringify(longer));
    if (ownShot) { mkdirSync(dirname(ownShot), { recursive: true }); writeFileSync(ownShot, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); }
    await keysIn('Escape');
    const fromTrack = await menu();
    if (fromTrack.rows[fromTrack.focus]?.label !== 'track' || row(fromTrack, 'track').on[0] !== 'Own') problems.push('back from the own stage\'s screen, the menu is not on its track row: ' + JSON.stringify(fromTrack));
    // the planet's and the build's screens: each opens from its row with →, on what the address set
    await keysIn('ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowRight');
    const planet = await until('the planet\'s screen', async () => { const m = await menu(); return m.open && m.rows[0]?.label === 'gravity' && m; }, 20);
    if (ownShot) writeFileSync(ownShot.replace(/(\.\w+)$/, '-planet$1'), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    await keysIn('Escape', 'ArrowDown', 'ArrowDown', 'ArrowRight');
    const build = await until('the build\'s screen', async () => { const m = await menu(); return m.open && m.rows[0]?.label === 'mass' && m; }, 20);
    if (ownShot) writeFileSync(ownShot.replace(/(\.\w+)$/, '-build$1'), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    if (planet.rows.map(r => r.on[0]).join() !== '5,×2,−23 °C' || build.rows.map(r => r.on[0]).join() !== '120%,150%,Standard') problems.push('the planet\'s or the build\'s screen is not as it should be: ' + JSON.stringify(planet) + JSON.stringify(build));
    await keysIn('Escape', 'Enter');
    await until('the longer own stage', async () => !(await menu()).open && (await text('status')).startsWith('OWN STAGE · 4 km of tarmac'), 100);
    const ownAddress = await evaluate('location.search');
    if (ownAddress !== '?auto=0.9&car=electric&track=tarmac&km=4&corners=2&gravity=5&air=2&temperature=250&mass=1.2&power=1.5') problems.push('the address of the driver\'s own things is not as it should be: ' + ownAddress);
    console.log(`own    "${ownEnv}"; "${longer.about}"; ${track.rows.map(r => r.label).join(', ')}; gravity ${planet.rows[0].on[0]}, air ${planet.rows[1].on[0]}, temperature ${planet.rows[2]?.on[0]}; ${build.rows.map(r => r.label + ' ' + r.on[0]).join(', ')}; the address ${ownAddress}`);
    console.log(`rally  with the keys: "${fitted}"; the damper broken on stage 1 is on stage 2's car (${carried}); the service: ${service.rows.map(r => r.label).join(', ')}, "${service.about}"; on stage 3 it is repaired`);
  }
  if (!query) {
    const cell = label => evaluate(`[...document.querySelectorAll('#race div')].find(d => d.firstChild.textContent === '${label}')?.lastChild.textContent`);
    const picture = async file => { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); };
    const replay = async () => JSON.parse(await evaluate('JSON.stringify(window.hairpin.replay())'));
    // the driver's seat, looking behind: the cabin is drawn with no error of the graphics card
    await send('Page.navigate', { url: site + '?stage=3&camera=cockpit&look=180&auto=0.9&at=99999' });
    // a replay: the autopilot from 10 m before the finish to the result, then V
    const done = await until('the result of a run from just before the finish', async () => { const m = await cell(''); return /V: see it again/.test(m) && m; }, 400);
    if (await replay()) problems.push('a replay is shown before V');
    await press('KeyV', 86);
    const first = await until('V to show the run again', async () => { const r = await replay(); return r && /^Replay · trackside · 1×/.test(await cell('')) && r; }, 40);
    const said = await cell('');
    await until('the replay to go on', async () => (await replay()).tick > first.tick + 30, 200);
    if (replayShot) await picture(replayShot);      // from beside the road
    if (await evaluate(`document.querySelector('#race').classList.contains('replay')`) !== true) problems.push('the readout does not put away what a replay does not keep');
    const cameras = [];
    for (let i = 0; i < 4; i++) { await press('KeyC', 67); cameras.push((await until('C in a replay', async () => { const m = /^Replay · (\w+) ·/.exec(await cell('')); return m && m[1] !== cameras.at(-1) && (i || m[1] !== 'trackside') && m[1]; }, 40))); if (i === 1 && replayShot) await picture(replayShot.replace(/(\.\w+)$/, '-cockpit$1')); }
    if (cameras.join() !== 'chase,cockpit,bonnet,trackside') problems.push('C in a replay does not go through its cameras: ' + cameras.join());
    await press('ArrowUp', 38);
    await until('↑ to speed the replay up', async () => /· 2×/.test(await cell('')), 40);
    await press('Space', 32);
    const held = await until('Space to stop the replay', async () => { const r = await replay(); return r.stopped && r; }, 40);
    await sleep(600);
    if ((await replay()).tick !== held.tick) problems.push('a stopped replay went on');
    await press('ArrowLeft', 37);
    const back = await replay();
    if (!(back.tick < held.tick) && held.tick > 0) problems.push(`← did not take the replay back: tick ${held.tick}, then ${back.tick}`);
    await press('Space', 32);
    const end = await until('the replay to reach its end and stop there', async () => { const r = await replay(); return r.stopped && r.tick === r.last && r; }, 400);
    await press('Escape', 27);
    await until('Esc to leave the replay, back to the result\'s line', async () => !(await replay()) && await cell('') === done, 40);
    await press('KeyV', 86); await until('V again', replay, 40);
    await press('Enter', 13);
    const again = await until('Enter in a replay to drive again', async () => { const t = await cell('time'); return !(await replay()) && /^(ready|\d)$/.test(t) && t; }, 40);
    console.log(`replay "${done}"; V: "${said.slice(0, 40)}…", ${end.last + 1} ticks kept; C: ${cameras.join(', ')}; stopped, taken back, run to its end, left with Esc; Enter drives again: "${again}"`);
    if (ghostShot) {
      // a ghost: a best time needs a driver who is not the autopilot, so a small one in the page steers a made-up gamepad
      // at the road ahead and holds 15 m/s, on the shortest stage of the driver's own; the run after it has the ghost
      await send('Page.navigate', { url: site + '?track=tarmac&km=1.5&corners=-2&hills=-1&crests=-1&trees=2' });
      await until('the stage for the ghost', async () => (await text('status')).startsWith('OWN STAGE · 1.5 km of tarmac'), 100);
      await evaluate(`(() => { const pad = { connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
        navigator.getGamepads = () => [pad]; window.__speed = 15;
        setInterval(() => { const c = window.hairpin.car(), st = c.st, ds = st.length / (st.n - 1), i = Math.min(st.n - 1, Math.round(c.s / ds) + 6);
          const dx = st.px[i] - c.pos[0], dz = st.pz[i] - c.pos[2], turn = Math.atan2(c.fwd[0] * dz - c.fwd[2] * dx, c.fwd[0] * dx + c.fwd[2] * dz);
          pad.axes[0] = Math.max(-1, Math.min(1, turn * 2.5)); pad.buttons[7] = { pressed: c.speed < window.__speed, value: c.speed < window.__speed ? 1 : 0 }; }, 30); })()`);
      if (await evaluate('window.hairpin.ghost()')) problems.push('there is a ghost before any best time');
      const best = await until('a best time by the driver in the page', async () => { const m = await cell(''); return /V: see it again/.test(m) && await cell('time'); }, 6000);
      await evaluate('window.__speed = 9');
      await press('Enter', 13);
      await until('the run after the best time, with its ghost', async () => /^(ready|\d)$/.test(await cell('time')) && await evaluate('window.hairpin.ghost()'), 40);
      const kept = await evaluate(`Object.keys(localStorage).filter(k => k.startsWith('hairpin-theory/ghost/')).map(k => k.split('/').slice(0, 3).join('/') + ' ' + localStorage.getItem(k).length).join(', ')`);
      // the slower driver falls behind the ghost: 7 s into the run it is some 40 m ahead
      await until('the ghost to pull ahead', async () => /^00:0[7-9]/.test(await cell('time')), 400);
      await picture(ghostShot);
      // the next visit has it too: the page loaded again reads the ghost from the store
      await send('Page.navigate', { url: site + '?track=tarmac&km=1.5&corners=-2&hills=-1&crests=-1&trees=2' });
      await until('the stage again', async () => (await text('status')).startsWith('OWN STAGE · 1.5 km of tarmac') && /^(ready|\d)$/.test(await cell('time')), 100);
      const next = await evaluate('window.hairpin.ghost()'), bestNext = await cell('best');
      if (!next || bestNext !== best) problems.push(`the page loaded again does not have the best time and its ghost: best ${bestNext}, not ${best}; ghost ${next}`);
      console.log(`ghost  a best time of ${best} by a driver with a gamepad; the next run has its ghost (${kept}), and so has the page loaded again; picture in ${ghostShot}`);
    }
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
