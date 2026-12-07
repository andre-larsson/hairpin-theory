// The races of the reference: Loose Gravel's own race rules, run as they are. Its 12-main.js is the game: the
// countdown, the clock, the pacenote calls, the splits, the resets and the finish, mixed with the display and the
// sound. Here it runs in Node next to the headless sources, and everything the page would give it (the display,
// the sound, the camera, the menus) is a stub that does nothing or writes down what the game asked for.
//
// Used by bake-reference.mjs. Each race runs in a new copy of the game, so that none leaves a setting behind.
import { createHash } from 'node:crypto';

export const RACE_FILE = '12-main.js';

// The races. An action is [tick, what, ...]: it is done before that tick (ticks count from 1).
//   keys, up, down, left, right, space    the keys that are held from now on
//   key, code                             a key press: KeyR (reset), KeyE and KeyQ (shift)
//   place, s, d                           the car is put on the road at s, d metres to the right, standing
//   roof                                  the car is turned on its roof
//   turn, angle                           the car is turned to that angle from the way the road runs, in radians to the right
// `at` in a place is a share of the stage; the bake turns it into metres.
const THIRD = 1 / 3;
export const RACES = [
  // the autopilot drives the whole stage
  { name: 'autopilot', stages: 'all', aids: true, auto: true, skill: 0.9, maxTicks: 60000, after: 120, checkpointEvery: 600, actions: [] },
  // everything that can go wrong, and the gearbox by hand
  { name: 'trouble', stages: ['north-cut'], aids: true, auto: false, skill: 0, maxTicks: 6000, after: 120, checkpointEvery: 60, actions: [
    [40, 'key', 'KeyR'],                               // no reset before the race runs
    [60, 'key', 'KeyE'], [90, 'key', 'KeyQ'],          // but the gearbox works in the countdown
    [100, 'keys', 1, 1, 1, 0, 0],                      // throttle, brake and steering through the countdown: the car is held, and only the throttle is taken
    [284, 'keys', 1, 0, 0, 0, 0],
    [363, 'key', 'KeyE'],                              // GO is at tick 283
    [484, 'key', 'KeyR'],                              // back on the road, 5 s
    [544, 'keys', 0, 0, 0, 0, 0],
    [545, 'place', { by: 0 }, 39],                     // 39 m to the side: off the road, 5 s
    [575, 'roof'],                                     // on the roof: rolled after 2.2 s, 5 s
    [775, 'turn', Math.PI], [775, 'keys', 1, 0, 0, 0, 0],      // the wrong way
    [1015, 'keys', 0, 1, 0, 0, 0],
    [1135, 'keys', 0, 0, 0, 0, 0],
    [1136, 'place', { by: 0 }, { beside: 2 }],         // standing beside the road: stuck after 3.5 s
    [1400, 'place', { at: 0, by: 60 }, -2], [1400, 'turn', 1.911], [1400, 'keys', 1, 0, 0, 0, 0],      // across the road, turned a little less than counts as the wrong way
    [1490, 'keys', 0, 1, 0, 0, 0],
    [1560, 'keys', 0, 0, 0, 0, 0],
    [1600, 'place', { at: THIRD, by: -40 }, 0], [1600, 'keys', 1, 0, 0, 0, 0],      // through the first split
    [1900, 'place', { at: 2 * THIRD, by: -40 }, 0],    // through the second
    [2200, 'place', { at: 1, by: -40 }, 0],            // and over the finish line
  ] },
];

const STUBS = `
  const LOG = [];
  const el = () => ({ hidden: false, textContent: '', classList: { add() {}, remove() {}, toggle() {} }, firstElementChild: { getBoundingClientRect: () => ({}) }, getBoundingClientRect: () => ({}) });
  const $ = () => el();
  const window = { addEventListener() {}, innerWidth: 0, innerHeight: 0 }, document = { addEventListener() {}, hidden: false, fonts: { load: async () => {} } };
  const localStorage = { getItem: () => null, setItem() {} }, navigator = {}, requestAnimationFrame = () => {}, setTimeout = () => {}, location = { search: '' };
  const AU = {}, RD = { canvas: el(), cam: {} }, UI = { menus: { pause: {}, results: {}, select: {}, settings: {} }, cache: {} }, PT = { p: [] }, CAMS = ['chase', 'bonnet', 'cockpit'];
  const say = name => (...a) => { LOG.push([name, ...a]); };
  const hudMsg = say('msg'), hudCount = say('count'), hudSplit = say('split'), coSay = say('note'), audioBeep = say('beep'), audioHit = say('hit'), audioShift = say('shift');
  const hudNote = () => {}, hudCam = () => {}, hudUpdate = () => {}, showScreen = () => {}, showResults = () => {};
  const audioVolume = () => {}, audioMute = () => {}, audioQuiet = () => {}, audioInit = () => {}, audioTone = () => {}, audioUi = () => {}, audioUpdate = () => {};
  const setTextureFilter = () => {}, cameraDrive = () => {}, cameraRoadside = () => {}, emitFromCar = () => {}, updateParticles = () => {}, renderFrame = () => {};
  const buildStageList = () => {}, menuSel = () => {}, drawRoute = () => {}, uiKey = () => {};
`;

const HARNESS = `
{      // a block, so that no name here meets one of the game's
  const def = STAGES.find(d => d.id === STAGE_ID), st = generateStage(def);
  G.stages.push(st); G.opt = { auto: RACE.auto, aids: RACE.aids }; G.autoSkill = RACE.skill;
  startStage(0);
  const car = G.car, len = st.finishS - st.startS, PHASE = { countdown: 0, run: 1, finish: 2, results: 3 };
  const WHY = { 'BACK ON THE ROAD': 'driver', ROLLED: 'rolled', 'OFF THE ROAD': 'off-road' };

  // the car, as bake-reference.mjs hashes it, and then the race
  const buf = new Float64Array(N_STATE), raw = new Uint8Array(buf.buffer);
  function carState(c) {
    let k = 0;
    buf[k++] = c.pos[0]; buf[k++] = c.pos[1]; buf[k++] = c.pos[2]; buf[k++] = c.q[0]; buf[k++] = c.q[1]; buf[k++] = c.q[2]; buf[k++] = c.q[3];
    buf[k++] = c.vel[0]; buf[k++] = c.vel[1]; buf[k++] = c.vel[2]; buf[k++] = c.w[0]; buf[k++] = c.w[1]; buf[k++] = c.w[2];
    buf[k++] = c.steer; buf[k++] = c.steerAngle; buf[k++] = c.throttle; buf[k++] = c.brake; buf[k++] = c.handbrake ? 1 : 0; buf[k++] = c.gear; buf[k++] = c.shiftT; buf[k++] = c.rpm; buf[k++] = c.boost; buf[k++] = c.hold ? 1 : 0; buf[k++] = c.damage; buf[k++] = c.pull;
    buf[k++] = c.s; buf[k++] = c.d; buf[k++] = c.hint; buf[k++] = c.speed; buf[k++] = c.speedF; buf[k++] = c.slide; buf[k++] = c.spin; buf[k++] = c.air; buf[k++] = c.onGround;
    for (const w of c.wheel) { buf[k++] = w.omega; buf[k++] = w.angle; buf[k++] = w.comp; buf[k++] = w.load; buf[k++] = w.contact ? 1 : 0; buf[k++] = w.hint; buf[k++] = w.zone; buf[k++] = w.slip; buf[k++] = w.slipX; buf[k++] = w.slipY; buf[k++] = w.cpx; buf[k++] = w.cpy; buf[k++] = w.cpz; }
    if (k !== N_STATE) throw new Error('the state has ' + k + ' numbers, not ' + N_STATE);
    return raw;
  }
  const raceState = () => [PHASE[G.state], G.count, G.time, G.penalty, G.noteI, G.splits.length, G.flipT, G.idleT, G.wrongT, G.finishT, ...G.called.map(n => st.notes.indexOf(n))];
  const row = t => [t, ...raceState().slice(0, 10), car.s, car.d, car.speed, car.gear];

  // the actions, with their places in metres
  const actions = RACE.actions.map(a => a.slice()), todo = actions.slice();
  const act = a => {
    if (a[1] === 'keys') G.keys = { ArrowUp: !!a[2], ArrowDown: !!a[3], ArrowLeft: !!a[4], ArrowRight: !!a[5], Space: !!a[6] };
    else if (a[1] === 'key') onKey(a[2]);
    else if (a[1] === 'place') {
      if (typeof a[2] === 'object') a[2] = (a[2].at == null ? car.s : st.startS + len * a[2].at) + a[2].by;
      if (typeof a[3] === 'object') a[3] = roadAt(st, a[2]).hw + a[3].beside;
      placeCar(car, a[2], a[3]);
    } else if (a[1] === 'roof') { const q = roadAt(st, car.s); car.q = qFromHeading(Math.atan2(q.tx, -q.tz), [0, -1, 0]); car.pos[1] += 1.2; }
    else if (a[1] === 'turn') { const q = roadAt(st, car.s); car.q = qFromHeading(Math.atan2(q.tx, -q.tz) + a[2], [0, 1, 0]); }
    else throw new Error('no such action: ' + a[1]);
  };

  const h = createHash('sha256'), update = () => { h.update(carState(car)); h.update(new Uint8Array(Float64Array.from(raceState()).buffer)); };
  update();
  const events = [], checkpoints = [row(0)], at = { go: 0, finish: 0, done: 0 }, seen = { wrongWay: 0, stuck: 0, across: 0, said: {} };
  let t = 0, wrong = false, stuck = false, state = G.state, timeAtSplit = [];
  LOG.length = 0;
  while (t < RACE.maxTicks && !(at.done && t >= at.done + RACE.after)) {
    t++;
    while (todo.length && todo[0][0] === t) act(todo.shift());
    tick(STEP);
    // what the game asked the page to show and to sound, as events
    let count = null;
    for (const l of LOG) {
      if (l[0] === 'count') count = l[1];
      else if (l[0] === 'beep') events.push(l[1] ? [t, 'go'] : [t, 'count', +count]);
      else if (l[0] === 'note') events.push([t, 'note', l[1]]);
      else if (l[0] === 'hit') events.push([t, 'hit', l[1]]);
      else if (l[0] === 'shift') events.push([t, 'shift']);
      else if (l[0] === 'split' && l[1]) { timeAtSplit.push(G.time); events.push([t, 'split', G.splits.length, G.splits[G.splits.length - 1]]); }
      else if (l[0] === 'msg') {
        const m = /^(.*) · \\+5 S$/.exec(l[1]);
        if (m) events.push([t, 'reset', WHY[m[1]]]);
        seen.said[l[1]] = true;
      }
    }
    LOG.length = 0;
    if (G.state !== state) {
      state = G.state;
      if (state === 'run') at.go = t; else if (state === 'finish') { at.finish = t; events.push([t, 'finish', G.result.time]); } else if (state === 'results') { at.done = t; events.push([t, 'done']); }
    }
    // the two warnings, at the thresholds of the game (the display may hold one back while it shows another message)
    if (G.state === 'run') { const q = roadAt(st, car.s), along = car.fwd[0] * q.tx + car.fwd[2] * q.tz; if (along > -0.35 && along < -0.3 && car.speedF > 3) seen.across++; }
    const w = G.state === 'run' && G.wrongT > 1.2, s = G.state === 'run' && G.idleT > 3.5;
    if (w !== wrong) { wrong = w; events.push([t, 'wrong-way', w ? 1 : 0]); if (w) seen.wrongWay++; }
    if (s !== stuck) { stuck = s; events.push([t, 'stuck', s ? 1 : 0]); if (s) seen.stuck++; }
    update();
    if (t % RACE.checkpointEvery === 0) checkpoints.push(row(t));
  }
  if (todo.length) throw new Error('actions left over, from tick ' + todo[0][0]);
  return {
    actions, ticks: t, at, time: G.time, penalty: G.penalty, splits: G.splits.slice(), timeAtSplit,
    result: G.result && { time: G.result.time, penalty: G.result.penalty, rows: G.result.rows.map(r => [r.name, r.time]) },
    events, checkpoints, digest: h.digest('hex'), seen,
  };
}
`;

/** Runs the races for one stage. `sources` are Loose Gravel's headless files and its 12-main.js, in order. */
export function bakeRaces(stageId, sources, nState) {
  const out = [];
  for (const race of RACES.filter(r => r.stages === 'all' || r.stages.includes(stageId))) {
    const r = new Function('STAGE_ID', 'RACE', 'N_STATE', 'createHash', STUBS + sources.join('\n') + HARNESS)(stageId, race, nState, createHash);
    const fail = why => { throw new Error(stageId + ', race ' + race.name + ': ' + why); };
    // each race must do what it is there for
    if (!r.at.done || !r.result) fail('it did not come to a result in ' + race.maxTicks + ' ticks');
    if (r.result.time !== r.time + r.penalty) fail('the result is not the time and the penalties');
    if (r.result.rows.find(x => x[0] === 'YOU')[1] !== r.result.time) fail('the driver is not ranked with the result');
    if (r.splits.length !== 2 || r.splits.some((s, i) => s !== r.timeAtSplit[i] + r.penalty)) fail('a split is not the time and the penalties');
    if (race.name === 'autopilot' && (r.penalty !== 0 || !r.events.some(e => e[1] === 'note'))) fail('it took a penalty, or no pacenote was called');
    if (race.name === 'trouble') {
      const resets = r.events.filter(e => e[1] === 'reset').map(e => e[2]).join(' ');
      if (resets !== 'driver off-road rolled') fail('the resets were: ' + resets);
      if (r.penalty !== 15) fail('the penalty is ' + r.penalty);
      if (r.seen.wrongWay !== 1 || r.seen.stuck !== 1) fail('wrong way ' + r.seen.wrongWay + ' times, stuck ' + r.seen.stuck + ' times');
      if (r.seen.across < 30) fail('the car was across the road, fast, and just short of the wrong way for ' + r.seen.across + ' ticks only');
      if (!r.seen.said['WRONG WAY'] || !r.seen.said['PRESS R TO GET BACK ON THE ROAD']) fail('the display was not asked for both warnings');
      if (r.events.filter(e => e[1] === 'shift').length < 3) fail('the gearbox was not shifted by hand');
    }
    out.push({
      name: race.name, options: { aids: race.aids, auto: race.auto }, skill: race.skill, ticks: r.ticks, checkpointEvery: race.checkpointEvery,
      actions: r.actions, goTick: r.at.go, finishTick: r.at.finish, doneTick: r.at.done,
      time: r.time, penalty: r.penalty, splits: r.splits, standings: r.result.rows,
      events: r.events, checkpoints: r.checkpoints, digest: r.digest,
    });
  }
  return out;
}
