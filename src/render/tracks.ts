// The marks that the wheels leave on the ground: on loose ground (gravel, snow, a soil) wherever a wheel rolls, and
// darker where its tread slides and digs; on a hard road only where the tread slides, as rubber, and none of that in
// the wet. Numbers and typed arrays only: a ring of quads, each from where a wheel was to where it is, which gl.ts
// draws as a darkening of the ground. The marks tell the driver what the ground is and where the grip went; they are
// for the eye, and the physics knows nothing of them. Each strength here is chosen.

import type { Seen } from '../sim/physics.ts';
import { clamp, smooth } from '../sim/util.ts';

/** The most quads kept: with four wheels and a quad each TRACK_STEP, the last 600 m or so of the drive. */
export const MAX_MARKS = 8192;
/** A wheel lays a quad when it has moved this far, m. */
export const TRACK_STEP = 0.3;
/** Half the width of a mark, m (chosen: a tyre about 0.2 m wide), and how far over the ground it is drawn, m. */
export const TRACK_HALF = 0.1, TRACK_LIFT = 0.025;
/** A car that moves further than this between two frames was put there (a start, a reset, a replay sought): the marks
 *  are of another drive, and go. */
export const TRACK_JUMP = 3;
/** How much of the ground's light a mark takes at its darkest, by the ground; and on loose ground, the share of that
 *  which a wheel leaves by rolling alone. */
// (2026-12-11, after the user saw them: a wheel that rolls only disturbs the ground, a tenth of its light on gravel
// where it was a quarter; the dark marks are a slide's. 2026-12-14, as the user asked, "make tire tracks less dark":
// every strength 0.6 of what it was, gravel 0.4, snow 0.28, grass 0.3, rubber and a rut 0.5. A rear wheel in a front
// wheel's mark darkens it again, so a slide's mark on gravel takes 1 − (1 − 0.24)² = 0.42 of the light, where it took
// 0.64.)
export const MARK = { gravel: 0.24, snow: 0.17, grass: 0.18, rubber: 0.3, rolling: 0.25, rut: 0.3 } as const;
/** On soft ground (a soil), in loose stuff (deep snow, a verge) and in mud a wheel leaves a rut as deep as it sank
 *  (Wheel.sink), whose walls keep the light from it: its mark is at least MARK.rut times its depth over RUT_DEEP, m
 *  (2026-12-12, when the user saw the wheels roll over the regolith as over a road: chosen; in deep snow, the verges and
 *  mud since 2026-12-14). And it is laid over the rut, at the ground's top, which the picture draws: at its bottom it
 *  lay under the land wherever the wheel had sunk deeper than the mark's lift. */
export const RUT_DEEP = 0.06;

export interface Tracks {
  /** Four corners a quad, x y z each; and how dark each corner is, 0 to 1. */
  pos: Float32Array; shade: Float32Array;
  /** The quad that is written next, and how many have been since the marks were last cleared (at most MAX_MARKS are kept). */
  next: number; laid: number;
  /** Since `taken` was last called: the first quad written and how many (the ring may wrap), or all of it after a clear. */
  first: number; fresh: number; all: boolean;
  /** For each wheel: 0 nothing yet, 1 its place is known, 2 the last edge of its mark too. */
  state: Uint8Array;
  /** For each wheel: where it last laid (3), the left and right ends of that edge (6), and how dark (1). */
  last: Float32Array;
  /** Where the car was at the last frame. */
  car: Float32Array; seen: boolean;
}

export function createTracks(): Tracks {
  return {
    pos: new Float32Array(MAX_MARKS * 12), shade: new Float32Array(MAX_MARKS * 4), next: 0, laid: 0, first: 0, fresh: 0, all: true,
    state: new Uint8Array(4), last: new Float32Array(4 * 10), car: new Float32Array(3), seen: false,
  };
}
export function clearTracks(t: Tracks): void { t.shade.fill(0); t.pos.fill(0); t.next = 0; t.laid = 0; t.first = 0; t.fresh = 0; t.all = true; t.state.fill(0); t.seen = false; }

/** How dark a mark a wheel leaves: `kind` the ground under it, `soil` that it is soft ground, `slide` how fast its
 *  tread slides over the ground, m/s, `load` its load as a share of the load the tyre is made for, `rut` how deep it has
 *  sunk into a soil, loose stuff or mud, m. */
export function markOf(kind: string, soil: boolean, slide: number, load: number, wet: boolean, rut = 0): number {
  const loose = kind === 'gravel' || kind === 'snow' || kind === 'deepsnow' || kind === 'grass' || soil;
  if (loose) {
    const most = kind === 'snow' || kind === 'deepsnow' ? MARK.snow : kind === 'grass' ? MARK.grass : MARK.gravel;
    const mark = most * (MARK.rolling + (1 - MARK.rolling) * smooth(0.5, 4, slide));
    return rut > 0 ? Math.max(mark, MARK.rut * clamp(rut / RUT_DEEP, 0, 1)) : mark;
  }
  // rubber: laid by a tread that slides under load on a dry hard road
  return wet ? 0 : MARK.rubber * smooth(1.5, 6, slide) * clamp(load, 0, 1);
}

/** Lays what the wheels leave in this frame. */
export function layTracks(t: Tracks, car: Seen, wet: boolean): void {
  const P = car.pos, U = car.up;
  if (t.seen && Math.hypot(P[0] - t.car[0]!, P[1] - t.car[1]!, P[2] - t.car[2]!) > TRACK_JUMP) clearTracks(t);
  t.car[0] = P[0]; t.car[1] = P[1]; t.car[2] = P[2]; t.seen = true;
  const vden = Math.max(Math.abs(car.speedF), 2.5);
  for (let i = 0; i < car.wheel.length && i < 4; i++) {
    const w = car.wheel[i]!, o = i * 10, L = t.last;
    if (!w.contact) { t.state[i] = 0; continue; }
    if (!t.state[i]) { L[o] = w.cpx; L[o + 1] = w.cpy; L[o + 2] = w.cpz; t.state[i] = 1; continue; }
    const mx = w.cpx - L[o]!, my = w.cpy - L[o + 1]!, mz = w.cpz - L[o + 2]!, moved = Math.hypot(mx, my, mz);
    if (moved < TRACK_STEP) continue;
    // across the mark: square to the way the wheel went, in the ground's plane (the car's up stands for its normal)
    let ax = U[1] * mz - U[2] * my, ay = U[2] * mx - U[0] * mz, az = U[0] * my - U[1] * mx;
    const al = Math.hypot(ax, ay, az) || 1; ax *= TRACK_HALF / al; ay *= TRACK_HALF / al; az *= TRACK_HALF / al;
    const zone = car.ground[w.zone] ?? car.ground[0], grip = car.tyre.grip[w.zone] ?? car.tyre.grip[0];
    const slide = vden * Math.hypot(w.slipX * grip.kp, w.slipY * grip.tanAp);
    const rut = Math.max(0, w.sink), s = markOf(zone.kind, !!zone.soil, slide, Math.max(0, w.load) / car.tyre.load, wet, rut);
    const up = TRACK_LIFT + rut;      // over the ground's top: the rut's bottom is under the land as drawn
    const lx = w.cpx - ax + U[0] * up, ly = w.cpy - ay + U[1] * up, lz = w.cpz - az + U[2] * up;
    const rx = w.cpx + ax + U[0] * up, ry = w.cpy + ay + U[1] * up, rz = w.cpz + az + U[2] * up;
    const was = L[o + 9]!;
    if (t.state[i] === 2 && (s > 0 || was > 0)) {
      const k = t.next, p = k * 12, q = k * 4;
      t.pos[p] = L[o + 3]!; t.pos[p + 1] = L[o + 4]!; t.pos[p + 2] = L[o + 5]!;
      t.pos[p + 3] = L[o + 6]!; t.pos[p + 4] = L[o + 7]!; t.pos[p + 5] = L[o + 8]!;
      t.pos[p + 6] = rx; t.pos[p + 7] = ry; t.pos[p + 8] = rz;
      t.pos[p + 9] = lx; t.pos[p + 10] = ly; t.pos[p + 11] = lz;
      t.shade[q] = was; t.shade[q + 1] = was; t.shade[q + 2] = s; t.shade[q + 3] = s;
      if (!t.fresh) t.first = k;
      t.fresh = Math.min(MAX_MARKS, t.fresh + 1); t.next = (k + 1) % MAX_MARKS; t.laid++;
    }
    L[o] = w.cpx; L[o + 1] = w.cpy; L[o + 2] = w.cpz;
    L[o + 3] = lx; L[o + 4] = ly; L[o + 5] = lz; L[o + 6] = rx; L[o + 7] = ry; L[o + 8] = rz; L[o + 9] = s;
    t.state[i] = 2;
  }
}

/** The runs of quads written since this was last called, for whoever sends them to the graphics card: none, one, two
 *  where the ring wrapped, or the whole ring after a clear. */
export function takeFresh(t: Tracks): (readonly [first: number, count: number])[] {
  const all = t.all || t.fresh >= MAX_MARKS, first = t.first, n = t.fresh;
  t.all = false; t.fresh = 0;
  if (all) return [[0, MAX_MARKS]];
  if (!n) return [];
  return first + n <= MAX_MARKS ? [[first, n]] : [[first, MAX_MARKS - first], [0, first + n - MAX_MARKS]];
}
