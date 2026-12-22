// The sound, played with WebAudio: mix.ts says what the driver hears, and this plays it, synthesised (no audio
// files). The co-driver speaks with the browser's speech synthesis, as if on the intercom, at the driver's level for
// it; the rest plays at the driver's level for the rest, and goes down by the driver's share while a call is said
// (game/prefs.ts; the speech is not in the graph, so it is lowered at the master, from the call's start to its end).
// The engine is the engine
// model (engine-model.ts) in an AudioWorklet (engine-worklet.ts) where the page gives its module and the browser can
// run it: its exhaust goes the way through the air, its firing the way through the car. Until the module is in, or
// where it cannot be, a synth of the firing and its orders plays in its place.
//
//   source ─┬─ body gain ─ low-pass (BODY_CUTOFF) ────────────────────┬─ master ─ compressor ─ speakers
//           └─ air gain ── high shelf and low-pass (the air outside) ──┘
//
// The tyres and the wind go to the high shelf through one pole more, the top they lose on the way into the cabin
// (CABIN_TOP). Wind, the wind in the trees and rolling roar lose more at ROAD_TOP. The roar and grit come in sprays (SPRAY).
//
// Nothing here touches the browser until start(), which the page calls when the player first presses a key: a
// browser lets a page make sound only after the player has done something on it. Where WebAudio or speech is
// missing, or throws, there is no sound and no error, and the race goes on.

import type { RaceEvent } from '../game/race.ts';
import type { Environment } from '../sim/environment.ts';
import type { Seen } from '../sim/physics.ts';
import { clamp } from '../sim/util.ts';
import { TOP } from './air.ts';
import { ENGINE_PROCESSOR, normalGains, type EngineVoice, type Gains } from './engine-model.ts';
import { BODY_CUTOFF, CABIN_TOP, ROAD_TOP, STRIP_SECONDS, fillStrip, GRAIN_Q, SPRAY, createMixer, firingPulses, heardOutside, onePole, sprayGains, type Band, type EngineSound, type Impact, type ImpactKind, type Mix, type Outdoors, type Paths, type Rolling, type Sprayed, type Tone } from './mix.ts';

export interface Sound {
  /** Starts the sound, or tries again if the browser held it back: call it from a key or a button press. */
  start(): void;
  /** Silent while the race is paused; the co-driver stops. */
  pause(on: boolean): void;
  /** Each frame: the car, the environment it drives in (under a dome, the dome's air), the seconds since the last
   *  frame, and the race's events since the last frame. It reads the events and leaves the list as it is. `outside`:
   *  the camera is outside the car, this many metres from it, and hears as a microphone there would (mix.ts:
   *  heardOutside); none, the driver in the seat. `out`: what blows where the listener is; none, still air. */
  update(car: Seen, env: Environment, dt: number, events: readonly RaceEvent[], outside?: number, out?: Outdoors): void;
  mute(on: boolean): void;
  readonly muted: boolean;
  /** The driver's levels (game/prefs.ts): the co-driver's and the other sounds', each 0 to 1, and how far the other
   *  sounds go down while the co-driver speaks, 0 to 1. */
  levels(l: Levels): void;
  /** For a new race: the co-driver stops, and if the sound was paused it goes on. */
  reset(): void;
  /** Whether the engine model plays: once the sound has started, this settles when its module is in (true) or will
   *  not be (false). An offline render waits for it. */
  ready(): Promise<boolean>;
}

export interface Levels { voice: number; rest: number; duck: number }

export interface SoundOptions {
  /** Makes the audio context: by default the browser's AudioContext. Null for none. */
  context?: (() => BaseAudioContext) | null;
  /** The speech synthesis: by default the browser's. Null for none. */
  speech?: SpeechSynthesis | null;
  /** The address of engine-worklet.ts as the page serves it. None: the synth plays the engine. */
  engine?: string | null;
}

/** The level of everything together, before the compressor. */
export const VOLUME = 0.35;
/** A call that has started and has not said that it ended after this long has ended, s: a browser that drops the
 *  end of an utterance would leave the other sounds down. Chosen: the longest call is a few words. */
const LONGEST_CALL = 8;
/** At most this many impacts are struck in one frame, and this many ring at once. */
const IMPACTS_PER_FRAME = 3, IMPACTS_AT_ONCE = 12;

export function createSound(options: SoundOptions = {}): Sound {
  const mixer = createMixer();
  let graph: Graph | null = null, voice: Voice | null = null, started = false, broken = false, paused = false, muted = false;
  // the levels, and for how long the co-driver has been speaking (−1: not speaking)
  let levels: Levels = { voice: 1, rest: 1, duck: 0 }, speaking = -1;
  /** Runs what touches WebAudio. If it throws, the sound stops for good, and nothing else does. */
  const run = (f: (g: Graph | null) => void): void => {
    if (broken) return;
    try { f(graph); } catch { broken = true; const g = graph; graph = null; g?.close(); }
  };
  const state = (): void => run(g => g?.state(paused, muted, levels.rest * (speaking >= 0 ? 1 - levels.duck : 1)));
  const spoke = (on: boolean): void => { if ((speaking >= 0) !== on) { speaking = on ? 0 : -1; state(); } };
  return {
    get muted() { return muted; },
    start() {
      if (!started) { started = true; voice = createVoice(options.speech !== undefined ? options.speech : browserSpeech(), spoke); }
      run(() => {
        if (graph) return;
        const ctx = options.context !== undefined ? options.context?.() ?? null : browserContext();
        if (ctx) graph = buildGraph(ctx, options.engine ?? null);
      });
      state();
    },
    pause(on) { paused = on; if (on) { voice?.stop(); speaking = -1; } state(); },
    mute(on) { muted = on; if (on) { voice?.stop(); speaking = -1; } state(); },
    reset() { mixer.reset(); voice?.stop(); speaking = -1; paused = false; state(); },
    levels(l) {
      levels = { voice: clamp(l.voice, 0, 1), rest: clamp(l.rest, 0, 1), duck: clamp(l.duck, 0, 1) };
      if (levels.voice === 0) { voice?.stop(); speaking = -1; }
      state();
    },
    ready() { return graph?.ready ?? Promise.resolve(false); },
    update(car, env, dt, events, outside, out) {
      if (!started || paused) return;
      let mix: Mix;
      try { mix = mixer.step(car, env, dt, events, out); if (outside !== undefined) mix = heardOutside(mix, outside); } catch { return; }
      if (!muted && levels.voice > 0 && mix.calls.length) voice?.say(mix.calls.join(', '), levels.voice);
      if (speaking >= 0 && (speaking += dt) > LONGEST_CALL) spoke(false);
      run(g => g?.apply(mix));
    },
  };
}

function browserContext(): BaseAudioContext | null {
  const g = globalThis as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
  const C = g.AudioContext ?? g.webkitAudioContext;
  return C ? new C({ latencyHint: 'interactive' }) : null;
}
const browserSpeech = (): SpeechSynthesis | null => (globalThis as { speechSynthesis?: SpeechSynthesis }).speechSynthesis ?? null;

// ---- the co-driver ----

interface Voice { say(text: string, volume: number): void; stop(): void }

/** The co-driver. `spoke` hears when a call starts to be said (true) and when it ends (false): the other sounds go
 *  down meanwhile. Only the newest call's end counts, as a call cancelled for a newer one may end after that has
 *  started. The browser's speech does not go through WebAudio, so its own volume is the co-driver's level. */
function createVoice(synth: SpeechSynthesis | null, spoke: (on: boolean) => void): Voice {
  let broken = !synth, chosen: SpeechSynthesisVoice | null | undefined, newest: SpeechSynthesisUtterance | null = null;
  const Utterance = (globalThis as { SpeechSynthesisUtterance?: typeof SpeechSynthesisUtterance }).SpeechSynthesisUtterance;
  if (!Utterance) broken = true;
  return {
    say(text, volume) {
      if (broken || !synth || !Utterance) return;
      try {
        // a call that waits behind the one being said when a new one comes is late, and so is the one being said:
        // the co-driver stops and calls the newest. The browser keeps the queue (`pending`), so nothing here can
        // miscount it when an engine says nothing, or reports the calls it cancelled.
        if (synth.pending) synth.cancel();
        if (chosen === undefined) {      // the voices come in late in some browsers: choose one once there are some
          const all = synth.getVoices();
          if (all.length) chosen = all.find(v => v.lang === 'en-GB') ?? all.find(v => v.lang.startsWith('en')) ?? null;
        }
        const u = new Utterance(text);
        u.lang = 'en-GB'; u.rate = 1.15; u.volume = volume;
        if (chosen) u.voice = chosen;
        newest = u;
        u.onstart = () => { if (newest === u) spoke(true); };
        u.onend = u.onerror = () => { if (newest === u) spoke(false); };
        synth.speak(u);
      } catch { broken = true; }
    },
    stop() {
      newest = null;
      if (!broken && synth) try { synth.cancel(); } catch { broken = true; }
    },
  };
}

// ---- the graph ----

interface Graph {
  readonly ready: Promise<boolean>;
  apply(mix: Mix): void;
  /** `level`: the other sounds' share of VOLUME, with the co-driver's speaking in it. */
  state(paused: boolean, muted: boolean, level: number): void;
  close(): void;
}

/** The two ways of a source: what goes into `input` comes through the car and through the air. */
interface Ways { input: GainNode; body: GainNode; air: GainNode }

/** How each impact sounds: a thump that falls from f0 to f1 Hz, and a crack of noise in a band; τ is how fast each
 *  dies away, s, and `crack` is the crack's share. */
const STRIKES: Record<ImpactKind, { thump: [f0: number, f1: number, tau: number]; noise: [freq: number, q: number, tau: number]; crack: number }> = {
  hit: { thump: [110, 45, 0.06], noise: [1800, 0.7, 0.03], crack: 0.65 },
  scrape: { thump: [70, 40, 0.05], noise: [600, 0.5, 0.08], crack: 0.75 },
  land: { thump: [85, 35, 0.08], noise: [300, 0.8, 0.03], crack: 0.35 },
  shift: { thump: [150, 90, 0.035], noise: [900, 1, 0.012], crack: 0.35 },
  click: { thump: [700, 600, 0.005], noise: [3200, 1.5, 0.004], crack: 0.5 },
  // a bang in the exhaust (anti-lag): a short, low thump with a crack over it
  pop: { thump: [190, 70, 0.018], noise: [1500, 0.8, 0.014], crack: 0.6 },
};

function buildGraph(ctx: BaseAudioContext, engineModule: string | null): Graph {
  const nyquist = ctx.sampleRate / 2, top = nyquist * 0.9, sources: AudioScheduledSourceNode[] = [], last = new WeakMap<AudioParam, number>();
  const hz = (f: number): number => clamp(f, 1, top);
  /** Moves a parameter to a value, smoothly; a value that is not a number is left out, as WebAudio would throw. */
  const set = (p: AudioParam, v: number, tau = 0.03): void => {
    if (!Number.isFinite(v)) return;
    const was = last.get(p);
    if (was !== undefined && Math.abs(v - was) <= 1e-4 * Math.abs(was) + 1e-6) return;
    last.set(p, v);
    p.setTargetAtTime(v, ctx.currentTime, tau);
  };
  const gain = (value = 0): GainNode => { const g = ctx.createGain(); g.gain.value = value; return g; };
  const filter = (type: BiquadFilterType, freq: number, q = Math.SQRT1_2): BiquadFilterNode => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = hz(freq); f.Q.value = q; return f; };

  const master = gain(0), squeeze = ctx.createDynamicsCompressor();
  squeeze.threshold.value = -18; squeeze.knee.value = 12; squeeze.ratio.value = 4; squeeze.attack.value = 0.005; squeeze.release.value = 0.25;
  master.connect(squeeze).connect(ctx.destination);
  const body = filter('lowpass', BODY_CUTOFF), shelf = filter('highshelf', 1000), airLow = filter('lowpass', TOP);
  body.connect(master); shelf.connect(airLow).connect(master);
  shelf.gain.value = 0;

  // the way into the cabin for the tyres and the wind: where a browser has no such filter, they keep their top
  const lowPass = (freq: number, into: AudioNode): AudioNode => {
    if (typeof ctx.createIIRFilter !== 'function') return into;
    const pole = onePole(freq, ctx.sampleRate);
    const node = ctx.createIIRFilter(pole.feedforward, pole.feedback);
    node.connect(into);
    return node;
  };
  const cabin = lowPass(CABIN_TOP, shelf), road = lowPass(ROAD_TOP, cabin);
  const ways = (air: AudioNode = shelf): Ways => {
    const w = { input: gain(1), body: gain(), air: gain() };
    w.input.connect(w.body).connect(body); w.input.connect(w.air).connect(air);
    return w;
  };
  const setWays = (w: Ways, p: Paths, k = 1): void => { set(w.body.gain, p.body * k); set(w.air.gain, p.air * k); };

  // white noise, two seconds of it, which each source loops from its own place
  const noise = ctx.createBuffer(1, Math.round(ctx.sampleRate * 2), ctx.sampleRate), data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const noiseSource = (): AudioBufferSourceNode => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; return s; };
  /** Starts a source that runs as long as the sound does; noise from a place of its own in the buffer. */
  const play = (s: AudioScheduledSourceNode, noisy = false): void => { if (noisy) (s as AudioBufferSourceNode).start(0, Math.random() * 2); else s.start(); sources.push(s); };
  /** A band of noise passes power in proportion to its width: this makes up for it, so that a band's gain is its
   *  loudness whatever its width. */
  const makeUp = (freq: number, q: number): number => Math.min(30, Math.sqrt(nyquist / Math.max(1, Math.PI / 2 * freq / q)));
  /** A band of noise; `air` is where its way through the air goes. */
  const band = (air: AudioNode = shelf): ((b: Band) => void) => {
    const s = noiseSource(), f = filter('bandpass', 1000), w = ways(air);
    s.connect(f).connect(w.input); play(s, true);
    return b => { set(f.frequency, hz(b.freq)); set(f.Q, b.q); setWays(w, b, makeUp(b.freq, b.q)); };
  };
  // the sprays' wandering gain, a loop that each sprayed band plays from its own place
  const sprayLength = Math.round(ctx.sampleRate * SPRAY.seconds), sprays = ctx.createBuffer(1, sprayLength, ctx.sampleRate);
  sprays.getChannelData(0).set(sprayGains(sprayLength, ctx.sampleRate));
  /** A band of noise whose level comes in sprays: its gain is the steady share plus the sprayed share times the loop. */
  const sprayed = (air: AudioNode): ((b: Sprayed) => void) => {
    const s = noiseSource(), f = filter('bandpass', 1000), level = gain(1), w = ways(air), loop = ctx.createBufferSource(), share = gain();
    loop.buffer = sprays; loop.loop = true;
    s.connect(f).connect(level).connect(w.input); loop.connect(share).connect(level.gain);
    play(s, true); loop.start(0, Math.random() * SPRAY.seconds); sources.push(loop);
    return b => {
      set(f.frequency, hz(b.freq)); set(f.Q, b.q); setWays(w, b, makeUp(b.freq, b.q));
      const k = clamp(b.spray, 0, 1);
      set(level.gain, 1 - k); set(share.gain, k);
    };
  };
  const tone = (wave?: PeriodicWave, air: AudioNode = shelf): { osc: OscillatorNode; w: Ways; apply: (t: Tone) => void } => {
    const osc = ctx.createOscillator(), w = ways(air);
    if (wave) osc.setPeriodicWave(wave);
    osc.connect(w.input); play(osc);
    return { osc, w, apply: t => { set(osc.frequency, hz(t.freq), 0.02); setWays(w, t); } };
  };

  // ---- the engine: the firing and its orders, rich under load and soft off it, through a low-pass that the load
  // opens; and the grain of the combustion, a band of noise that comes in a burst with each firing: its gain is
  // the grain's level, and a pulse at each firing (firingPulses) moves it from nothing between the firings to more
  // at each one ----
  const engine = ways(), engineSum = gain(1), engineTone = filter('lowpass', 1000, 0.9);
  engineSum.connect(engineTone).connect(engine.input);
  const rich = ctx.createOscillator(), soft = ctx.createOscillator(), richGain = gain(), softGain = gain();
  rich.connect(richGain).connect(engineSum); soft.connect(softGain).connect(engineSum);
  const grain = noiseSource(), grainBand = filter('bandpass', 500, GRAIN_Q), grainGain = gain();
  grain.connect(grainBand).connect(grainGain).connect(engineSum);
  const pulse = ctx.createOscillator(), pulseDepth = gain();
  pulse.connect(pulseDepth).connect(grainGain.gain);
  let cylinders = 0, depth = 0;

  // ---- the engine model, where the module is in: a node for each engine's voice, its exhaust through the air and its
  // firing through the car; the synth above is silent while it plays, and plays again if it fails ----
  const Worklet = (globalThis as { AudioWorkletNode?: typeof AudioWorkletNode }).AudioWorkletNode;
  let modelIn = false, modelFailed = false;
  let model: { voice: EngineVoice; node: AudioWorkletNode; parts: AudioNode[]; exhaust: GainNode; mounts: GainNode; rpm?: AudioParam; charge?: AudioParam; burn?: AudioParam } | null = null;
  let ready: Promise<boolean> = Promise.resolve(false);
  if (engineModule && Worklet) {
    try { ready = ctx.audioWorklet.addModule(engineModule).then(() => (modelIn = true), () => false); } catch { /* no worklets here */ }
  }
  const gainsOf = new WeakMap<EngineVoice, Gains>();
  /** Retires the model's node: an error that it raises later does not touch its successor, and its processor stops
   *  and closes its port (engine-worklet.ts), so that both can go. */
  const dropModel = (): void => {
    if (!model) return;
    const m = model;
    model = null;
    m.node.onprocessorerror = null;
    try { m.node.port.postMessage('stop'); } catch { /* closed already */ }
    for (const n of m.parts) n.disconnect();
  };
  /** Makes the model's node for an engine's voice if there is none for it, starting at its revs, charge and burn:
   *  false where the model cannot play. */
  const useModel = (e: EngineSound): boolean => {
    const voice = e.voice;
    if (!voice || !modelIn || modelFailed || !Worklet) { dropModel(); return false; }
    if (model?.voice === voice) return true;
    dropModel();
    let gains = gainsOf.get(voice);
    if (!gains) { gains = normalGains(voice, ctx.sampleRate); gainsOf.set(voice, gains); }
    let node: AudioWorkletNode;
    // a node that cannot be made leaves the synth to play, and the rest of the sound as it is
    try { node = new Worklet(ctx, ENGINE_PROCESSOR, { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2], processorOptions: { voice, gains } }); } catch { modelFailed = true; return false; }
    const split = ctx.createChannelSplitter(2), exhaust = gain(), mounts = gain();
    node.connect(split); split.connect(exhaust, 0); split.connect(mounts, 1);
    exhaust.connect(shelf); mounts.connect(body);
    node.onprocessorerror = () => { if (model?.node !== node) return; modelFailed = true; dropModel(); };
    const params = node.parameters, rpm = params.get('rpm'), charge = params.get('charge'), burn = params.get('burn');
    // the first block already has the engine as it is, not the parameters' defaults
    for (const [p, v] of [[rpm, e.rpm], [charge, e.charge], [burn, e.burn]] as const) if (p && Number.isFinite(v)) p.value = v;
    model = { voice, node, parts: [node, split, exhaust, mounts], exhaust, mounts, rpm, charge, burn };
    return true;
  };

  const turbo = tone();
  // ---- the electric car: a whine for each motor, the inverter's tone and its two sidebands ----
  // ---- their way through the air is softer in dense air (mix.ts: motorTop): at half the sample rate the filter passes all ----
  const motorSoft = filter('lowpass', TOP); motorSoft.frequency.value = nyquist; motorSoft.connect(shelf);
  const whine = motorWave(ctx), motors = [tone(whine, motorSoft), tone(whine, motorSoft)];
  const inverter = ways(motorSoft), carrier = ctx.createOscillator(), below = ctx.createOscillator(), above = ctx.createOscillator(), sideGain = gain(0.5);
  carrier.connect(inverter.input); below.connect(sideGain); above.connect(sideGain); sideGain.connect(inverter.input);
  const squeal = band(cabin), scrub = band(), grit = sprayed(cabin), roar = sprayed(road), rumble = band(), wind = band(road);
  // ---- what blows where the listener is: in the trees, and along the ground ----
  const leaves = band(road), drift = sprayed(cabin);
  // ---- a fan car's fans: their blades' tone with its orders, and the rush of their air ----
  const fanBlades = tone(fanWave(ctx)), fanRush = band(cabin);
  for (const s of [rich, soft, pulse, carrier, below, above]) play(s);
  play(grain, true);

  // Each tyre excites a narrow band of its own. Tap the noise loop at different offsets, in seconds.
  const tread = [0.21, 0.83, 1.22, 1.76].map(offset => {
    const s = noiseSource(), f = filter('bandpass', 900, 24), amp = gain();
    s.connect(f).connect(amp).connect(cabin);
    s.start(0, offset); sources.push(s);
    return (b: Band): void => {
      set(f.frequency, hz(b.freq), 0.019); set(f.Q, b.q);
      set(amp.gain, b.air * makeUp(b.freq, b.q));
    };
  });

  // The front and rear axles roll over different strips. Changing playback rate spreads the noise
  // power over a different bandwidth, so compensate in amplitude by the square root of the rate.
  const texture = [0, 1].map(axle => {
    const strip = ctx.createBuffer(1, Math.round(ctx.sampleRate * STRIP_SECONDS), ctx.sampleRate);
    fillStrip(strip.getChannelData(0), ctx.sampleRate, axle);
    const s = ctx.createBufferSource(), f = filter('bandpass', 700, 1.05), amp = gain();
    s.buffer = strip; s.loop = true;
    s.connect(f).connect(amp).connect(road); play(s);
    return (b: Rolling): void => {
      set(s.playbackRate, b.rate); set(f.frequency, hz(b.freq)); set(f.Q, b.q);
      set(amp.gain, b.air * Math.sqrt(b.rate) * makeUp(b.freq, b.q), 0.015);
    };
  });

  let ringing = 0;
  const strike = (i: Impact): void => {
    if (ringing >= IMPACTS_AT_ONCE) return;
    const t = ctx.currentTime, s = STRIKES[i.kind], w = ways(), [f0, f1, tauT] = s.thump, [nf, nq, tauN] = s.noise;
    w.body.gain.value = i.body; w.air.gain.value = i.air;
    const thump = ctx.createOscillator(), thumpEnv = gain(), crack = noiseSource(), crackBand = filter('bandpass', nf, nq), crackEnv = gain();
    thump.frequency.setValueAtTime(hz(f0), t); thump.frequency.exponentialRampToValueAtTime(hz(f1), t + 3 * tauT);
    thumpEnv.gain.setValueAtTime(0, t); thumpEnv.gain.linearRampToValueAtTime(1 - s.crack, t + 0.003); thumpEnv.gain.setTargetAtTime(0, t + 0.003, tauT);
    crackEnv.gain.setValueAtTime(0, t); crackEnv.gain.linearRampToValueAtTime(s.crack * makeUp(nf, nq), t + 0.002); crackEnv.gain.setTargetAtTime(0, t + 0.002, tauN);
    thump.connect(thumpEnv).connect(w.input); crack.connect(crackBand).connect(crackEnv).connect(w.input);
    const end = t + 0.01 + 7 * Math.max(tauT, tauN);
    thump.start(t); thump.stop(end); crack.start(t, Math.random() * 1.5); crack.stop(end);
    ringing++;
    thump.onended = () => { ringing--; for (const n of [thump, thumpEnv, crack, crackBand, crackEnv, w.input, w.body, w.air]) n.disconnect(); };
  };

  return {
    ready,
    apply(mix) {
      set(shelf.frequency, hz(mix.air.shelfHz)); set(shelf.gain, mix.air.shelfDb); set(airLow.frequency, hz(mix.air.cutoff));
      const e = mix.engine, modelled = useModel(e);
      if (model && modelled) {
        if (model.rpm) set(model.rpm, e.rpm, 0.015);
        if (model.charge) set(model.charge, e.charge, 0.02);
        if (model.burn) set(model.burn, e.burn, 0.01);
        set(model.exhaust.gain, e.model.air); set(model.mounts.gain, e.model.body);
      }
      if (e.cylinders !== cylinders) {
        cylinders = e.cylinders;
        if (cylinders > 0) {
          rich.setPeriodicWave(engineWave(ctx, cylinders, true)); soft.setPeriodicWave(engineWave(ctx, cylinders, false));
          const p = firingPulses(cylinders);
          pulse.setPeriodicWave(ctx.createPeriodicWave(p.real, p.imag)); depth = p.depth;
        }
      }
      set(rich.frequency, hz(e.cycle), 0.015); set(soft.frequency, hz(e.cycle), 0.015); set(pulse.frequency, hz(e.cycle), 0.015);
      set(richGain.gain, 0.25 + 0.75 * e.load); set(softGain.gain, 1 - 0.75 * e.load);
      const g = e.grain * makeUp(e.grainHz, GRAIN_Q);
      set(grainBand.frequency, hz(e.grainHz)); set(grainGain.gain, g); set(pulseDepth.gain, g * depth);
      set(engineTone.frequency, hz(e.tone));
      setWays(engine, e, modelled ? 0 : 1);
      turbo.apply(mix.turbo);
      motors[0]!.apply({ freq: mix.motors[0].whine, body: mix.motors[0].body, air: mix.motors[0].air });
      motors[1]!.apply({ freq: mix.motors[1].whine, body: mix.motors[1].body, air: mix.motors[1].air });
      set(motorSoft.frequency, Math.min(mix.air.motorTop, nyquist));
      const inv = mix.inverter;
      set(carrier.frequency, hz(inv.carrier)); set(below.frequency, hz(inv.carrier - inv.spread)); set(above.frequency, hz(inv.carrier + inv.spread));
      setWays(inverter, inv);
      for (let i = 0; i < tread.length; i++) tread[i]!(mix.tread[i]!);
      for (let i = 0; i < texture.length; i++) texture[i]!(mix.texture[i]!);
      squeal(mix.squeal); scrub(mix.scrub); grit(mix.grit); roar(mix.roar); rumble(mix.rumble); wind(mix.wind); leaves(mix.leaves); drift(mix.drift);
      fanBlades.apply(mix.fanBlades); fanRush(mix.fanRush);
      for (const i of mix.impacts.slice(0, IMPACTS_PER_FRAME)) strike(i);
    },
    state(paused, muted, level) {
      const live = ctx as AudioContext;
      if (typeof live.close === 'function') (paused ? live.suspend() : live.resume()).catch(() => {});
      set(master.gain, muted ? 0 : VOLUME * level, 0.05);
    },
    close() {
      dropModel();
      for (const s of sources) try { s.stop(); } catch { /* it had not started */ }
      const live = ctx as AudioContext;
      try { if (typeof live.close === 'function') live.close().catch(() => {}); } catch { /* closed already */ }
    },
  };
}

/** One cycle of a four-stroke engine with n cylinders, as the harmonics of rpm/120: each n-th is an order of the
 *  firing, the strongest; the rest are there a little, as the cylinders are not quite alike. Rich is the engine
 *  under load, with more of the high orders. */
function engineWave(ctx: BaseAudioContext, n: number, rich: boolean): PeriodicWave {
  const K = n * 24, real = new Float32Array(K + 1), imag = new Float32Array(K + 1);
  for (let k = 1; k <= K; k++) {
    const order = k / n, firing = k % n === 0;
    const a = firing ? order ** (rich ? -0.9 : -1.6) : (rich ? 0.18 : 0.09) / Math.max(1, order);
    const phase = firing ? 0 : k * 2.39996;      // the golden angle: phases that do not line up
    real[k] = a * Math.cos(phase); imag[k] = a * Math.sin(phase);
  }
  return ctx.createPeriodicWave(real, imag);
}

/** A fan's tone, as the harmonics of its blades' passing: the blade-pass tone, and its orders weaker (chosen). */
function fanWave(ctx: BaseAudioContext): PeriodicWave {
  const orders = [0, 1, 0.45, 0.2, 0.1], real = new Float32Array(orders.length), imag = new Float32Array(orders);
  return ctx.createPeriodicWave(real, imag);
}

/** A motor's whine, as the harmonics of its electrical frequency: the forces between the stator and the rotor at
 *  twice it, the torque ripple of a three-phase drive at six and twelve times it, and a little of the rest. */
function motorWave(ctx: BaseAudioContext): PeriodicWave {
  const orders: Record<number, number> = { 1: 0.3, 2: 1, 3: 0.08, 4: 0.15, 6: 0.55, 12: 0.3, 18: 0.1, 24: 0.06 };
  const K = 24, real = new Float32Array(K + 1), imag = new Float32Array(K + 1);
  for (let k = 1; k <= K; k++) imag[k] = orders[k] ?? 0;
  return ctx.createPeriodicWave(real, imag);
}
