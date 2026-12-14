// The ghost: where the car of the best run was at each moment of the race's clock, shown beside the car that drives
// now. It is places and not inputs, as a replay is (replay.ts), and it goes by the race's clock, penalties and all: a
// ghost that was put back on the road stands still for the seconds that cost (RESET_PENALTY), and a driver who is put back sees
// it go on. It is kept with the best time, in the same store, and belongs to that time and no other.

import { raceTime, type Race } from './race.ts';
import { BEST_VERSION, type Store } from './best.ts';
import { between, clockAt, cutAt, placeAt, type Recording } from './replay.ts';
import { STEP } from './stepper.ts';
import type { Quat, Vec3 } from '../sim/util.ts';

/** How many places a second a ghost keeps. Between two it is shown part of the way from one to the next: at 40 m/s
 *  through a corner of 30 m radius, that is 7 cm inside the line the car drove. */
export const GHOST_HZ = 10;
const Q_SCALE = 32767;

export interface Ghost {
  /** The time of the run it is, to the last bit: the best time it belongs to. */
  time: number;
  /** A place for each tenth of a second of the race's clock from GO, to the result and the run-off after it: where the
   *  car was, m, and the way it stood, a quaternion in parts of 32767. */
  n: number; pos: Float32Array; q: Int16Array;
  /** The places that the car was put at: nothing joins such a place and the one before. */
  cuts: number[];
}

/** The ghost of a recorded run that reached the finish; null for a run whose record has no finish. Its time is the
 *  result's, to the last bit. */
export function ghostOf(rec: Recording): Ghost | null {
  if (rec.goTick < 0 || rec.finishTick < 0) return null;
  const end = rec.ticks - 1, time = clockAt(rec, rec.finishTick);
  // the clock that the ghost goes by: the race's, which stands at the result from the line on, and then the ticks
  const clock = (i: number): number => i <= rec.finishTick ? clockAt(rec, i) : time + (i - rec.finishTick) * STEP;
  // (a place at every tenth of a second to the clock's end: one that the clock's sum of ticks falls short of by a
  // rounding, as 125.1 s as 125.09999999999436, is counted)
  const n = Math.floor(clock(end) * GHOST_HZ + 1e-6) + 1, pos = new Float32Array(n * 3), q = new Int16Array(n * 4), cuts: number[] = [], at = { pos: [0, 0, 0] as Vec3, q: [0, 0, 0, 1] as Quat };
  let i = rec.goTick, cut = false;
  for (let k = 0; k < n; k++) {
    const t = k / GHOST_HZ;
    while (i < end && clock(i + 1) <= t) { i++; cut ||= cutAt(rec, i); }
    // between two ticks that follow each other on the clock; through a penalty, where the clock jumps, the car stands
    const gap = i < end ? clock(i + 1) - clock(i) : 0, joined = gap > 0 && gap < 1.5 * STEP && !cutAt(rec, i + 1);
    between(placeAt(rec, i), placeAt(rec, joined ? i + 1 : i), joined ? (t - clock(i)) / gap : 0, at);
    pos.set(at.pos, k * 3);
    for (let c = 0; c < 4; c++) q[k * 4 + c] = Math.round(at.q[c]! * Q_SCALE);
    if (cut) { cuts.push(k); cut = false; }
  }
  return { time, n, pos, q, cuts };
}

/** The clock that a ghost is shown by, for a race as it is now: 0 until GO, the race's clock with its penalties, and
 *  past the finish line the seconds since it as well. */
export const ghostClock = (race: Race): number => race.phase === 'countdown' ? 0 : raceTime(race) + (race.result ? race.finishT : 0);

/** Where the ghost is at `clock` seconds: written into `out`. False once its run is over. */
export function ghostAt(g: Ghost, clock: number, out: { pos: Vec3; q: Quat }): boolean {
  const x = Math.max(0, clock) * GHOST_HZ, k = Math.floor(x);
  if (x > g.n - 1) return false;      // past its last place: it does not stand there while the clock goes on
  const j = k + 1 < g.n && !g.cuts.includes(k + 1) ? k + 1 : k;
  const place = (i: number): { pos: Vec3; q: Quat } => ({
    pos: [g.pos[i * 3]!, g.pos[i * 3 + 1]!, g.pos[i * 3 + 2]!], q: [g.q[i * 4]! / Q_SCALE, g.q[i * 4 + 1]! / Q_SCALE, g.q[i * 4 + 2]! / Q_SCALE, g.q[i * 4 + 3]! / Q_SCALE],
  });
  between(place(k), place(j), j === k ? 0 : x - k, out);
  return true;
}

// ---- kept in the store ----
// A ghost as text: its numbers' bytes, fifteen bits to a character from U+0020 up, so that no character is half of a
// pair and a store keeps it as it is. A base-64 text would take two and a half times the characters.
const BITS = 15, FIRST = 0x20;

function pack(bytes: Uint8Array): string {
  const out: string[] = [];
  let acc = 0, have = 0, part = '';
  for (let i = 0; i < bytes.length; i++) {
    acc = acc << 8 | bytes[i]!; have += 8;
    if (have >= BITS) { have -= BITS; part += String.fromCharCode(FIRST + (acc >> have & 0x7fff)); acc &= (1 << have) - 1; }
    if (part.length >= 4096) { out.push(part); part = ''; }
  }
  if (have) part += String.fromCharCode(FIRST + (acc << (BITS - have) & 0x7fff));
  out.push(part);
  return out.join('');
}
/** The first `length` bytes of a packed text; null if the text does not hold them. */
function unpack(text: string, length: number): Uint8Array | null {
  if (text.length !== Math.ceil(length * 8 / BITS)) return null;
  const bytes = new Uint8Array(length);
  let acc = 0, have = 0, n = 0;
  for (let i = 0; i < text.length; i++) {
    const v = text.charCodeAt(i) - FIRST;
    if (v < 0 || v > 0x7fff) return null;
    acc = acc << BITS | v; have += BITS;
    while (have >= 8 && n < length) { have -= 8; bytes[n++] = acc >> have & 0xff; }
    acc &= (1 << have) - 1;
  }
  return n === length ? bytes : null;
}

const BYTES = 20;      // a place: three floats and four shorts
export function encodeGhost(g: Ghost): string {
  const bytes = new Uint8Array(g.n * BYTES), view = new DataView(bytes.buffer);
  for (let k = 0; k < g.n; k++) {
    for (let c = 0; c < 3; c++) view.setFloat32(k * BYTES + c * 4, g.pos[k * 3 + c]!, true);
    for (let c = 0; c < 4; c++) view.setInt16(k * BYTES + 12 + c * 2, g.q[k * 4 + c]!, true);
  }
  return JSON.stringify({ time: g.time, n: g.n, cuts: g.cuts, places: pack(bytes) });
}
/** The ghost that a text holds; null for anything else. */
export function decodeGhost(text: string | null): Ghost | null {
  try {
    const o = JSON.parse(text ?? 'null') as { time?: unknown; n?: unknown; cuts?: unknown; places?: unknown } | null;
    if (!o || typeof o.time !== 'number' || !(o.time > 0) || !Number.isInteger(o.n) || !((o.n as number) > 0) || typeof o.places !== 'string') return null;
    if (!Array.isArray(o.cuts) || !o.cuts.every(c => Number.isInteger(c))) return null;
    const n = o.n as number, bytes = unpack(o.places, n * BYTES);
    if (!bytes) return null;
    const view = new DataView(bytes.buffer), pos = new Float32Array(n * 3), q = new Int16Array(n * 4);
    for (let k = 0; k < n; k++) {
      for (let c = 0; c < 3; c++) pos[k * 3 + c] = view.getFloat32(k * BYTES + c * 4, true);
      for (let c = 0; c < 4; c++) q[k * 4 + c] = view.getInt16(k * BYTES + 12 + c * 2, true);
    }
    return pos.every(Number.isFinite) ? { time: o.time, n, pos, q, cuts: o.cuts as number[] } : null;
  } catch { return null; }
}

/** Ghosts are the best times' and go with their version: a best time that a change to the driving drops takes its
 *  ghost with it. The list of what is kept is under a name of its own, so that a later version finds and frees them. */
const PREFIX = `hairpin-theory/ghost/${BEST_VERSION}/`, LIST = 'hairpin-theory/ghost/list';
/** The most characters that all the ghosts in the store take: 1.5 million, 3 MB of the 10 MB that a browser gives a
 *  site. A stage of five minutes takes 32,000. Past it the oldest go. */
export const GHOST_BUDGET = 1_500_000;

export interface Ghosts {
  /** The ghost of the best time under `key`, if it is that time's: a ghost of another run is not shown beside it. */
  get(key: string, time: number): Ghost | null;
  /** Keeps the ghost of a new best time, in place of the one before. */
  put(key: string, ghost: Ghost): void;
}

/** The ghosts of this visit that are kept in memory: those of the last few courses driven. */
const IN_MEMORY = 8;

/** Ghosts in `store`, within `budget` characters, and in memory where there is no store or it refuses. A ghost that
 *  the store does not take leaves none there: the old one would be another run's than the new best time. One that
 *  is larger than the whole budget takes nothing else out. */
export function createGhosts(store: Store | null, budget = GHOST_BUDGET): Ghosts {
  const memory = new Map<string, Ghost>();
  type Entry = { key: string; chars: number };
  const drop = (name: string): void => { try { if (store?.removeItem) store.removeItem(name); else store?.setItem(name, ''); } catch { /* it stays */ } };
  const list = (): Entry[] => {
    try {
      const l: unknown = JSON.parse(store?.getItem(LIST) ?? '[]');
      return Array.isArray(l) ? l.filter((e): e is Entry => !!e && typeof (e as Entry).key === 'string' && Number.isFinite((e as Entry).chars)) : [];
    } catch { return []; }
  };
  const keep = (l: Entry[]): void => { try { store?.setItem(LIST, JSON.stringify(l)); } catch { /* the next visit frees nothing it does not know of */ } };
  // the ghosts of best times that no longer count
  if (store) { const l = list(), mine = l.filter(e => e.key.startsWith(PREFIX)); if (mine.length < l.length) { for (const e of l) if (!e.key.startsWith(PREFIX)) drop(e.key); keep(mine); } }
  return {
    get(key, time) {
      const g = memory.get(key) ?? (() => { try { return decodeGhost(store?.getItem(PREFIX + key) ?? null); } catch { return null; } })();
      return g && g.time === time ? g : null;
    },
    put(key, ghost) {
      memory.delete(key); memory.set(key, ghost);      // the newest last
      for (const k of memory.keys()) { if (memory.size <= IN_MEMORY) break; memory.delete(k); }
      if (!store) return;
      const name = PREFIX + key, text = encodeGhost(ghost), l = list().filter(e => e.key !== name);
      const used = (): number => l.reduce((n, e) => n + e.chars, 0);
      let kept = false;
      if (text.length <= budget) {
        // the oldest go until it fits the budget, and then until the store takes it
        while (l.length && used() + text.length > budget) drop(l.shift()!.key);
        for (;;) {
          try { store.setItem(name, text); kept = true; } catch { /* full, or refused */ }
          if (kept || !l.length) break;
          drop(l.shift()!.key);
        }
      }
      if (kept) l.push({ key: name, chars: text.length }); else drop(name);
      keep(l);
    },
  };
}
