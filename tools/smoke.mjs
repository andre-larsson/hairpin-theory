// Loads the built site in headless Chrome, at the path it has on the web, and fails on any error:
// a script error, a console error, an error of the graphics card, a file that did not load, or a file asked for outside
// the site's path.
// The bare address opens on the menu's home, whose Time trial tile (its id is free) is the hub: the picture behind it follows the choice, the chart of the worlds chooses
// along it and Esc puts back what was, and Enter on START drives the first choice. Then the keys and a gamepad; the
// menu over the run (the pause), where RESUME goes on with it; the Moon, chosen on what is driven as the pause's Run
// setup opens it, and a course under a dome, chosen with the keys; the stage
// changed ten times to see that what a stage holds on the graphics card is freed; and the setup. It reads the menu
// from window.hairpin.menu() and the HUD from window.hairpin.hud(), as data. Then a rally, driven by the autopilot from just before each
// stage's finish (?at): its tyres, its service and its result. Then the cockpit and a look behind, and a replay: a run
// from just before the finish, shown again with V, through its cameras, stopped, jumped back and left. With
// --ghost-shot, a ghost too: a small driver in the page drives a short stage of the driver's own with a made-up
// gamepad to a best time, and the next run has that run's car beside it (some minutes; it is not run without the
// option). The testing mode (?debug), its key and the record as a table. Then a short film (?film: src/film.ts), three of its frames. Then it loads the page with ?check, which runs
// one whole race by the autopilot, and says how far that race is from the one in the reference, which Node recorded.
//
//   npm run build && node tools/smoke.mjs [--shot out/smoke.png] [--query auto=0.9] [--wait 12000] [--size 390x844]
//                                         [--service-shot out/service.png] [--split-shot out/split.png]
//                                         [--setup-shot out/setup.png] [--own-shot out/own.png]
//                                         [--replay-shot out/replay.png] [--result-shot out/result.png] [--ghost-shot out/ghost.png]
//                                         [--menu-shots out/menu]      (a folder: a picture of each screen it opens)
//
// --query is what the page is loaded with, --wait is how long it runs before the picture is taken, and --size the
// window's (1280x720 if not given). It draws on the graphics card, and with --cpu on the processor (SwiftShader, as it
// did until 2026-12-17; tools/chrome.mjs): the `gl` line says which.
//
// Needs google-chrome on the path, or CHROME=<binary>. No dependencies: it speaks the DevTools protocol.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RENDERER, glFlags, onCpu, sayGl } from './chrome.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { base } = (await import('../vite.config.ts')).default;
const args = process.argv.slice(2), arg = name => args.includes(name) ? args[args.indexOf(name) + 1] : '';
const shot = arg('--shot'), query = arg('--query'), wait = +arg('--wait') || 500, cpu = onCpu(args);
const [width, height] = (arg('--size') || '1280x720').split('x').map(Number), serviceShot = arg('--service-shot'), splitShot = arg('--split-shot'), setupShot = arg('--setup-shot'), landShot = arg('--land-shot'), ownShot = arg('--own-shot'), replayShot = arg('--replay-shot'), resultShot = arg('--result-shot'), ghostShot = arg('--ghost-shot'), menuShots = arg('--menu-shots');
if (!existsSync(join(root, 'dist', 'index.html'))) { console.error('there is no dist/: run `npm run build` first'); process.exit(2); }

const sleep = ms => new Promise(r => setTimeout(r, ms));
const port = 4300 + Math.floor(Math.random() * 500), debugPort = port + 1000, site = `http://127.0.0.1:${port}${base}`;
const server = spawn(process.execPath, [join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' });
const chrome = spawn(process.env.CHROME || 'google-chrome', ['--headless=new', '--no-sandbox', '--hide-scrollbars', '--mute-audio', '--no-first-run',
  ...glFlags(cpu),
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
  sayGl(await until('the page', () => evaluate(RENDERER)), cpu);
  await until('the first frame', () => evaluate('document.documentElement.dataset.state === "running"'));
  const key = (type, code, vk) => send('Input.dispatchKeyEvent', { type, code, key: code, windowsVirtualKeyCode: vk });
  const press = async (code, vk) => { await key('rawKeyDown', code, vk); await key('keyUp', code, vk); };
  const VK = { Enter: 13, Escape: 27, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, KeyF: 70 };
  const keysIn = async (...codes) => { for (const c of codes) await press(c, VK[c]); };
  // the screen that is open, as the page gives it (window.hairpin.menu, main.ts): null with none; its id, the id of the
  // row the keys are on, its rows, its card, the chart of the worlds and its foot
  const menu = () => evaluate('JSON.stringify(window.hairpin.menu())').then(JSON.parse);
  const row = (m, id) => m.rows.find(r => r.id === id);
  // the home's tiles, by the keys that go to each from its first
  const TILES = { drive: [], day: ['ArrowDown'], rally: ['ArrowDown', 'ArrowRight'], free: ['ArrowDown', 'ArrowDown'], practice: ['ArrowDown', 'ArrowDown', 'ArrowRight'], lab: ['ArrowDown', 'ArrowDown', 'ArrowDown'], school: ['ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowRight'], portals: ['ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown'], options: ['ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown'] };
  const OPTIONS = ['fov', 'shake', 'rumble'];
  /** Moves the keys to a row, by its id: down the open screen; and where the row is on another screen, there as a
   *  driver goes: from the home by its tiles (the options, or the time trial for what is driven), from the pause to the
   *  options or the home, and from the options or the assists back. */
  const focusOn = async id => {
    for (let i = 0; i < 60; i++) {
      const m = await menu();
      if (m?.focus === id) return m;
      const here = m?.rows.some(r => r.id === id);
      if (m?.id === 'first') await keysIn('ArrowDown', 'Enter');
      else if (m?.id === 'home') { await keysIn('ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowUp', ...TILES[here ? id : OPTIONS.includes(id) ? 'options' : 'free'], ...(here ? [] : ['Enter'])); if (here) return menu(); }
      else if (here && m.tiles) {
        // a grid of tiles (the stages): from its top left, along each line and down
        await keysIn(...Array(12).fill('ArrowUp'), 'ArrowLeft', 'ArrowLeft');
        for (let y = 0; y < 14; y++) {
          for (let x = 0; x < 3; x++) { const t = await menu(); if (t?.focus === id) return t; await keysIn('ArrowRight'); }
          await keysIn('ArrowLeft', 'ArrowLeft', 'ArrowDown');
        }
        break;
      }
      else if (here) await keysIn('ArrowDown');
      else if (m?.id === 'pause') { await focusOn(OPTIONS.includes(id) ? 'options' : 'home'); await keysIn('Enter'); }
      else if (m?.id === 'options' || m?.id === 'assists') await keysIn('Escape');
      else break;
    }
    throw new Error(`there is no row ${id} on the screen: ${JSON.stringify(await menu())}`);
  };
  /** Esc until no screen is open: from what is driven, through the home and the pause, whose Esc is Resume. */
  const toRun = async () => { for (let i = 0; i < 6 && await menu(); i++) await keysIn('Escape'); if (await menu()) throw new Error('Esc did not go back to the run: ' + JSON.stringify(await menu())); };
  const text = id => evaluate(`document.querySelector('#${id}').textContent`);
  // the HUD as the page last showed it (window.hairpin.hud, main.ts), as data, which a screen over it leaves as it was;
  // a field of it by its name: count (before GO), clock, speed, best, message
  const hud = () => evaluate('JSON.stringify(window.hairpin?.hud() ?? null)').then(JSON.parse);
  const cell = async name => (await hud())?.[name];
  // the aid the keys are on, on the panel that is up while the aids are set: "Traction · Low", and with a gamepad how it is set
  const aid = async () => { const h = await hud(), a = h?.aids?.find(x => x.on); return a ? `${a.label} · ${a.value}${h.device === 'pad' ? ' · ' + h.aidHint : ''}` : ''; };
  const picture = async file => { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); };
  /** With --menu-shots, a picture of the screen that is open, by its name. */
  const snap = async name => { if (menuShots) { await sleep(400); await picture(join(menuShots, name + '.png')); } };
  if (!query) {
    // a bare address opens on the menu's home, on the tile that drives the first stage; the time trial (Free drive until 2026-12-14) is what is driven,
    // on START, with the stage's route on the card
    // a first visit (nothing kept) opens on one tile that drives a sprint of the first stage; under it, the home
    const visit = await menu();
    if (visit?.id !== 'first' || visit.rows.map(r => r.id).join() !== 'drive,menu' || visit.focus !== 'drive' || visit.running || !/SPRINT|NORTH CUT/.test(row(visit, 'drive').value) || !/sprint/i.test(row(visit, 'drive').tag)) problems.push('a first visit does not open as it should: ' + JSON.stringify(visit));
    await snap('first');
    await keysIn('ArrowDown', 'Enter');
    const home = await until('the home from a first visit', async () => { const m = await menu(); return m?.id === 'home' && m; }, 20);
    if (home?.id !== 'home' || home.rows.map(r => r.id).join() !== 'drive,day,rally,free,practice,lab,school,portals,options' || home.focus !== 'drive' || home.running || row(home, 'drive').value !== 'NORTH CUT' || !/^Earth · 6\.4 km of gravel/.test(row(home, 'drive').detail) || !/driv/i.test(home.footer))
      problems.push('the bare address does not open on the home as it should: ' + JSON.stringify(home));
    await snap('home');
    await focusOn('free'); await keysIn('Enter');
    const first = await until('the time trial', async () => { const m = await menu(); return m?.id === 'hub' && m; }, 20);
    // (a row only where there is something to choose, and the whole choice at the foot only of the screens under this one: since 2026-12-14)
    if (first.rows.map(r => r.id).join() !== 'start,world,stage,car,setup,assists,weather,hour' || first.rows.some(r => r.off) || first.focus !== 'start' || first.running || first.title !== 'Time trial' || first.card.title !== 'NORTH CUT' || first.footer || !first.card.route)
      problems.push('the time trial does not open as it should: ' + JSON.stringify(first));
    console.log(`menu   open on the bare address: ${home.rows.map(r => r.label + (r.value ? ' ' + r.value : '')).join(', ')}; time trial: ${first.rows.map(r => r.label + (r.value ? ' ' + r.value : '')).join(', ')}; the home's foot "${home.footer}"`);
    await snap('hub');
    // with no run behind the menu the picture follows the choice: the Moon on the world row, and nothing starts
    await focusOn('world'); await keysIn('ArrowRight');
    const shown = await until('the picture to follow the choice to the Moon', async () => { const t = await text('env'); return /^Moon gravity/.test(t) && t; }, 60), under = await menu();
    if (under?.id !== 'hub' || under.running || row(under, 'world').value !== 'Moon' || await evaluate('location.search')) problems.push('the picture of a choice started a run or changed the address: ' + JSON.stringify(under));
    // the chart of the worlds: ← → choose along it, the card says the world's facts once, and Esc puts back what was
    await keysIn('Enter');
    const chart = await until('the chart of the worlds', async () => { const m = await menu(); return m?.id === 'map' && m; }, 20);
    await keysIn('ArrowRight');
    const mars = await menu(), labels = mars.card.facts.map(f => f.label);
    if (chart.chart?.focus !== 'moon' || mars.chart?.focus !== 'mars' || mars.chart.chosen !== 'mars' || labels.join() !== 'Distance,Gravity,Air,By day,Cars' || mars.card.lines.length < 2 || !/^MARS$/i.test(mars.card.title)) problems.push('the chart of the worlds is not as it should be: ' + JSON.stringify(mars));
    await snap('map');
    // a click on the custom world as the chart draws it puts the keys on it (it is the Moon as it is until something of it is set); a second opens its screen;
    // Esc there is the chart again
    const click = () => evaluate(`document.querySelector('#menu .chart [data-id="custom"]').dispatchEvent(new MouseEvent('click', { bubbles: true }))`);
    await click();
    await until('a click on the chart\'s custom world', async () => { const m = await menu(); return m?.id === 'map' && m.chart.focus === 'custom'; }, 20);
    await click();
    await until('a second click on the chart\'s custom world', async () => (await menu())?.id === 'custom', 20);
    await keysIn('Escape');
    await until('Esc back to the chart', async () => (await menu())?.id === 'map', 20);
    await keysIn('Escape');
    const put = await menu();
    if (put?.id !== 'hub' || put.focus !== 'world' || row(put, 'world').value !== 'Moon') problems.push('Esc on the chart did not put the world back: ' + JSON.stringify(put));
    await keysIn('ArrowLeft');
    await until('the picture to follow the choice back to Earth', async () => /^Earth gravity/.test(await text('env')), 60);
    console.log(`menu   the picture follows the choice: "${shown}" with nothing started; the chart on ${mars.card.title}: ${labels.join(', ')}; Esc put the Moon back`);
    await focusOn('start'); await keysIn('Enter');
    await until('Enter to drive', async () => !(await menu()), 20);
  }
  // the keys drive the car: hold the throttle from before GO until the car moves
  if (!query) {
    await key('rawKeyDown', 'ArrowUp', 38);
    try { await until('the car to move under the throttle key', async () => +(await cell('speed')) > 8, 800); console.log('keys   the throttle key drives the car: ' + await cell('speed') + ' km/h at ' + await cell('clock')); }
    finally { await key('keyUp', 'ArrowUp', 38); }
    if ((await hud()).brief) problems.push('the brief is up while the car is driven');
    await key('rawKeyDown', 'KeyR', 82); await key('keyUp', 'KeyR', 82);
    const said = await until('R to put the car back on the road', async () => { const m = await cell('message'); return /\+10 s/.test(m) && m; }, 40);
    console.log('keys   R: "' + said + '"');
    // P pauses: the clock stops and says so; P again goes on; paused, Enter starts the stage again
    await press('KeyP', 80);
    const held = await until('P to pause', async () => /^Paused/.test(await cell('message')) && await cell('clock'), 20);
    await sleep(600);
    // paused, the picture is not drawn again: the scene drawn at the display's rate kept the processor busy
    const drawsHeld = await evaluate('window.hairpin.draws()');
    await sleep(600);
    const drawsThen = await evaluate('window.hairpin.draws()');
    if (drawsThen !== drawsHeld) problems.push(`paused, the picture was drawn ${drawsThen - drawsHeld} more times in 0.6 s`);
    if (await cell('clock') !== held) problems.push('the clock ran on while it was paused: ' + held + ', then ' + await cell('clock'));
    await press('KeyP', 80);
    await until('P to go on', async () => await cell('clock') !== held, 40);
    await press('KeyP', 80);
    await until('P to pause again', async () => /^Paused/.test(await cell('message')), 20);
    await press('Enter', 13);
    const again = await until('Enter to start again', async () => { const t = await cell('count'); return /^(ready|\d)$/.test(t) && t; }, 20);
    console.log(`pause  P held the clock at ${held}; P went on; paused, Enter started again: "${again}"`);
    // a gamepad, made up in the page: the right trigger drives the car, and Start pauses
    await evaluate(`(() => { const b = () => Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), pad = { connected: true, axes: [0.3, 0, 0, 0], buttons: b() };
      pad.buttons[7] = { pressed: true, value: 1 }; window.__pad = pad; navigator.getGamepads = () => [pad]; })()`);
    // the countdown first, which at headless Chrome's frame or so a second takes most of a minute (on 2026-12-12 it
    // took 57 s, and a budget of 400 tries for both was missed by a frame's cost in the HUD)
    await until('GO after the restart', async () => (await cell('count')) === 'go' || +(await cell('speed')) > 0, 800);
    await until('the car to move under the right trigger', async () => +(await cell('speed')) > 8, 400);
    // the gamepad's motors: the ground under the tyres buzzes while it drives; paused, nothing is asked of them
    const buzz = await evaluate('window.hairpin.rumble()');
    if (!(buzz.weak > 0 && buzz.weak <= 1 && buzz.strong >= 0)) problems.push('a gamepad drives and its motors are not asked for the ground: ' + JSON.stringify(buzz));
    // the aids from the d-pad while it drives: ▾ goes to the traction control, ◂ sets it a level down, ▸ back
    // a button is held until the line under the picture changes (headless Chrome's frames are slow, and a car driven
    // off the road by a held stick says other things in between), then let go
    const dpad = async (n, what, ok) => {
      const was = await aid();
      await evaluate(`window.__pad.buttons[${n}] = { pressed: true, value: 1 }`);
      const m = await until(what, async () => { const t = await aid(); return t !== was && ok.test(t) && t; }, 80);
      await evaluate(`window.__pad.buttons[${n}] = { pressed: false, value: 0 }`); await sleep(400);
      return m;
    };
    // (it goes on from the aid that was last set, round the four)
    let onAid = '';
    for (let i = 0; i < 4 && !/^Traction · /.test(onAid); i++) onAid = await dpad(13, 'the d-pad down to go to an aid', / · ◂ ▸ level · ▴ ▾ aid$/);
    if (!/^Traction · Standard · /.test(onAid)) problems.push('the d-pad did not come to the traction control: ' + onAid);
    const lowAid = await dpad(14, 'the d-pad left to set it lower', /^Traction · Low/);
    await dpad(15, 'the d-pad right to set it back', /^Traction · Standard/);
    console.log(`pad    the d-pad while driving: "${onAid}", then "${lowAid}", and back`);
    await evaluate(`window.__pad.buttons[9] = { pressed: true, value: 1 }`);
    await until('Start to pause', async () => /^Paused/.test(await cell('message')), 20);
    // a gamepad drives: the brief is up, and the HUD names its buttons, not the keys
    const padHud = await hud();
    if (padHud.device !== 'pad' || !padHud.brief || !/^Paused · Start: go on/.test(padHud.message)) problems.push('paused with a gamepad, the HUD does not name its buttons: ' + JSON.stringify(padHud));
    const rest = await evaluate('window.hairpin.rumble()');
    if (rest.weak || rest.strong) problems.push('paused, the gamepad still rumbles: ' + JSON.stringify(rest));
    console.log('pad    the right trigger drives the car: ' + await cell('speed') + ' km/h; Start pauses: "' + padHud.message + '"');
    await evaluate(`navigator.getGamepads = () => []`);
  }
  await sleep(wait);
  if (!await evaluate('document.fonts.check(\'700 20px "Chakra Petch"\')')) problems.push('the typeface did not load');
  if (shot) { mkdirSync(dirname(shot), { recursive: true }); writeFileSync(shot, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); console.log('shot   ' + shot); }
  for (const l of loaded) console.log('loaded ' + l);
  // the menu over a run, with the keys: Esc opens it on RESUME, which goes on with the same race; then the Moon,
  // where only the electric car runs; then a course under a dome on the Moon, where the air is Earth's and every car
  // is offered; the address follows each choice that is driven
  if (!query) {
    const place = () => evaluate('(() => { const c = window.hairpin.car(); return Math.hypot(c.pos[0], c.pos[2]); })()');
    await keysIn('Escape');
    const clock = () => cell('clock');
    const opened = await until('Esc to open the menu', menu, 20), stood = await place(), read = await clock();
    await evaluate('void (window.__car = window.hairpin.car())');
    if (opened.id !== 'pause' || opened.focus !== 'resume' || !opened.running || opened.rows.map(r => r.id).join() !== 'resume,restart,change,assists,options,home') problems.push('the menu over a run is not the pause, on RESUME: ' + JSON.stringify(opened));
    if (await evaluate(`getComputedStyle(document.querySelector('#hud')).display`) !== 'none') problems.push('the race\'s numbers show under the menu');
    await keysIn('Enter');
    await until('RESUME to close the menu', async () => !(await menu()), 20);
    // the same race: the car is the one that was behind the menu, and its clock goes on from where it stood
    const went = await until('the clock to go on after RESUME', async () => { const c = await clock(); return /^\d\d:\d\d\.\d$/.test(c) && c > read && c; }, 60);
    if (!/^\d\d:\d\d\.\d$/.test(read) || !await evaluate('window.__car === window.hairpin.car()')) problems.push(`RESUME started another race: the clock was at ${read}, then ${went}`);
    if (Math.abs(await place() - stood) > 30) problems.push('RESUME did not go on with the race that was behind the menu: the car is ' + (await place()) + ' m from the middle, not ' + stood);
    // Restart stage on the pause: the menu closes, the stage is at its start again, counting down, and then its clock
    // runs from nothing (it is not left paused)
    await keysIn('Escape'); await until('Esc to open the menu', menu, 20);
    await focusOn('restart'); await keysIn('Enter');
    const counting = await until('Restart to start the stage again', async () => { const t = !(await menu()) && await cell('count'); return /^(ready|\d)$/.test(t) && t; }, 20);
    if (await evaluate('window.__car === window.hairpin.car()')) problems.push('Restart went on with the car that was behind the menu');
    const fresh = await until('the clock to run after Restart', async () => { const c = await clock(); return /^00:0\d\.\d$/.test(c) && c > '00:00.0' && c; }, 500);      // headless Chrome counts down slowly
    if (fresh >= went) problems.push(`Restart did not start the clock again: ${fresh} after ${went}`);
    console.log(`pause  Restart stage: "${counting}", then the clock at ${fresh} (it was at ${went})`);
    // the aids while driving: 2 steps the traction control a level up, which is said under the picture and kept; three
    // more go round by Off and Low to Standard again
    await press('Digit2', 50);
    const said = await until('2 to set the traction control', async () => { const m = await aid(); return /^Traction · /.test(m) && m; }, 40);
    const keptAid = JSON.parse(await evaluate(`localStorage.getItem('hairpin-theory/prefs')`))?.tc;
    const round = [];
    for (let i = 0; i < 3; i++) { await press('Digit2', 50); round.push(await until('2 again', async () => { const m = await aid(); return /^Traction · /.test(m) && m !== (round.at(-1) ?? said) && m; }, 40)); }
    if (said !== 'Traction · High' || keptAid !== 3 || round.join() !== 'Traction · Off,Traction · Low,Traction · Standard' || JSON.parse(await evaluate(`localStorage.getItem('hairpin-theory/prefs')`))?.tc !== 2) problems.push(`the aids while driving are not as they should be: "${said}", kept ${keptAid}, then ${round.join()}`);
    // 4 set the anti-lag until 2026-12-14; it is the setup's now (AP of docs/PLAN.md), and 4 says so and changes nothing
    const lagWas = await evaluate('JSON.stringify(window.hairpin.race().opt)');
    await press('Digit4', 52);
    const lag = await until('4 for the anti-lag', async () => { const m = await cell('message'); return /anti-lag/i.test(m ?? '') && m; }, 40);
    if (lag !== 'The anti-lag is set in the setup.' || await evaluate('JSON.stringify(window.hairpin.race().opt)') !== lagWas) problems.push(`4 while driving is not as it should be: "${lag}"`);
    console.log(`aids   driving, 2: "${said}", then ${round.join(', ')}; 4: "${lag}"`);
    // the cameras' field of view and shake, the options' rows, over the run: → → makes the view 2° wider, and the
    // mouse pressed on its slider a quarter of the way along and dragged to three quarters 10° wider, which the
    // picture behind the menu takes at once (the run is still, so the chase camera's speed is too), and ← makes the
    // shake 75%; the page keeps both, and the choice and the address stay as they were (the page loaded again has
    // them: below)
    await keysIn('Escape'); await until('Esc to open the menu', menu, 20);
    const search = await evaluate('location.search'), foot = (await menu()).footer, fov = await evaluate('window.hairpin.fov()');
    await focusOn('fov'); await keysIn('ArrowRight'); await keysIn('ArrowRight');
    await until('→ → on the field of view', async () => (await menu())?.rows.find(r => r.id === 'fov')?.value === '62°', 20);
    const track = await evaluate(`(() => { const r = document.querySelector('#menu .gauge.slider').getBoundingClientRect(); return { x: r.left, y: r.top + r.height / 2, w: r.width }; })()`);
    const mouse = (type, share, buttons) => send('Input.dispatchMouseEvent', { type, x: track.x + share * track.w, y: track.y, button: 'left', buttons, clickCount: 1 });
    await mouse('mousePressed', 0.25, 1);
    await until('the slider pressed a quarter of the way along', async () => (await menu())?.rows.find(r => r.id === 'fov')?.value === '50°', 20);
    for (const share of [0.4, 0.6, 0.75]) await mouse('mouseMoved', share, 1);
    await mouse('mouseReleased', 0.75, 0);
    await until('the slider dragged to three quarters', async () => (await menu())?.rows.find(r => r.id === 'fov')?.value === '70°', 20);
    const wider = await until('the picture behind the menu 10° wider', async () => { const f = await evaluate('window.hairpin.fov()'); return f === fov + 10 && f; }, 20);
    await focusOn('shake'); await keysIn('ArrowLeft');
    const shaken = await until('← on the camera\'s shake', async () => { const m = await menu(); return m?.rows.find(r => r.id === 'shake')?.value === '75%' && m; }, 20);
    await snap('options');
    const kept = await evaluate(`localStorage.getItem('hairpin-theory/prefs')`);
    if (kept !== '{"fov":10,"shake":0.75,"adapt":3,"rumble":1,"abs":2,"tc":2,"steer":2,"damage":0,"voice":1,"sounds":1,"duck":0.5,"calls":0,"v":3}' || shaken.footer !== foot || await evaluate('location.search') !== search) problems.push(`the cameras' settings are not kept apart from the choice: ${kept}; "${shaken.footer}"`);
    console.log(`camera the field of view set to 62° with → →, then to ${shaken.rows.find(r => r.id === 'fov').value} on its slider with the mouse over the run (the picture from ${fov}° to ${wider}° high), the shake to ${shaken.rows.find(r => r.id === 'shake').value}, kept as ${kept}; the choice as it was`);
    // the driver's aids, over the run: the traction control off, which the car behind the menu has at once, and
    // which is said on the hub; then back to Standard, which gives the step nothing
    await focusOn('assists'); await keysIn('Enter');
    const aidRows = await until('the assists', async () => { const m = await menu(); return m?.id === 'assists' && m; }, 20);
    if (aidRows.rows.map(r => r.id).join() !== 'abs,tc,steer,damage,done' || aidRows.rows[3].value !== 'Realistic' || aidRows.rows.slice(0, 3).some(r => r.value !== 'Standard' || r.gauge?.at !== 2)) problems.push('the assists are not as they should be: ' + JSON.stringify(aidRows));
    await focusOn('tc'); await keysIn('ArrowLeft', 'ArrowLeft');
    await until('the traction control off', async () => (await menu())?.rows.find(r => r.id === 'tc')?.value === 'Off', 20);
    const given = await evaluate('JSON.stringify(window.hairpin.race().opt)');
    if (given !== '{"aids":true,"auto":true,"wind":true,"tc":0,"antilag":true}') problems.push('the car behind the menu does not have the traction control off: ' + given);
    await keysIn('Escape');
    const onHub = await until('the pause', async () => { const m = await menu(); return m?.id === 'pause' && m.rows.find(r => r.id === 'assists')?.value; }, 20);
    if (onHub !== 'TC Off') problems.push('the pause does not say which aid is off: ' + onHub);
    // (the anti-lag of the turbo is the setup's since 2026-12-14, on as the car is built: the step is given it, and
    // the wind since 2026-12-22)
    await keysIn('Enter'); await focusOn('tc'); await keysIn('ArrowRight', 'ArrowRight', 'Escape');
    await until('the pause', async () => (await menu())?.id === 'pause', 20);
    const standard = await evaluate('JSON.stringify(window.hairpin.race().opt)');
    if (standard !== '{"aids":true,"auto":true,"wind":true,"antilag":true}') problems.push('at Standard, with the anti-lag on, the step is given other than that: ' + standard);
    console.log(`aids   ${aidRows.rows.slice(0, 3).map(r => r.label).join(', ')}; the traction control off over the run: the step given ${given}, the pause "${onHub}"; back at Standard: ${standard}`);
    // a sprint: Length on the Stage screen; the footer and the stage's row say its name and its length; put back
    // (since 2026-12-18 on shelves: the Stage screen has them, and Enter on one opens its stages)
    await focusOn('stage'); await keysIn('Enter');
    const shelves = await until('the shelves', async () => { const m = await menu(); return m?.id === 'stage' && m; }, 20);
    if (shelves.rows.map(r => r.id).join() !== 'shelf:here,shelf:dome,shelf:away,own,shelf:test' || shelves.focus !== 'shelf:here' || row(shelves, 'shelf:here').value !== 'Earth' || row(shelves, 'shelf:here').tag !== 'NORTH CUT')
      problems.push('the shelves of stages are not as they should be: ' + JSON.stringify(shelves));
    await snap('shelves');
    await keysIn('Enter');
    await until('the stages made for Earth', async () => { const m = await menu(); return m?.id === 'shelf' && m.title === 'Earth' && m; }, 20);
    await focusOn('length'); await keysIn('Enter');      // over the stages' tiles, small: Enter changes it
    const sprint = await until('Length at Sprint', async () => { const m = await menu(); return m?.rows.find(r => r.id === 'length')?.value === 'Sprint' && m; }, 20);
    if (!/NORTH CUT SPRINT · 2\.2 km/.test(sprint.footer) || !/^2\.2 km/.test(sprint.rows.find(r => r.id === 'course:north-cut').detail)) problems.push('the sprint is not as it should be: ' + JSON.stringify(sprint));
    console.log('sprint "' + sprint.footer + '"');
    await keysIn('ArrowRight', 'Escape', 'Escape');
    await until('the hub', async () => (await menu())?.id === 'hub', 20);
    await toRun();
    // a choice with a run behind the menu changes nothing in the picture until it is driven; it is made on what is
    // driven, opened from the pause by Run setup (since 2026-12-18) on its Car row, and START drives it from the start
    await evaluate('void (window.__car = window.hairpin.car())');
    await keysIn('Escape'); await until('Esc to open the menu', menu, 20);
    await focusOn('change'); await keysIn('Enter');
    const setupOver = await until('Run setup to open what is driven', async () => { const m = await menu(); return m?.id === 'hub' && m; }, 20);
    if (setupOver.focus !== 'car' || !setupOver.running || !setupOver.keys.includes('Esc back')) problems.push('Run setup did not open what is driven over the run, on its Car row: ' + JSON.stringify(setupOver));
    await focusOn('world'); await keysIn('ArrowRight');
    await focusOn('car'); await keysIn('Enter');
    // (the cars that cannot run there are left out, and the card says why: since 2026-12-14; until then three struck rows; since 2026-12-15 the fan car is listed with the electric car)
    const moon = await until('the cars on the Moon', async () => { const m = await menu(); return m?.id === 'car' && m; }, 20);
    if (moon.focus !== 'car:electric' || moon.rows.length !== 3 || moon.rows.some(r => r.off) || !/oxygen/.test(moon.card.note) || !/^MOON · /.test(moon.footer) || !/^Earth/.test(await text('env'))) problems.push('the Moon in the menu is not as it should be: ' + JSON.stringify(moon));
    await snap('car');
    await keysIn('Enter'); await focusOn('start'); await keysIn('Enter');
    const world = await until('the Moon after Enter', async () => { const t = !(await menu()) && await text('env'); return /^Moon gravity/.test(t) && t; }, 100);
    const moonCount = await until('the Moon\'s run to count down', async () => { const t = await cell('count'); return /^(ready|\d|go)$/.test(t) && t; }, 100);
    if (await evaluate('window.__car === window.hairpin.car()')) problems.push('START on Run setup went on with the car that was behind the menu');
    const address = await evaluate('location.search'), status = await text('status');
    // (a stage made for the world left goes to the new world's own, since 2026-12-18: NORTH CUT on Earth to CRATER RIM)
    if (address !== '?world=moon&land=crater-rim' || !/only the electric car, the fan car and the Moon rover run here/.test(status)) problems.push('on the Moon the address or the panel is not as it should be: ' + address + ' ' + status);
    console.log(`menu   Esc opened it on "${opened.focus}", which went on with the run; Run setup opened what is driven on "${setupOver.focus}"; the Moon: "${world}" ("${moonCount}"), in the ${row(moon, moon.focus).label} car, with the fan car and the Moon rover the three listed: "${moon.card.note}"; the address ${address}`);
    // a stage from its shelf: it is chosen as the keys move, Enter keeps it, and START drives it
    const choose = async (shelf, id) => {
      await keysIn('Escape'); await until('Esc to open the menu', menu, 20);
      await focusOn('stage'); await keysIn('Enter'); await focusOn(shelf); await keysIn('Enter'); await focusOn(id); await keysIn('Enter'); await focusOn('start'); await keysIn('Enter');
    };
    await choose('shelf:dome', 'course:crater-ring');
    const dome = await until('the dome after Enter', async () => { const t = !(await menu()) && await text('env'); return /under a dome/.test(t) && t; }, 100);
    await keysIn('Escape');
    await until('Esc to open the menu again', menu, 20);
    await focusOn('car'); await keysIn('Enter');
    const domeMenu = await until('the cars under the dome', async () => { const m = await menu(); return m?.id === 'car' && m; }, 20);
    if (!/^Moon · under a dome gravity 1\.62 m\/s² · air 1\.2 kg\/m³ · 20 °C$/.test(dome) || domeMenu.rows.length !== 6 || domeMenu.rows.some(r => r.off) || !/CRATER RING · .* under a dome/.test(domeMenu.footer))
      problems.push('under a dome on the Moon the air or the cars are not as they should be: ' + dome + ' ' + JSON.stringify(domeMenu));
    console.log('dome   "' + dome + '": every car is offered; the address ' + await evaluate('location.search'));
    // Esc goes up to the pause, and there it is Resume (AS of docs/PLAN.md: until 2026-12-14 it left the run paused)
    const drawnBefore = await evaluate('window.hairpin.draws()');
    await toRun();
    // (two frames drawn after it: headless Chrome draws slowly, and what the card holds is read after them)
    await until('Esc up to the pause and Resume', async () => !(await menu()) && !/^Paused/.test(await cell('message') ?? '') && await evaluate('window.hairpin.draws()') >= drawnBefore + 2, 100);
    // the two courses under a dome, five times each: what the graphics card holds is the same on the same course
    const memory = () => evaluate('JSON.stringify(window.hairpin.memory())');
    await sleep(500);
    const held = await memory();
    for (let i = 0; i < 10; i++) {
      await choose('shelf:dome', i % 2 ? 'course:crater-ring' : 'course:basalt-yard');
      const name = i % 2 ? 'CRATER RING' : 'BASALT YARD';
      await until(name + ' after Enter', async () => !(await menu()) && (await text('status')).includes(name), 100);
    }
    // what the card holds once the stage has been drawn: at headless Chrome's frame or so a second, 500 ms after the
    // last change it could still hold the 3 geometries of before the first frame (2026-12-12)
    const drawn = await evaluate('window.hairpin.draws()');
    await until('the stage drawn', async () => await evaluate('window.hairpin.draws()') >= drawn + 2, 100);
    const after = await memory();
    if (after !== held) problems.push('after ten changes of stage the graphics card holds ' + after + ', not ' + held);
    console.log('memory ten changes of stage, and the graphics card holds what it held: ' + after);
    // the setup: its own screen, on the preset that is recommended; stiffer springs make it the driver's own; then back
    // to the hub and drive
    await keysIn('Escape'); await until('Esc to open the menu', menu, 20);
    await focusOn('setup'); await keysIn('Enter');
    const setup = await until('the setup\'s screen', async () => { const m = await menu(); return m?.id === 'setup' && m; }, 20);
    await focusOn('tune:springs'); await keysIn('ArrowRight');
    const stiff = await menu(), tunes = setup.rows.filter(r => r.id.startsWith('tune:'));
    // (the four-wheel-drive car under the dome: its turbo's anti-lag is a row of the setup since 2026-12-14)
    if (setup.rows.map(r => r.id).join() !== 'preset,gravity,wing,tune:ride,tune:springs,tune:brakes,tune:diff,tune:gearing,antilag,done' || tunes.some(r => r.gauge?.steps !== 5 || (r.id === 'tune:brakes' ? !/^\d+%$/.test(r.value) : r.value !== 'Stock'))
      || !/^Recommended for the Moon$/.test(row(setup, 'preset').value) || row(stiff, 'preset').value !== 'Your own' || row(stiff, 'tune:springs').value !== 'Stiff' || !/stiffer|Stiffer/.test(stiff.card.note))
      problems.push('the setup\'s screen is not as it should be: ' + JSON.stringify(stiff));
    // its preview: the car's figures beside the rows, stock on the recommendation under the dome, and the springs
    // stiffer by a step, 15%, marked, with nothing else (src/game/preview.ts)
    const figureOf = (m, label) => m.preview?.table.find(t => t[0] === label);
    const springsWas = parseFloat(figureOf(setup, 'Springs, front')?.[1] ?? ''), springsNow = parseFloat(figureOf(stiff, 'Springs, front')?.[1] ?? '');
    if (setup.preview?.title !== 'The car' || setup.preview.marked.length || !(Math.abs(springsNow / springsWas - 1.15) < 0.01) || stiff.preview.marked.join() !== 'Springs, front,Springs, rear,Dampers, front' || !/^\+/.test(figureOf(stiff, 'Springs, front')[2]))
      problems.push('the setup\'s preview is not as it should be: ' + JSON.stringify([setup.preview, stiff.preview]));
    if (setupShot) await picture(setupShot);
    await snap('setup');
    await keysIn('Escape');
    const back = await menu();
    if (back.id !== 'hub' || back.focus !== 'setup' || row(back, 'setup').value !== 'Your own') problems.push('back from the setup, the hub is not on its own setup: ' + JSON.stringify(back));
    await focusOn('start'); await keysIn('Enter');
    await until('the run with the setup', async () => !(await menu()) && /springs=1/.test(await evaluate('location.search')), 100);
    console.log(`setup  ${setup.rows.map(r => r.label).join(', ')}; springs ${row(stiff, 'tune:springs').value}: "${stiff.card.note}"; the preview's springs ${figureOf(setup, 'Springs, front')?.[1]} to ${figureOf(stiff, 'Springs, front')?.slice(1).join(' ')}; the address ${await evaluate('location.search')}`);
  }
  // a rally, from the address, each stage driven by the autopilot from 10 m before its finish: the tyres for the first
  // loop, two stages, the service, the tyres for the second, two stages and the result, all with the keys
  if (!query) {
    await send('Page.navigate', { url: site + '?rally=round-the-clock&auto=0.9&at=99999' });
    const tyres = await until('the rally\'s first tyres', async () => { const m = await menu(); return m?.id === 'tyres' && m; }, 100);
    if (tyres.focus !== 'start' || row(tyres, 'tyres')?.value !== 'Gravel' || row(tyres, 'spares')?.value !== 'One' || !/^round the clock$/i.test(tyres.card.title) || tyres.card.sub !== 'Section 1 of 2') problems.push('the rally\'s first screen is not as it should be: ' + JSON.stringify(tyres));
    const message = () => cell('message');
    const stage = async (n, next) => {
      await until(`stage ${n} to start`, async () => !(await menu()) && (await text('status')).includes(`stage ${n} of 4`), 100);
      await until(`stage ${n} to finish: "${next}"`, async () => (await message()) === next, 400);
      await keysIn('Enter');
    };
    await focusOn('spares'); await keysIn('ArrowRight'); await focusOn('start'); await keysIn('Enter');      // two spares
    await stage(1, 'Enter: the next stage · V: see it again');
    await stage(2, 'Enter: to service · V: see it again');
    const service = await until('the service', async () => { const m = await menu(); return m?.id === 'service' && m; }, 100);
    // Esc from the service is the menu, with the rally behind it; Esc there goes back to the service
    await keysIn('Escape');
    const behind = await until('Esc to the menu from the service', async () => { const m = await menu(); return m?.id === 'pause' && m; }, 20);
    await keysIn('Escape');
    await until('Esc back to the service', async () => (await menu())?.id === 'service', 20);
    if (!behind.running || behind.focus !== 'resume') problems.push('the menu over the service is not on RESUME: ' + JSON.stringify(behind));
    await focusOn('done'); await keysIn('Enter');
    const second = await until('the second section\'s tyres', async () => { const m = await menu(); return m?.id === 'tyres' && m.card.sub === 'Section 2 of 2' && m; }, 40);
    await focusOn('tyres'); await keysIn('ArrowRight'); await focusOn('start'); await keysIn('Enter');      // tarmac
    await stage(3, 'Enter: the next stage · V: see it again');
    await stage(4, 'Enter: the result · V: see it again');
    const result = await until('the result', async () => { const m = await menu(); return m?.id === 'result' && m; }, 100);
    await snap('rally-result');
    // the stages' times, and the standings: the driver and the twelve rivals, each with a time or out
    const table = result.card.table, standings = table.slice(table.findIndex(t => t[0] === 'Standings') + 1);
    if (!/^\d\d:\d\d\.\d · \d+\w\w of 13$/.test(result.card.sub) || standings.length !== 13 || standings.some(t => !/^(\d\d:\d\d\.\d|out)$/.test(t[2]) || !/^[–\d]/.test(t[0]))) problems.push('the rally\'s result is not as it should be: ' + JSON.stringify(result.card));
    console.log(`rally  ${tyres.card.title}, ${tyres.card.sub}, two spares; the service, the menu and back; ${second.card.sub}, tarmac; the result: "${result.card.sub}": ${table.map(t => t.join(' ')).join(' | ')}`);
  }
  // each portal track, from 10 m before its first portal: the car comes out on the next world, moving, on the same
  // clock, and Restart is the first world again
  if (!query) for (const [id, next] of [['world-line', 'moon'], ['world-hops', 'lhs1140b']]) {
    await send('Page.navigate', { url: site + `?rally=${id}&auto=0.9&at=99999` });
    // each portal's picture of the world past it, drawn by the page (render/view.ts: portalPicture), is not black: the
    // mean of its pixels, out of 255, was 94, 51, 163, 88 and 85 on the graphics card and on the processor on 2026-12-17,
    // and 82, 56, 102, 87 and 107 on the graphics card with NANEDI CANYON and ICE COAST in the track, later that day
    const lit = JSON.parse(await until(`${id}: the portals' pictures`, () => evaluate('window.hairpin?.portalBrightness?.().length ? JSON.stringify(window.hairpin.portalBrightness()) : ""')));
    if (lit.length !== 5 || lit.some(b => !(b > 20 && b < 235))) problems.push(`${id}: the portals' pictures are not as they should be: their brightness ` + lit.map(b => b.toFixed(1)).join(', '));
    const through = await until(`${id}: the first portal`, () => evaluate('window.hairpin?.portals()?.at === 1 && window.hairpin.hud() && JSON.stringify([window.hairpin.car().env.id, window.hairpin.car().speed, window.hairpin.race().phase, window.hairpin.race().time, window.hairpin.hud().split?.label, window.hairpin.hud().message])'), 400);
    const [world, speed, phase, time, label] = JSON.parse(through);
    if (world !== next || label !== 'Portal 1' || !(speed > 1) || phase !== 'run' || !(time > 0)) problems.push(`${id}: the car did not come out of the portal as it should: ` + through);
    await keysIn('Escape'); await until('the pause', async () => (await menu())?.id === 'pause'); await keysIn('ArrowDown', 'Enter');
    await until(`${id}: the first world again`, () => evaluate('window.hairpin.portals()?.at === 0 && window.hairpin.car().env.id === "earth" && window.hairpin.race().time === 0 || undefined'));
    console.log(`portal on ${id} from Earth to ${next}: ${through}; Restart is on Earth again; the pictures' brightness ${lit.map(b => b.toFixed(0)).join(', ')}`);
  }
  // a rally driven with the keys from 10 m before each finish: before GO a flat, which F mends with the spare; a damper
  // broken on the first stage that the second still has, and that the service repairs in 8 of its 30 minutes
  if (!query) {
    await send('Page.navigate', { url: site + '?rally=round-the-clock&at=99999' });
    await until('the rally\'s first tyres', async () => (await menu())?.id === 'tyres', 100);
    await keysIn('Enter');
    const car = expr => evaluate(`(() => { const c = window.hairpin.car(); return ${expr}; })()`);
    const message = () => cell('message');
    const toFinish = async next => {
      await key('rawKeyDown', 'ArrowUp', 38);
      try { await until(`the finish: "${next}"`, async () => (await message()) === next, 400); } finally { await key('keyUp', 'ArrowUp', 38); }
    };
    await until('stage 1 to start', async () => !(await menu()) && (await text('status')).includes('stage 1 of 4'), 100);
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
    await until('the service', async () => (await menu())?.id === 'service', 100);
    await keysIn('ArrowRight');
    const service = await menu();
    if (service.rows[0]?.label.toLowerCase() !== 'front left damper' || service.rows[0].value !== 'Repair · 8 min' || service.card.facts[0]?.value !== '8 of 30') problems.push('the service is not as it should be: ' + JSON.stringify(service));
    if (serviceShot) await picture(serviceShot);
    await focusOn('done'); await keysIn('Enter');
    await until('the second section\'s tyres', async () => (await menu())?.id === 'tyres', 40);
    await keysIn('Enter');
    await until('stage 3 to start', async () => (await text('status')).includes('stage 3 of 4'), 100);
    const repaired = await car('c.parts.damper[0]');
    if (repaired !== 0) problems.push('the service did not repair the damper: ' + repaired);
    // the first split, from just before it: the time, the place among the rivals and the gap to the one ahead or behind
    await send('Page.navigate', { url: site + '?auto=0.9&at=2120' });
    const said = () => cell('message');
    const split = await until('the first split', async () => { const m = await said(); return /^Split 1/.test(m ?? '') && m; }, 600);
    if (!/^Split 1 · \d\d:\d\d\.\d · \d\w\w, \d+\.\d s (behind|ahead of) [A-Z]\. [A-Z]+$/.test(split)) problems.push('the split does not say the place and the gap: ' + split);
    if (splitShot) { mkdirSync(dirname(splitShot), { recursive: true }); writeFileSync(splitShot, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); }
    console.log(`split  "${split}"`);
    // the testing mode, from the address, with no aids: its panel with the steering chain, the wheels and the car
    // against the pace; T puts it away and brings it back; the record as a table; and the brief says that such a run
    // keeps no best time
    await send('Page.navigate', { url: site + '?auto=0.9&at=600&debug&aids=0' });
    const probe = async () => JSON.parse(await evaluate('JSON.stringify(window.hairpin.probe())'));
    const probed = await until('the testing mode', async () => { const p = await probe(); return p?.wheels.length === 4 && p; }, 200);
    const bars = probed.steering.map(b => b.label).join(' ');
    if (bars !== 'Stick Asked Steer Aid Wheels Drawn' || !probed.car.some(l => l.label === 'Pace') || !probed.car.some(l => l.label === 'Grip')) problems.push('the testing mode does not show the steering, the pace and the grip: ' + JSON.stringify(probed));
    await press('KeyT', 84); await until('T to put the testing mode away', async () => await probe() === null, 40);
    await press('KeyT', 84); await until('T to bring it back', async () => !!await probe(), 40);
    const head = await evaluate('window.hairpin.record().split("\\n")[0]'), tested = await text('status');
    if (!head.startsWith('tick,clock,phase,x,y,z,s,speed,')) problems.push('the record as a table has no header: ' + head.slice(0, 60));
    if (!/for testing: no aids; no best time is kept/.test(tested)) problems.push('the brief does not say the run is for testing: ' + tested);
    console.log(`debug  ${bars}; ${probed.car.map(l => l.label).join(', ')}; T off and on; the record's table: ${head.split(',').length} columns; "${tested.split(' · ').at(-1)}"`);
    // a stage the other way, from the address: its name, and the stage screen's direction row on Reverse
    await send('Page.navigate', { url: site + '?reverse&auto=0.9' });
    await until('the stage the other way', async () => (await text('status')).startsWith('NORTH CUT REVERSE · 6.4 km'), 100);
    await keysIn('Escape');
    await until('the menu on the other way', menu, 20);
    await focusOn('stage'); await keysIn('Enter');
    await until('the shelves', async () => (await menu())?.id === 'stage', 20);
    await keysIn('Enter');
    const way = await until('the stages made for Earth', async () => { const m = await menu(); return m?.id === 'shelf' && m; }, 20);
    if (row(way, 'direction')?.value !== 'Reverse' || !/NORTH CUT REVERSE/.test(way.footer)) problems.push('the way is not in the menu: ' + JSON.stringify(way));
    console.log(`way    "${way.footer}"`);
    // the lab (AM of docs/PLAN.md): practice on a test track; paused over 40 km/h, the car and the world step in place, and
    // the run goes on at the speed it had, in the car that runs there
    await send('Page.navigate', { url: site + '?practice=1&test=strip&car=classic&auto=0.9' });
    await until('the lab at speed', async () => +((await hud())?.speed ?? 0) > 40, 600);
    // its panel, while the car drives: the next car and one step of its gearing with the keys, with no screen, no pause and
    // no start again, and nothing left behind on the graphics card; put away and brought back
    const live = async () => (await hud())?.live, liveRow = async id => (await live())?.rows.find(r => r.id === id), liveOn = async () => (await live())?.rows.find(r => r.on)?.id;
    const liveWas = await hud(), held = await evaluate('window.hairpin.memory()');
    await press('KeyO', 79);
    await until('the next car from the lab\'s panel', async () => (await liveRow('drive:car'))?.value === 'Front-wheel drive', 40);
    await press('KeyU', 85);
    await until('the car before it again', async () => (await liveRow('drive:car'))?.value === 'Rear-wheel drive', 40);
    for (let i = 0; i < 20 && await liveOn() !== 'setup:tune:gearing'; i++) { const at = await liveOn(); await press('KeyK', 75); await until('the panel\'s next row', async () => await liveOn() !== at, 40); }
    const gearWas = (await liveRow('setup:tune:gearing')).value;
    await press('KeyO', 79);
    const gearNow = await until('a step of the gearing', async () => { const v = (await liveRow('setup:tune:gearing'))?.value; return v !== gearWas && v; }, 40);
    await sleep(600);
    const liveThen = await hud(), kept = await evaluate('window.hairpin.memory()');
    if (await menu() || liveThen.brief || liveThen.count || liveThen.clock <= liveWas.clock || +liveThen.speed < +liveWas.speed - 5) problems.push(`a change on the lab's panel did not drive on: ${liveWas.speed} km/h at ${liveWas.clock}, then ${liveThen.speed} at ${liveThen.clock}`);
    if (kept.geometries > held.geometries + 12 || kept.textures > held.textures) problems.push(`three changes of the car left ${kept.geometries - held.geometries} geometries and ${kept.textures - held.textures} textures on the graphics card`);
    // beside it, the setup's preview of the car as it drives: the gearing a step away from stock moves what it is geared for
    const geared = liveThen.live.preview?.table.find(t => t.cells[0] === 'Geared for');
    if (liveThen.live.preview?.title !== 'The car' || !geared?.mark || !/^[+\u2212]\d+$/.test(geared.cells[2])) problems.push('the lab\'s panel has no preview of the car beside it: ' + JSON.stringify(liveThen.live.preview));
    await press('Tab', 9); await until('Tab to put the panel away', async () => !await live(), 40);
    await press('Tab', 9); await until('Tab to bring it back', live, 40);
    console.log(`live   ${liveThen.live.rows.length} rows, and the preview's Geared for ${geared?.cells.slice(1).join(' ')}; at ${liveWas.speed} km/h and ${liveWas.clock} the next car, back, the gearing from ${gearWas} to ${gearNow}: ${liveThen.speed} km/h at ${liveThen.clock}; geometries ${held.geometries}, then ${kept.geometries}`);
    // the gearing back as it was, for what follows
    await press('KeyU', 85); await until('the gearing back', async () => (await liveRow('setup:tune:gearing'))?.value === gearWas, 40);
    await keysIn('Escape');
    const labPause = await until('the lab\'s pause', async () => { const m = await menu(); return m?.id === 'pause' && m; }, 20);
    const paused = await hud(), before = +paused.speed;
    await focusOn('car'); await keysIn('ArrowRight');
    await focusOn('world'); await keysIn('ArrowRight');
    const stepped = await menu(), into = `${row(stepped, 'car').value} on ${row(stepped, 'world').value}`;
    await keysIn('Escape');
    await until('the lab going on', async () => !(await menu()), 20);
    const going = await hud(), after = +going.speed, labStatus = await text('status');
    // the car that runs on the Moon, the speed it had, and the clock going on from where it was
    if (row(labPause, 'car')?.value !== 'Rear-wheel drive' || !row(labPause, 'lab') || into !== 'Electric on Moon' || Math.abs(after - before) > 12 || going.clock < paused.clock || paused.clock === '00:00.0') problems.push(`the lab did not drive on: ${into}, ${before} then ${after} km/h, the clock ${paused.clock} then ${going.clock}; ${JSON.stringify(labPause.rows.map(r => r.id))}`);
    console.log(`lab    ${labPause.rows.map(r => r.label).join(', ')}; at ${before} km/h and ${paused.clock}, the next car and the next world (${into}): ${after} km/h at ${going.clock}; "${labStatus.slice(0, 90)}"`);
    // the stage of a day, from the address: the menu's home and its event row are on it
    await send('Page.navigate', { url: site + '?day=2026-12-08&auto=0.9' });
    const daily = await until('the stage of the day', async () => { const t = await text('status'); return / · the stage of 2026-12-08 · /.test(t) && t; }, 100);
    await keysIn('Escape');
    // the pause's main menu is the home, whose first tile is that stage; the tile of the stage of the day keeps the day
    await until('the menu on the stage of the day', menu, 20);
    await focusOn('home'); await keysIn('Enter');
    const dayHome = await until('the home over the run', async () => { const m = await menu(); return m?.id === 'home' && m; }, 20);
    await focusOn('day'); await keysIn('Enter');
    const dayMenu = await until('the stage of the day, before it is driven', async () => { const m = await menu(); return m?.id === 'hub' && m; }, 20);
    if (row(dayMenu, 'event') || dayMenu.title !== 'Stage of the day' || !daily.startsWith(row(dayHome, 'drive').value) || row(dayMenu, 'stage') || !daily.startsWith(dayMenu.card.title)) problems.push('the stage of the day is not in the menu: ' + JSON.stringify(dayHome) + JSON.stringify(dayMenu));
    console.log(`day    "${daily.split(' · the autopilot')[0]}"; the hub's title: ${dayMenu.title}`);
    // a course on a landform, on its own world: the Moon's crater rim, on the shelf of those made for the Moon
    await send('Page.navigate', { url: site + '?world=moon&land=crater-rim&auto=0.9' });
    await until('the crater rim', async () => (await text('status')).includes('CRATER RIM · 5.2 km of regolith'), 100);
    await keysIn('Escape');
    await until('the menu on the crater rim', menu, 20);
    await focusOn('stage'); await keysIn('Enter');
    const rimShelves = await until('the shelves on the Moon', async () => { const m = await menu(); return m?.id === 'stage' && m; }, 20);
    await keysIn('Enter');
    const rimMenu = await until('the stages made for the Moon', async () => { const m = await menu(); return m?.id === 'shelf' && m; }, 20);
    if (rimShelves.focus !== 'shelf:here' || row(rimShelves, 'shelf:here').value !== 'Moon' || rimMenu.focus !== 'land:crater-rim' || !row(rimMenu, 'land:crater-rim')?.current || rimMenu.card.facts[0]?.value !== 'The Moon')
      problems.push('the crater rim is not in the menu: ' + JSON.stringify(rimShelves) + JSON.stringify(rimMenu));
    console.log(`land   the stages made for the Moon: on "${row(rimMenu, rimMenu.focus)?.value}" of ${rimMenu.rows.filter(r => r.size === 'tile').length}; ${row(rimShelves, 'shelf:away').label} from other worlds`);
    if (landShot) await picture(landShot);
    // what the driver makes, from the address: a stage, a world and a build of the driver's own; the menu is on them;
    // then the stage's screen with the keys: a longer stage, back to the hub and drive
    await send('Page.navigate', { url: site + '?track=tarmac&km=3&corners=2&gravity=5&air=2&temperature=250&mass=1.2&power=1.5&car=electric&auto=0.9' });
    await until('the stage of the driver\'s own', async () => (await text('status')).startsWith('OWN STAGE · 3 km of tarmac'), 100);
    const ownEnv = await text('env');
    await keysIn('Escape');
    await until('the menu on the own stage', menu, 20);
    const ownMenu = await focusOn('stage');
    if (ownEnv !== 'Earth · changed gravity 5 m/s² · air 2.4 kg/m³ · −23 °C' || row(ownMenu, 'world')?.value !== 'Earth · custom' || row(ownMenu, 'stage')?.value !== 'Own stage'
      || !/^3 km of tarmac/.test(ownMenu.card.sub) || !/^Earth · custom · /.test(ownMenu.card.lines[0])) problems.push('the driver\'s own stage, world and build are not as they should be: ' + ownEnv + ' ' + JSON.stringify(ownMenu));
    await focusOn('stage'); await keysIn('Enter');
    await until('the stage screen', async () => (await menu())?.id === 'stage', 20);
    await focusOn('own'); await keysIn('Enter');
    const track = await until('the own stage\'s screen', async () => { const m = await menu(); return m?.id === 'own' && m; }, 20);
    await focusOn(track.rows.find(r => r.label === 'Length').id); await keysIn('ArrowRight');
    const longer = await menu();
    if (track.rows.map(r => r.label).join() !== 'Surface,Length,Layout,Corners,Width,Hills,Crests,In the road,Trees,Villages,Direction,Done' || track.rows.slice(0, 10).map(r => r.value).join() !== 'Tarmac,3 km,1,Tightest,Ordinary,Rolling,Some,Nothing more,Forest,None'
      || longer.rows.find(r => r.label === 'Length').value !== '4 km' || !/OWN STAGE · 4 km of tarmac/.test(longer.footer)) problems.push('the own stage\'s screen is not as it should be: ' + JSON.stringify(longer));
    if (ownShot) await picture(ownShot);
    await keysIn('Enter');
    const fromTrack = await until('back on the hub', async () => { const m = await menu(); return m?.id === 'hub' && m; }, 20);
    if (fromTrack.focus !== 'stage' || row(fromTrack, 'stage').value !== 'Own stage') problems.push('back from the own stage\'s screen, the hub is not on its stage row: ' + JSON.stringify(fromTrack));
    // the custom world's and the setup's screens: each is on what the address set
    await focusOn('world'); await keysIn('Enter');
    const chart = await until('the chart of the worlds', async () => { const m = await menu(); return m?.id === 'map' && m; }, 20);
    await keysIn('Enter');
    const planet = await until('the custom world\'s screen', async () => { const m = await menu(); return m?.id === 'custom' && m; }, 20);
    if (ownShot) await picture(ownShot.replace(/(\.\w+)$/, '-planet$1'));
    await focusOn('done'); await keysIn('Enter');
    await until('the hub', async () => (await menu())?.id === 'hub', 20);
    // the build that the address names is said on the hub's car row; the menu offers no car of the driver's own (since
    // 2026-12-14), and its cars are the five as built
    const built = row(await focusOn('car'), 'car')?.value;
    await keysIn('Enter');
    const cars = await until('the cars', async () => { const m = await menu(); return m?.id === 'car' && m; }, 20);
    await keysIn('Escape'); await until('the hub after the cars', async () => (await menu())?.id === 'hub', 20);
    const set = ['gravity', 'air', 'temperature'].map(k => row(planet, k)?.value).join();
    if (chart.chart?.chosen !== 'custom' || chart.focus !== 'custom' || set !== '5 m/s²,×2,−23 °C' || built !== 'Electric · built otherwise' || cars.rows.length !== 5 || cars.rows.some(r => !r.id.startsWith('car:'))) problems.push('the custom world\'s screen, or the cars with the address\'s build, are not as they should be: ' + JSON.stringify(planet) + ' ' + built + ' ' + JSON.stringify(cars.rows.map(r => r.id)));
    await focusOn('start'); await keysIn('Enter');
    await until('the longer own stage', async () => !(await menu()) && (await text('status')).startsWith('OWN STAGE · 4 km of tarmac'), 100);
    const ownAddress = await evaluate('location.search');
    if (ownAddress !== '?auto=0.9&car=electric&track=tarmac&km=4&corners=2&gravity=5&air=2&temperature=250&mass=1.2&power=1.5') problems.push('the address of the driver\'s own things is not as it should be: ' + ownAddress);
    console.log(`own    "${ownEnv}"; "${longer.footer}"; ${track.rows.map(r => r.label).join(', ')}; ${set}; ${built}; the address ${ownAddress}`);
    console.log(`rally  with the keys: "${fitted}"; the damper broken on stage 1 is on stage 2's car (${carried}); the service: ${service.rows.map(r => r.label).join(', ')}, "${service.card.facts[0]?.value} min"; on stage 3 it is repaired`);
  }
  if (!query) {
    const replay = async () => JSON.parse(await evaluate('JSON.stringify(window.hairpin.replay())'));
    // the driver's seat, looking behind: the cabin is drawn with no error of the graphics card
    await send('Page.navigate', { url: site + '?stage=3&camera=cockpit&look=180&auto=0.9&at=99999' });
    // a replay: the autopilot from 10 m before the finish to the result, then V
    // the result screen opens once the run is over: its time as the title, Retry first; Esc puts it away, over the car
    // with its line, and Esc again brings it back
    // (on the processor, --cpu, the result comes 60 to 90 s after the first frame, as measured on 2026-12-17: past 400 tries)
    const result = await until('the result screen of a run from just before the finish', async () => { const m = await menu(); return m?.id === 'result' && m; }, 1200);
    if (result.rows.map(r => r.id).join() !== 'retry,next,replay,home' || result.focus !== 'retry' || !/^\d\d:\d\d\.\d$/.test(result.title) || result.card.facts[0]?.value !== result.title || !/autopilot/.test(result.card.note)) problems.push('the result screen is not as it should be: ' + JSON.stringify(result));
    if (resultShot) await picture(resultShot);
    await keysIn('Escape');
    const done = await until('Esc to put the result away', async () => { const m = !(await menu()) && await cell('message'); return /V: see it again/.test(m) && m; }, 40);
    await keysIn('Escape');
    await until('Esc to bring the result back', async () => (await menu())?.id === 'result', 40);
    if (await replay()) problems.push('a replay is shown before V');
    await press('KeyV', 86);
    const first = await until('V to show the run again', async () => { const r = await replay(); return r && /^Replay · trackside · 1×/.test(await cell('message')) && r; }, 40);
    const said = await cell('message');
    await until('the replay to go on', async () => (await replay()).tick > first.tick + 30, 200);
    if (replayShot) await picture(replayShot);      // from beside the road
    if ((await hud()).replay !== true) problems.push('the readout does not put away what a replay does not keep');
    const cameras = [];
    for (let i = 0; i < 4; i++) { await press('KeyC', 67); cameras.push((await until('C in a replay', async () => { const m = /^Replay · (\w+) ·/.exec(await cell('message')); return m && m[1] !== cameras.at(-1) && (i || m[1] !== 'trackside') && m[1]; }, 40))); if (i === 1 && replayShot) await picture(replayShot.replace(/(\.\w+)$/, '-cockpit$1')); }
    if (cameras.join() !== 'chase,cockpit,bonnet,trackside') problems.push('C in a replay does not go through its cameras: ' + cameras.join());
    await press('ArrowUp', 38);
    await until('↑ to speed the replay up', async () => /· 2×/.test(await cell('message')), 40);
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
    // the replay goes back to the result it was asked from, on its row; Enter there shows it again
    const after = await until('Esc to leave the replay, back to the result', async () => { const m = await menu(); return !(await replay()) && m?.id === 'result' && m; }, 40);
    if (after.focus !== 'replay') problems.push('after the replay the result is not on its Watch replay row: ' + after.focus);
    await keysIn('Enter'); await until('Watch replay', async () => !(await menu()) && await replay(), 40);
    await press('Enter', 13);
    const again = await until('Enter in a replay to drive again', async () => { const t = await cell('count'); return !(await replay()) && /^(ready|\d)$/.test(t) && t; }, 40);
    console.log(`replay "${done}"; V: "${said.slice(0, 40)}…", ${end.last + 1} ticks kept; C: ${cameras.join(', ')}; stopped, taken back, run to its end, left with Esc; Enter drives again: "${again}"`);
    // the last drive is kept: the bare address opens on the home, on the stage last driven from the menu
    await send('Page.navigate', { url: site });
    await until('the first frame', () => evaluate('document.documentElement.dataset.state === "running"'));
    const again2 = await until('the home on a later visit', async () => { const m = await menu(); return m?.id === 'home' && m; }, 40);
    const lastKept = await evaluate(`localStorage.getItem('hairpin-theory/last')`);
    if (!lastKept || again2.focus !== 'drive' || !row(again2, 'drive').value || !JSON.parse(lastKept)) problems.push('a later visit does not open on the last drive: ' + lastKept + ' ' + JSON.stringify(again2));
    // each stage's tile has its route drawn beside its words (until 2026-12-17 a picture of the stage, in the weather chosen: here, fog)
    await send('Page.navigate', { url: site + '?weather=fog' });
    await until('the first frame', () => evaluate('document.documentElement.dataset.state === "running"'));
    await keysIn('Escape');
    await until('the pause in fog', async () => (await menu())?.id === 'pause', 40);
    await focusOn('home'); await keysIn('Enter');
    await until('the home in fog', async () => (await menu())?.id === 'home', 20);
    // the shelves' tiles and those of the stages made for Earth, each with its route drawn
    const routes = async (id, least) => {
      const m = await until(`the ${id} in fog`, async () => { const t = await menu(); return t?.id === id && t; }, 20);
      const tiles = m.rows.filter(r => r.size === 'tile' || r.size === 'wide'), routed = tiles.filter(r => r.route).length, drawn = await evaluate(`[...document.querySelectorAll('#menu .row.tile.routed .tile-route svg.route-map')].filter(m => [...m.querySelectorAll('polyline.road')].some(p => p.getTotalLength() > 0)).length`);
      if (tiles.length < least || routed !== tiles.length || drawn !== tiles.length) problems.push(`the ${id}'s tiles do not each have their route: ${routed} of ${tiles.length} with one, ${drawn} drawn`);
      return `${tiles.length} ${id === 'stage' ? 'shelves' : 'stages'}, ${drawn} with their route drawn`;
    };
    await focusOn('stage'); await keysIn('Enter');
    const shelfRoutes = await routes('stage', 5);
    await keysIn('Enter');
    const stageRoutes = await routes('shelf', 6);
    await snap('stages-fog');
    console.log(`later  the last drive kept: ${lastKept}; ${shelfRoutes}; ${stageRoutes}`);
    // a lesson of the school, the start from rest to 100 km/h, driven by the autopilot: its result screen, with the verdict
    await send('Page.navigate', { url: site + '?lesson=launch&auto=1' });
    await until('the first frame', () => evaluate('document.documentElement.dataset.state === "running"'));
    const taught = await until('the result of a lesson', async () => { const m = await menu(); return m?.id === 'result' && m; }, 1500);
    if (!/^(Passed|Not yet)$/.test(taught.title) || taught.rows.map(r => r.id).join() !== (taught.title === 'Passed' ? 'next,retry,school,home' : 'retry,next,school,home') || !taught.sub || taught.card.answer?.options.length !== 3) problems.push('the result of a lesson is not as it should be: ' + JSON.stringify(taught));
    await snap('lesson-result');
    console.log(`visit  a later visit opens on "${row(again2, 'drive').value}" (kept: ${lastKept}); a lesson's result: "${taught.title}", "${taught.sub}", ${taught.rows.map(r => r.label).join(', ')}`);
    if (ghostShot) {
      // a ghost: a best time needs a driver who is not the autopilot, so a small one in the page steers a made-up gamepad
      // at the road ahead and holds 15 m/s, on the shortest stage of the driver's own; the run after it has the ghost
      await send('Page.navigate', { url: site + '?track=tarmac&km=1.5&corners=-2&hills=-1&crests=-1&trees=2' });
      await until('the stage for the ghost', async () => (await text('status')).startsWith('OWN STAGE · 1.5 km of tarmac'), 100);
      await evaluate(`(() => { const pad = { connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
        navigator.getGamepads = () => [pad]; window.__speed = 12;
        setInterval(() => { const c = window.hairpin.car(), st = c.st, ds = st.length / (st.n - 1), i = Math.min(st.n - 1, Math.round(c.s / ds) + 6);
          const dx = st.px[i] - c.pos[0], dz = st.pz[i] - c.pos[2], turn = Math.atan2(c.fwd[0] * dz - c.fwd[2] * dx, c.fwd[0] * dx + c.fwd[2] * dz);
          pad.axes[0] = Math.max(-1, Math.min(1, turn * 2.5)); pad.buttons[7] = { pressed: c.speed < window.__speed, value: c.speed < window.__speed ? 1 : 0 }; }, 30); })()`);
      if (await evaluate('window.hairpin.ghost()')) problems.push('there is a ghost before any best time');
      const first = await until('a best time by the driver in the page', async () => { const m = await menu(); return m?.id === 'result' && m; }, 6000);
      if (first.sub !== 'A first best time') problems.push('the result of a first best time does not say so: ' + JSON.stringify(first.sub));
      await picture(ghostShot.replace(/(\.\w+)$/, '-result$1'));
      // a faster run: a new best over the first, and its result says by how much
      await evaluate('window.__speed = 15');
      await press('Enter', 13);
      await until('the faster run to start', async () => !(await menu()), 40);
      const second = await until('a new best over the first', async () => { const m = await menu(); return m?.id === 'result' && m; }, 6000), best = second.title;
      if (!second.sub.startsWith('A new best · −')) problems.push('the result of a new best does not say so: ' + JSON.stringify([second.sub, first.title]));
      await picture(ghostShot.replace(/(\.\w+)$/, '-new$1'));
      console.log(`ghost  a first best of ${first.title}, then "${second.title}", "${second.sub}"`);
      await evaluate('window.__speed = 9');
      await press('Enter', 13);
      await until('the run after the best time, with its ghost', async () => /^(ready|\d)$/.test(await cell('count')) && await evaluate('window.hairpin.ghost()'), 40);
      const kept = await evaluate(`Object.keys(localStorage).filter(k => k.startsWith('hairpin-theory/ghost/')).map(k => k.split('/').slice(0, 3).join('/') + ' ' + localStorage.getItem(k).length).join(', ')`);
      // the slower driver falls behind the ghost: 7 s into the run it is some 40 m ahead
      await until('the ghost to pull ahead', async () => /^00:0[7-9]/.test(await cell('clock')), 400);
      await picture(ghostShot);
      // the slower run ends on a result that says how far from the best it was, each split against the best's
      const missed = await until('the slower run to its result', async () => { const m = await menu(); return m?.id === 'result' && m; }, 9000);
      if (!missed.sub.startsWith('+') || !missed.sub.endsWith(' on the best, ' + best)) problems.push('the result of a run slower than the best does not say so: ' + JSON.stringify([missed.sub, best]));
      await picture(ghostShot.replace(/(\.\w+)$/, '-missed$1'));
      console.log(`ghost  the slower run after it: "${missed.title}", "${missed.sub}"`);
      // the next visit has it too: the page loaded again reads the ghost from the store
      await send('Page.navigate', { url: site + '?track=tarmac&km=1.5&corners=-2&hills=-1&crests=-1&trees=2' });
      await until('the stage again', async () => (await text('status')).startsWith('OWN STAGE · 1.5 km of tarmac') && /^(ready|\d)$/.test(await cell('count')), 100);
      const next = await evaluate('window.hairpin.ghost()'), bestNext = await cell('best');
      if (!next || bestNext !== best) problems.push(`the page loaded again does not have the best time and its ghost: best ${bestNext}, not ${best}; ghost ${next}`);
      console.log(`ghost  a best time of ${best} by a driver with a gamepad; the next run has its ghost (${kept}), and so has the page loaded again; picture in ${ghostShot}`);
    }
  }
  if (!query) {
    // the page loaded again has the cameras' field of view and shake as they were set above; the slider pressed at its
    // middle and → put them back
    await send('Page.navigate', { url: site });
    await until('the home loaded again', async () => (await menu())?.id === 'home', 100);
    const again = await focusOn('fov');
    const was = ['fov', 'shake'].map(id => again.rows.find(r => r.id === id)?.value).join(', ');
    if (was !== '70°, 75%') problems.push('the page loaded again does not have the cameras\' settings as they were set: ' + was);
    const middle = await evaluate(`(() => { const r = document.querySelector('#menu .gauge.slider').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
    for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, ...middle, button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1 });
    await until('the slider pressed at its middle', async () => (await menu())?.rows.find(r => r.id === 'fov')?.value === '60°', 20);
    await focusOn('shake'); await keysIn('ArrowRight');
    await until('→ on the camera\'s shake', async () => (await menu())?.rows.find(r => r.id === 'shake')?.value === '100%', 20);
    console.log(`camera the page loaded again has ${was}; put back to ${await evaluate(`localStorage.getItem('hairpin-theory/prefs')`)}`);
    // the benchmark (src/game/bench.ts): its fixed run whatever else the address names (here another car and the
    // testing mode), the screen's refresh measured before the countdown, the frame meter shown and the testing panel
    // not; Esc stops it, its screen says so, and the refresh was measured. (A whole run in headless Chrome takes minutes: tools/shot.mjs with
    // --query bench=2 shows its result.)
    await send('Page.navigate', { url: site + '?bench&car=classic&debug' });
    const counting = await until('the benchmark past its still second', () => evaluate('["count", "run"].includes(window.hairpin.bench()?.phase) || undefined'), 200);
    const benched = JSON.parse(await evaluate('JSON.stringify({ car: window.hairpin.car().spec.id, s: window.hairpin.car().s, stage: window.hairpin.race().st.def.id, meter: window.hairpin.frames().shown, probe: window.hairpin.probe() })'));
    if (!counting || benched.car !== 'rally-car' || benched.stage !== 'north-cut' || benched.s < 1500 || !benched.meter || benched.probe) problems.push('the benchmark is not its fixed run: ' + JSON.stringify(benched));
    await keysIn('Escape');
    const stopped = await until('Esc on the benchmark', async () => { const m = await menu(); return m?.id === 'bench' && m; }, 40);
    if (!/^Stopped: Esc was pressed/.test(stopped.card.sub) || (await evaluate('window.hairpin.bench().phase')) !== 'stopped') problems.push('Esc did not stop the benchmark: ' + stopped.card.sub);
    const refresh = await evaluate('window.hairpin.bench().result.setup.refresh');
    if (!(refresh > 20 && refresh < 500)) problems.push('the benchmark did not measure the screen\'s refresh: ' + refresh);
    console.log(`bench  ${benched.stage} in the ${benched.car} from ${Math.round(benched.s)} m, the frame meter shown, the refresh ${refresh.toFixed(1)} Hz; Esc: ${stopped.card.sub}`);
    // a short film (src/film.ts, tools/film.mjs), small: a frame of its first shot, of its second and of its title, each a PNG
    await send('Page.navigate', { url: site + '?film&size=480x270&fps=30&scenes=earth,moon&seconds=2&title=6' });
    const film = await until('the film\'s scenes', async () => JSON.parse(await evaluate('window.film ? JSON.stringify({ ...window.film, frame: 0, piece: 0 }) : ""') || 'null'), 200);
    if (film.error) throw new Error('the film: ' + film.error);
    // in each shot clear of its flash (a black or white frame is a few kB), and the title over the last
    const shots = [40, 90, 160], got = [];
    for (let i = film.first; i < film.count; i++) {
      const length = await evaluate(`window.film.frame(${i}, ${shots.includes(i)})`);
      if (shots.includes(i)) got.push(length > 40000 && (await evaluate(`window.film.piece(0, 12)`)) === 'iVBORw0KGgoA' ? length : 0);
    }
    if (got.some(n => !n)) problems.push('the film did not give a picture of 30 kB or more for each of frames ' + shots.join(', ') + ': ' + got.join(', '));
    console.log(`film   ${film.about}; ${film.count} frames; frames ${shots.join(', ')} are PNGs of ${got.map(n => (n * 0.75 / 1000).toFixed(0)).join(', ')} kB`);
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
