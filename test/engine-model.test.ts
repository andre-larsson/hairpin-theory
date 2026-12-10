// The engine model (src/audio/engine-model.ts), held to the laws it is made of: the slider-crank, the isentropic
// expansion of the gas as the exhaust valve opens and the gas that the piston pushes out after it, choked flow, the
// speed of sound in the hot gas down the pipes, the resonances of a pipe open at both ends, and what an even firing
// order and the pipes' lengths leave in the spectrum.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EVO, HEAT, IVC, NORMAL_RMS, REFERENCE, blowdown, createEngineModel, createTail, cylinderOf, emptied, pipeSpeed, pipeTemperature, pistonAt, valveArea, volumeAt,
  type EngineInput, type EngineVoice, type ModelOptions,
} from '../src/audio/engine-model.ts';
import { DEFAULT_ENGINE_VOICE, ENGINE_VOICES } from '../src/audio/voices.ts';

const RATE = 48000;
const ALL: [string, EngineVoice][] = [...Object.entries(ENGINE_VOICES), ['default', DEFAULT_ENGINE_VOICE]];
const near = (a: number, b: number, rel: number, what: string): void => assert.ok(Math.abs(a - b) <= rel * Math.abs(b), `${what}: ${a} against ${b}`);
/** One cylinder, its pipe `pipe` m long to where the pipes meet. */
const single = (pipe = 0.5): EngineVoice => ({ ...DEFAULT_ENGINE_VOICE, firing: [0], primary: [pipe], group: [0], groupPipe: [0] });
const PURE: ModelOptions = { jitter: false, spread: false };

/** Runs a model at a steady input for `settle` s, then `n` samples more: the exhaust, and what the tap saw. */
function run(voice: EngineVoice, input: EngineInput, n: number, options: ModelOptions = PURE, settle = 0.6): { air: Float64Array; merged: number[]; torque: number[] } {
  const merged: number[] = [], torque: number[] = [];
  let taking = false;
  const m = createEngineModel(voice, RATE, { ...options, tap: (q, t) => { if (taking) { merged.push(q); torque.push(t); } } });
  const block = 128, a = new Float32Array(block), b = new Float32Array(block), air = new Float64Array(n);
  for (let i = 0; i < Math.round(settle * RATE); i += block) m.render(a, b, 0, block, input);
  taking = true;
  for (let i = 0; i < n; i += block) {
    const k = Math.min(block, n - i);
    m.render(a, b, 0, k, input);
    for (let j = 0; j < k; j++) air[i + j] = a[j]!;
  }
  return { air, merged, torque };
}

/** The power of each harmonic of a signal that repeats every `period` samples, from the 1st to the `most`th, over all
 *  of it (a whole number of periods). */
function lines(x: Float64Array, period: number, most: number): number[] {
  const out: number[] = [];
  for (let k = 1; k <= most; k++) {
    let re = 0, im = 0;
    for (let i = 0; i < x.length; i++) { const w = 2 * Math.PI * k * i / period; re += x[i]! * Math.cos(w); im -= x[i]! * Math.sin(w); }
    out.push(re * re + im * im);
  }
  return out;
}
const share = (p: number[], which: (k: number) => boolean): number => p.reduce((s, v, i) => s + (which(i + 1) ? v : 0), 0) / p.reduce((s, v) => s + v, 0);

test('the slider-crank: the clearance at the top, and the swept volume more at the bottom, as the compression ratio says; as much at IVC as at EVO', () => {
  for (const [id, v] of ALL) {
    const c = cylinderOf(v), swept = Math.PI / 4 * v.bore ** 2 * v.stroke, clearance = swept / (v.compression - 1);
    near(volumeAt(c, 0), clearance, 1e-12, id + ' at the top');
    near(volumeAt(c, 180), clearance + swept, 1e-12, id + ' at the bottom');
    near(volumeAt(c, 180) / volumeAt(c, 0), v.compression, 1e-12, id + ' compression');
    near(volumeAt(c, EVO), volumeAt(c, IVC), 1e-12, id + ' IVC and EVO');
    // dx is how fast x grows with the angle: as a central difference says
    for (const deg of [10, 47, 90, 133, 200, 300]) {
      const h = 1e-3, slope = (pistonAt(c, deg + h).x - pistonAt(c, deg - h).x) / (2 * h * Math.PI / 180);
      near(pistonAt(c, deg).dx, slope, 1e-6, `${id} dx at ${deg}°`);
    }
  }
});

test('each cycle a cylinder blows down the gas that expands isentropically from its pressure as the valve opens to the pipe\'s, and the piston pushes out its swept volume', () => {
  const v = single(), c = cylinderOf(v), swept = Math.PI / 4 * v.bore ** 2 * v.stroke, rpm = 3000, cycle = RATE * 120 / rpm, cycles = 6;
  for (const [charge, burn] of [[1, 1], [0.3, 1], [0.6, 0.5], [1, 0], [0.3, 0]] as const) {
    const { merged } = run(v, { rpm, charge, burn }, cycle * cycles);
    const each = merged.reduce((s, q) => s + q, 0) / RATE / cycles;
    // p V^γ is constant: the gas that was V at P is V P^(1/γ) at the pipe's pressure, which is 1
    const pressure = charge * (1 + HEAT * burn), down = volumeAt(c, EVO) * (pressure ** (1 / 1.3) - 1);
    near(each, down + swept, 0.01, `charge ${charge}, burn ${burn}: the gas out in a cycle, m³`);
    // with the fuel cut and the throttle closed, the cylinder opens below the pipe's pressure, and the pipe's gas flows in
    if (pressure < 1) assert.ok(Math.min(...merged) < -0.2 * swept * rpm / 60, 'the gas flows back into the cylinder');
  }
});

test('the gas blows down as choked flow empties a volume, at the rate A c Φ / V through the valves\' curtain, as they lift', () => {
  for (const [id, v] of ALL) {
    const c = cylinderOf(v), d = 0.34 * v.bore;
    near(valveArea(v), 0.6 * 2 * Math.PI * d * 0.31 * d, 1e-12, id + ' area');
    const gamma = 1.3, phi = (2 / (gamma + 1)) ** ((gamma + 1) / (2 * (gamma - 1))), hot = 1650, speed = Math.sqrt(gamma * 287 * hot);
    near(blowdown(v, c, 5, hot, 600).tau, volumeAt(c, EVO) / (valveArea(v) * speed * phi), 1e-12, id + ' τ');
    // flowing back in, the gas is the pipe's
    near(blowdown(v, c, 0.3, hot, 600).tau, volumeAt(c, EVO) / (valveArea(v) * 600 * phi), 1e-12, id + ' τ back');
  }
  // as the valve lifts (a smoothstep over `rise`), the rate grows with its area: what has gone is ∫ lift/τ dt
  const rise = 0.004, tau = 0.0015, lift = (x: number) => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
  let sum = 0;
  const dt = 1e-6;
  for (let t = 0; t <= 0.01 + 1e-12; t += dt) {
    if (Math.abs(t / 0.001 - Math.round(t / 0.001)) < 1e-6) near(emptied(t, rise, tau), sum, 1e-3, `at ${(t * 1000).toFixed(0)} ms`);
    sum += (lift((t + dt / 2) / rise) / tau) * dt;
  }
});

test('the pulses take as long down the pipes as sound takes in the hot gas, √(γRT)', () => {
  for (const [pipe, charge, burn] of [[1, 1, 1], [3, 1, 1], [3, 0.3, 0]] as const) {
    const v = single(pipe), rpm = 3000, t = 600 + 550 * burn * Math.min(1, charge), c = Math.sqrt(1.33 * 287 * t);
    assert.equal(pipeTemperature(charge, burn), t);
    near(pipeSpeed(t), c, 1e-12, 'the speed of sound');
    const { merged } = run(v, { rpm, charge, burn }, RATE * 120 / rpm, PURE, 0);
    // the cylinder fires at 0° and the crank starts there: its valve opens at EVO, in the sample (counted from 0)
    // before the pulse's first
    const opens = Math.ceil(EVO / (rpm * 6 / RATE)), arrives = opens + pipe / c * RATE;
    const first = merged.findIndex(q => Math.abs(q) > 1e-9);
    assert.ok(Math.abs(first - arrives) <= 1, `a ${pipe} m pipe: the pulse arrives at sample ${first}, sound in the gas at ${arrives.toFixed(1)}`);
  }
});

test('the tail pipe rings at the resonances of a pipe open at both ends, k c / 2L, and between them it does not', () => {
  const length = 2, c = 500, n = 16384, tail = createTail(length, 0.055, RATE), h = new Float64Array(n);
  for (let i = 0; i < n; i++) h[i] = tail.step(i === 0 ? 1 : 0, c);
  const gain = (f: number): number => {
    let re = 0, im = 0;
    for (let i = 0; i < n; i++) { const w = 2 * Math.PI * f * i / RATE; re += h[i]! * Math.cos(w); im -= h[i]! * Math.sin(w); }
    return Math.hypot(re, im);
  };
  const grid: number[] = [];
  for (let f = 40; f <= 700; f += 1) grid.push(gain(f));
  const peaks: number[] = [];
  for (let i = 1; i < grid.length - 1; i++) if (grid[i]! > grid[i - 1]! && grid[i]! >= grid[i + 1]!) peaks.push(40 + i);
  const step = c / (2 * length);
  assert.deepEqual(peaks.map(f => Math.round(f / step)), [1, 2, 3, 4, 5], 'one peak at each resonance: ' + peaks.join(', '));
  for (const [k, f] of peaks.entries()) near(f, (k + 1) * step, 0.03, `resonance ${k + 1}`);
  assert.ok(gain(step) / gain(1.5 * step) > 2.5, 'a resonance stands well over the trough after it');
});

test('an even-firing four with pipes of equal length sounds only at the firing frequency and its orders; cylinders that differ, or pipes that do not match, add the orders between', () => {
  const rpm = 6000, period = RATE * 120 / rpm, input = { rpm, charge: 1, burn: 1 };      // one cycle, two turns: 960 samples
  const front = ENGINE_VOICES.front!, firing = (k: number): boolean => k % 4 === 0;
  const even = lines(run(front, input, period * 8).air, period, 48);
  assert.ok(1 - share(even, firing) < 1e-9, 'the equal 4-2-1: nothing between the firing orders: ' + (1 - share(even, firing)));
  const spread = lines(run(front, input, period * 8, { jitter: false }).air, period, 48);
  assert.ok(1 - share(spread, firing) > 1e-5, 'cylinders that burn a little differently: ' + (1 - share(spread, firing)));
  const rally = lines(run(ENGINE_VOICES['rally-car']!, input, period * 8).air, period, 48);
  assert.ok(1 - share(rally, firing) > 1e-4, 'primaries of 0.30 and 0.38 m: ' + (1 - share(rally, firing)));
});

test('a V6 whose banks take turns: its banks\' pipes of equal length leave only the firing orders, and of unequal length each bank\'s own, at 1.5 times the crank', () => {
  const rpm = 6000, period = RATE * 120 / rpm, input = { rpm, charge: 1, burn: 1 }, v6 = ENGINE_VOICES.classic!;
  const equal = lines(run({ ...v6, groupPipe: [1.1, 1.1] }, input, period * 8).air, period, 48);
  assert.ok(1 - share(equal, k => k % 6 === 0) < 1e-9, 'equal: nothing between the firing orders');
  const unequal = lines(run(v6, input, period * 8).air, period, 48);
  // a bank fires three times in a cycle: its orders are the cycle's 3rd, 9th, 15th… (1.5, 4.5, 7.5… times the crank)
  const bank = share(unequal, k => k % 6 === 3), firing = share(unequal, k => k % 6 === 0);
  assert.ok(bank > 0.01 * firing, `unequal: each bank's own orders, ${bank} of the power against ${firing}`);
  assert.ok(share(unequal, k => k % 3 !== 0) < 1e-9, 'and nothing else');
});

test('the exhaust and the firing are NORMAL_RMS at the reference, louder with the charge and the revs, silent when the engine stops, and every sample a number', () => {
  for (const [id, v] of ALL) {
    const at = (input: EngineInput, k: 'air' | 'body' = 'air'): number => {
      const m = createEngineModel(v, RATE, PURE), n = RATE / 4, a = new Float32Array(n), b = new Float32Array(n);
      for (let i = 0; i < 3; i++) m.render(a, b, 0, n, input);
      const x = k === 'air' ? a : b;
      return Math.sqrt(x.reduce((s, y) => s + y * y, 0) / n);
    };
    near(at(REFERENCE), NORMAL_RMS, 0.02, id + ' exhaust at the reference');
    near(at(REFERENCE, 'body'), NORMAL_RMS, 0.02, id + ' firing at the reference');
    // with the throttle open, louder than closed (where the piston's pumping can outweigh a small blowdown, whose
    // pulses fill the gaps between the pumping's: so not at every step)
    for (const rpm of [1000, 3000, 6000]) {
      const closed = at({ rpm, charge: 0.25, burn: 1 }), levels = [0.6, 1, 1.7].map(charge => at({ rpm, charge, burn: 1 }));
      assert.ok(levels.every((l, i) => i === 0 || l > levels[i - 1]!) && levels[1]! > 1.4 * closed, `${id} at ${rpm} rpm, louder with the charge: ${closed.toFixed(3)}, ${levels.map(l => l.toFixed(3))}`);
    }
    const revs = [1000, 2000, 4000, 6000].map(rpm => at({ rpm, charge: 1, burn: 1 }));
    assert.ok(revs.every((l, i) => i === 0 || l > revs[i - 1]!), `${id} with the throttle open, louder with the revs: ${revs.map(l => l.toFixed(3))}`);
    assert.ok(at({ rpm: 0, charge: 1, burn: 1 }) < 1e-6 && at({ rpm: 0, charge: 1, burn: 1 }, 'body') < 1e-6, id + ' stopped');
    // through sudden changes over what mix.ts can ask (revs to past the highest redline, a charge to past full boost),
    // none is far out; and beyond it, and with what is not a number, every sample is still a number
    const m = createEngineModel(v, RATE), n = RATE / 20, a = new Float32Array(n), b = new Float32Array(n);
    let most = 0;
    for (const rpm of [0, 800, 4000, 9500]) for (const charge of [0.25, 1, 1.7]) for (const burn of [0, 1]) {
      m.render(a, b, 0, n, { rpm, charge, burn });
      for (let i = 0; i < n; i++) most = Math.max(most, Math.abs(a[i]!), Math.abs(b[i]!));
    }
    assert.ok(most < 16 * NORMAL_RMS, `${id}: the loudest sample is ${(most / NORMAL_RMS).toFixed(1)} times NORMAL_RMS`);
    for (const rpm of [20000, NaN, -5, 3000]) for (const charge of [0, 4, NaN]) for (const burn of [1.5, NaN]) {
      m.render(a, b, 0, n, { rpm, charge, burn });
      assert.ok(a.every(Number.isFinite) && b.every(Number.isFinite), `${id} at ${rpm} rpm, charge ${charge}, burn ${burn}`);
    }
  }
});
