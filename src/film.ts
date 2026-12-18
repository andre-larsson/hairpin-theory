// For tools/film.mjs: with ?film in the address, the page draws a trailer of the game with its own engine, one frame
// each time the tool asks, and hands it back as a picture. One drive by the autopilot on Earth, in the electric car
// (one of the two cars that run on every world), is shown in turn on several worlds' land and in their light, weather and
// hour, a short shot of each from a camera of its own, each cut to the next with a flash. In the last the game's
// chase camera lets the car go and rises, the title slams in, and the film cuts to black under it.
//
// What changes from scene to scene is the picture: the land and what grows or lies on it, the sky, the light, and the
// dust and stones that the wheels throw (each world's grains in its own gravity and air: render/dust.ts). The drive
// is Earth's, so the car moves as it does on Earth in every scene. North Cut's road is the same to the last bit on the
// land of the Moon, Mars and Titan, and within 4.5 cm on LHS 1140 b's snow; another course may differ more there.
//
//   ?film                      the film below
//   &scenes=earth,mars+dust    the scenes in order: a world (earth, moon, mars, titan, lhs1140b), each with +rain,
//                              +fog or +dust and +low or +night if wanted, as the game offers them
//   &seconds=2.2               how long each scene is, but the last; &title=6 how long the last is, with the title
//   &course=north-cut          the course, and &from=1750 how far along it the drive starts, m
//   &size=1920x1080            the film's frame, and &fps=60 (the race steps 60 times a second)
//   &skill=0.9                 the autopilot's share of the pace
import { PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { EARTH, HOURS, WEATHERS, WORLDS, inConditions, notOffered, type Environment, type Hour, type Weather } from './sim/environment.ts';
import { autoDrive, placeCar, type Input } from './sim/physics.ts';
import { COURSES, groundAt, type Ground, type Stage } from './sim/stage.ts';
import { ELECTRIC } from './sim/vehicle.ts';
import { generateStage, landStage } from './sim/world.ts';
import { createRace, raceStep, type Race } from './game/race.ts';
import { STEP } from './game/stepper.ts';
import { AHEAD, createChaser } from './render/camera.ts';
import { createView, type Frame, type View } from './render/view.ts';

const SCENES = 'earth,mars,moon,titan,lhs1140b';      // each world once, as it is on a clear day
// The cameras of the scenes but the last, in turn: on the road ahead of the car, looking back at it; still beside the
// road as the car passes; alongside it, low; low behind it and to one side. The last scene has the game's chase
// camera. (A camera high behind the car showed Titan's sand and none of its sky.)
const SHOTS = ['front', 'flyby', 'side', 'rear'] as const;
type Shot = typeof SHOTS[number] | 'chase';
const WARM = 2;            // s: a view is drawn this long before it is cut to, so that its dust has risen
const PREROLL = 6;         // s after GO before the film's first frame: the car is at speed
const OPEN = 0.3;          // s of black before the first cut
// Each cut flashes: the picture goes white over FLASH_UP s before it, to PEAK at the cut, and comes back over FLASH s;
// the new shot starts PUNCH narrower and widens to its own over PUNCH_T s.
const FLASH_UP = 0.05, FLASH = 0.25, PEAK = 0.85, PUNCH = 0.12, PUNCH_T = 0.4;
// a scene's name comes in from the left CAPTION s after its cut, over CAPTION_IN s, and goes at the next cut
const CAPTION = 0.12, CAPTION_IN = 0.3;
// The last scene: the camera lets the car go CRANE s into it, coasting to a stop over GLIDE s and rising RISE m over
// RISE_T s, while it turns to watch the car drive on; the title slams in SLAM s after, with a flash of SLAM_PEAK, and
// the film cuts to black ON_BLACK s before its end, the title staying.
const CRANE = 1.3, GLIDE = 0.9, RISE = 4.5, RISE_T = 2.5, TURN = 1.6, SLAM = 0.4, SLAM_PEAK = 0.5, ON_BLACK = 1.5;
const LOW = 0.45;          // the car stands this share of the half frame below its middle as the camera watches it go
// The autopilot works the brake in pulses as it slows: it brakes from 0.5 m/s over its target and lets go under it, so
// on north-cut from 1500 m its pulses were 0.03 to 0.45 s long, most under 0.15 s, with gaps under 0.2 s between them
// (from 1750 m, in the film's 15 s: 0.02 to 0.22 s, with gaps of 0.02 to 0.05 s), and the lamps flashed some ten
// times a second. A driver's foot stays on the pedal: the lamps stay lit through a gap shorter than this, s.
const LAMP = 0.25;
// the menu's words for them (game/choice.ts), but the storm's, which the menu's row of the weather names
const WEATHER_WORDS: Record<Weather, string> = { clear: '', rain: 'Rain', fog: 'Fog', dust: 'Dust storm' };
const HOUR_WORDS: Record<Hour, string> = { day: '', low: 'Low sun', night: 'Night' };
const FROST = '#e4edf2', LIME = '#c5df51', INK = '12, 24, 32';      // the page's colours (style.css)

interface Scene { env: Environment; stage: Stage; name: string; sub: string; shot: Shot; start: number; end: number; view: View; canvas: HTMLCanvasElement; last: number; spot?: Vector3 }

export interface Film {
  /** The first frame to ask for: those before 0 warm the first scene up and give no picture. */
  first: number;
  /** How many frames the film has, from 0. */
  count: number;
  fps: number; width: number; height: number;
  /** Steps the drive to frame `i` and draws it as a PNG, and says how long the picture is in base64 (0 before frame
   *  0). Frames are asked for in order, each once. With `draw` false the drive is stepped and nothing is drawn: for a
   *  quick look at every nth frame. */
  frame(i: number, draw?: boolean): number;
  /** A piece of the last frame's picture, in base64, for the tool to take it in pieces. Measured on 2026-12-08: a frame
   *  of 1920x1080 whose base64 was 4.18 million characters came back whole in one answer, and the next, a little
   *  larger, never did, with every process of Chrome idle; whether Chrome or Node's WebSocket dropped it was not traced. */
  piece(from: number, to: number): string;
  /** What the film is: the scenes and when each starts. */
  about: string;
}

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
const smooth = (x: number): number => { const t = clamp01(x); return t * t * (3 - 2 * t); };
const easeOut = (x: number): number => 1 - (1 - clamp01(x)) ** 3;

export async function film(query: URLSearchParams): Promise<void> {
  try {
    (window as unknown as { film: Film }).film = await make(query);
  } catch (e) {
    console.error(e);
    (window as unknown as { film: { error: string } }).film = { error: e instanceof Error ? e.message : String(e) };
  }
}

async function make(query: URLSearchParams): Promise<Film> {
  const num = (key: string, fallback: number): number => { const v = +(query.get(key) ?? NaN); return Number.isFinite(v) && v > 0 ? v : fallback; };
  const [W, H] = (query.get('size') || '1920x1080').split('x').map(Number) as [number, number];
  if (!(W > 0 && H > 0)) throw new RangeError('size is width x height, as 1920x1080');
  const fps = num('fps', 60), seconds = num('seconds', 2.2), titleFor = num('title', 6), skill = num('skill', 0.9);
  const course = COURSES.find(c => c.id === (query.get('course') || 'north-cut'));
  if (!course) throw new RangeError(`no course is called ${query.get('course')}: ${COURSES.map(c => c.id).join(', ')}`);
  if (course.dome) throw new RangeError('a course under a dome looks the same on every world');
  const least = CRANE + SLAM + 1 + ON_BLACK;
  if (titleFor < least) throw new RangeError(`the last scene needs ${least} s or more for its title`);

  await Promise.all([document.fonts.load('700 40px "Chakra Petch"'), document.fonts.load('600 40px "Chakra Petch"')]);
  if (!document.fonts.check('700 40px "Chakra Petch"')) throw new Error('the typeface did not load');
  for (const id of ['panel', 'view']) document.getElementById(id)?.remove();
  const out = document.createElement('canvas');
  out.width = W; out.height = H;
  out.style.cssText = 'position: fixed; inset: 0; width: 100%; height: 100%; object-fit: contain; z-index: 1;';
  document.body.append(out);
  const ctx = out.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';

  // the scenes, each on its world's land with a view of its own (a canvas as big as the frame, never shown)
  const lands = new Map<string, Stage>(), scenes: Scene[] = [], specs = (query.get('scenes') || SCENES).split(',');
  let t0 = OPEN;
  for (const [k, spec] of specs.entries()) {
    const [id, ...rest] = spec.trim().split('+');
    const world = WORLDS.find(w => w.id === id);
    if (!world) throw new RangeError(`no world is called ${id}: ${WORLDS.map(w => w.id).join(', ')}`);
    let weather: Weather = 'clear', hour: Hour = 'day';
    for (const r of rest) {
      if ((WEATHERS as readonly string[]).includes(r)) weather = r as Weather;
      else if ((HOURS as readonly string[]).includes(r)) hour = r as Hour;
      else throw new RangeError(`${spec}: ${r} is neither a weather (${WEATHERS.join(', ')}) nor an hour (${HOURS.join(', ')})`);
    }
    const why = notOffered(world, landStage(course, world.land).surface, false, weather, hour);
    if (why) throw new RangeError(`${spec}: ${why}`);
    let stage = lands.get(world.id);
    if (!stage) { stage = generateStage(course, world.land); lands.set(world.id, stage); }
    const canvas = document.createElement('canvas');
    canvas.style.cssText = `position: fixed; left: 0; top: 0; width: ${W}px; height: ${H}px; visibility: hidden;`;
    document.body.append(canvas);
    const view = createView(canvas), env = inConditions(world, { weather, hour });
    view.resize();
    if (canvas.width < W || canvas.height < H) throw new Error(`a view is drawn at ${canvas.width}x${canvas.height}, smaller than the frame`);
    view.show(stage, ELECTRIC, world, env);
    const last = k === specs.length - 1, span = last ? titleFor : seconds;
    scenes.push({
      env, stage, name: world.name, sub: [WEATHER_WORDS[weather], HOUR_WORDS[hour]].filter(Boolean).join(' · '), shot: last ? 'chase' : SHOTS[k % SHOTS.length]!,
      start: t0, end: t0 + span, view, canvas, last: NaN,
    });
    t0 += span;
  }
  const total = t0, final = scenes[scenes.length - 1]!;
  const letGo = final.start + CRANE, slamAt = letGo + SLAM, blackAt = total - ON_BLACK;
  // the frame at which a time is cut to: the one nearest it; the flashes, the punch and the captions go by these frames
  const cut = (time: number): number => Math.round(time * fps);
  const slamFrame = cut(slamAt), blackFrame = cut(blackAt);
  const flashes: [number, number][] = [...scenes.map(s => [cut(s.start), PEAK] as [number, number]), [blackFrame, PEAK], [slamFrame, SLAM_PEAK]];

  // the drive: on Earth, from `from` metres along the stage, through the countdown and up to speed
  const physics = generateStage(course);
  const from = Math.min(+(query.get('from') ?? 1750) || 0, physics.finishS - physics.startS - 10);
  const IDLE: Input = { steer: 0, throttle: 0, brake: 0, handbrake: false, analog: false };
  const drive = (): { race: Race; step: () => void } => {
    const race = createRace(physics, ELECTRIC, EARTH, { aids: true, auto: true });
    placeCar(race.car, physics.startS + from, 0);
    const step = (): void => { raceStep(race, race.phase === 'run' ? autoDrive(race.car, race.pace, skill) : IDLE, STEP); race.events.length = 0; };
    for (let n = 0; race.phase === 'countdown' && n < 60 * 60; n++) step();
    for (let n = 0; n < PREROLL / STEP; n++) step();
    return { race, step };
  };
  const { race, step: stepRace } = drive();
  let tick = 0, braked = -Infinity;      // the ticks stepped since the film's first frame, and the last that braked
  const step = (): void => { stepRace(); tick++; if (race.car.brake > 0.05 || race.car.hold) braked = tick; };
  const first = -Math.round(WARM * fps);
  let done = first - 1;                  // the frame drawn last
  // where the car will be, for the cameras that wait for it or run ahead of it: the same drive, stepped to the end
  // first (frame() checks that the car is where this has it)
  const ticks = Math.ceil((total - first / fps + 2) * 60) + 1, track = new Float64Array(ticks * 3);
  {
    const ahead = drive();
    for (let k = 0; k < ticks; k++) { if (k) ahead.step(); track.set(ahead.race.car.pos, k * 3); }
  }
  const pathAt = (time: number, v: Vector3): Vector3 => {
    const x = Math.min(ticks - 1.001, Math.max(0, (time - first / fps) * 60)), k = Math.floor(x), f = x - k;
    return v.set(track[k * 3]! + (track[k * 3 + 3]! - track[k * 3]!) * f, track[k * 3 + 1]! + (track[k * 3 + 4]! - track[k * 3 + 1]!) * f, track[k * 3 + 2]! + (track[k * 3 + 5]! - track[k * 3 + 2]!) * f);
  };
  // the way the car goes at a time, level, from where it is 0.2 s before and after (not the way the body points,
  // which slides and shakes), and the way to its right
  const P = new Vector3(), F = new Vector3(), R = new Vector3(), B = new Vector3();
  const basis = (time: number): void => { pathAt(time + 0.2, F).sub(pathAt(time - 0.2, B)).setY(0).normalize(); R.set(-F.z, 0, F.x); };

  // the camera: one for all the views. The chaser runs every frame, so that it has settled when the last scene uses it.
  const chase = new PerspectiveCamera(60, W / H, 0.3, 20000), chaser = createChaser(), eye = new PerspectiveCamera(60, W / H, 0.3, 20000);
  const was = new Vector3(), held = new Vector3(), drift = new Vector3(), at = new Vector3(), look = new PerspectiveCamera(), q = new Quaternion(), g = {} as Ground;
  let craned = false, picture = '';
  const above = (s: Scene, v: Vector3, clear: number, hint = race.car.hint): void => {
    const ground = groundAt(s.stage, v.x, v.z, hint, g).h;
    if (ground === ground) v.y = Math.max(v.y, ground + clear);
  };
  const aim = (fov: number): void => {
    look.position.copy(eye.position); look.up.set(0, 1, 0); look.lookAt(at);
    eye.quaternion.copy(look.quaternion); eye.fov = fov; eye.near = 0.3;
  };
  const camera = (s: Scene, t: number, dt: number, snap: boolean): void => {
    was.copy(chase.position);
    chaser.world(s.env.gravity, s.env.airDensity);
    const shot = chaser.follow(race.car, 'chase', AHEAD, dt, snap);
    chase.position.set(shot.eye[0], shot.eye[1], shot.eye[2]); chase.up.set(shot.up[0], shot.up[1], shot.up[2]); chase.lookAt(shot.at[0], shot.at[1], shot.at[2]);
    chase.fov = shot.fov; chase.near = shot.near;
    const c = race.car.pos, u = t - s.start, L = s.end - s.start;
    at.set(c[0], c[1] + 0.2, c[2]);
    switch (s.shot) {
      case 'front': {       // on the road ahead, low, and the car gains on it
        const lead = 0.3 - 0.12 * u / L;
        basis(t + lead); pathAt(t + lead, eye.position).addScaledVector(R, 0.8); eye.position.y += 0.5;
        above(s, eye.position, 0.6); aim(50); return;
      }
      case 'flyby': {       // still, beside the road where the car will be just before the cut: on Mars, a car that
        // had passed went off into the dust it hung in the air
        if (!s.spot) {      // found once, with no hint from where the car is, so that it stands still
          const pass = s.end - 0.45;
          basis(pass); s.spot = pathAt(pass, new Vector3()).addScaledVector(R, 5); s.spot.y += 0.8;
          above(s, s.spot, 0.8, -1);
        }
        eye.position.copy(s.spot); aim(38); return;
      }
      case 'side': {        // alongside, low, on the left, and the car draws ahead of it
        basis(t); pathAt(t, eye.position).addScaledVector(R, -5).addScaledVector(F, 1.8 - 3 * u / L); eye.position.y += 0.3;
        above(s, eye.position, 0.5); aim(55); return;
      }
      case 'rear': {        // low behind it and to the right, looking past it at the sky
        basis(t); pathAt(t, eye.position).addScaledVector(F, -4.2).addScaledVector(R, 1.6); eye.position.y -= 0.15;
        above(s, eye.position, 0.35); at.addScaledVector(F, 6); at.y += 0.4; aim(58); return;
      }
      case 'chase': break;
    }
    eye.position.copy(chase.position); eye.quaternion.copy(chase.quaternion); eye.fov = chase.fov; eye.near = chase.near;
    if (s !== final || t < letGo) return;
    const v = t - letGo;
    if (!craned) { craned = true; held.copy(chase.position); drift.copy(chase.position).sub(was).divideScalar(dt); }
    // it coasts to a stop where it let go and rises, and turns from the chaser's way of looking to the car
    const w = smooth(v / TURN);
    P.copy(held).addScaledVector(drift, GLIDE * (1 - Math.exp(-v / GLIDE)));
    P.y += RISE * smooth(v / RISE_T);
    eye.position.lerpVectors(chase.position, P, w);
    above(s, eye.position, 1.5);
    eye.fov = chase.fov + (40 - chase.fov) * smooth(v / (TURN * 2));
    // it looks over the car, so that the car is in the lower part of the frame and the title above it
    const far = eye.position.distanceTo(B.set(c[0], c[1], c[2])), over = far * Math.tan(LOW * eye.fov / 2 * Math.PI / 180);
    look.position.copy(eye.position); look.up.set(0, 1, 0); look.lookAt(c[0], c[1] + 0.8 + over, c[2]);
    eye.quaternion.copy(q.copy(chase.quaternion).slerp(look.quaternion, w));
  };

  /** The white of the flashes at frame `i`. */
  const flash = (i: number): number => {
    let a = 0;
    for (const [f, peak] of flashes) {
      const u = (i - f) / fps;
      if (u >= -FLASH_UP && u < 0) a = Math.max(a, peak * (1 + u / FLASH_UP) ** 2);
      else if (u >= 0 && u < FLASH) a = Math.max(a, peak * (1 - u / FLASH) ** 2);
    }
    return a;
  };
  /** The scene's name, `u` s after its cut, at `out` of its strength. */
  const caption = (s: Scene, u: number, out: number): void => {
    const v = (u - CAPTION) / CAPTION_IN, a = smooth(v * 2.5) * out;
    if (a <= 0) return;
    // inside the title-safe area (5% of the width in), and above the bottom tenth, where a player puts its controls;
    // it comes in from the left
    const k = easeOut(v), x = W * 0.05 - (1 - k) * H * 0.06, y = H * 0.84;
    ctx.save();
    ctx.globalAlpha = a;
    // a shade behind the words, an ellipse with no edge, so that they read on any ground
    ctx.save(); ctx.translate(x + H * 0.16, y - H * 0.012); ctx.scale(2.6, 1);
    const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, H * 0.17);
    shade.addColorStop(0, `rgba(${INK}, 0.45)`); shade.addColorStop(0.55, `rgba(${INK}, 0.25)`); shade.addColorStop(1, `rgba(${INK}, 0)`);
    ctx.fillStyle = shade; ctx.fillRect(-H * 0.17, -H * 0.17, H * 0.34, H * 0.34); ctx.restore();
    const bar = s.sub ? H * 0.112 : H * 0.08;      // as the panel's edge, and it grows as the name comes in
    ctx.fillStyle = LIME; ctx.fillRect(W * 0.05, y - H * 0.07 + bar * (1 - k), H * 0.008, bar * k);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.5)'; ctx.shadowBlur = H * 0.012;
    ctx.fillStyle = FROST; ctx.font = `700 ${H * 0.068}px "Chakra Petch"`; ctx.letterSpacing = `${H * 0.003}px`;
    ctx.fillText(s.name, x + H * 0.032, y);
    // lime is the bar's: on a light ground (a wet road, snow) lime words would not read
    if (s.sub) { ctx.font = `600 ${H * 0.028}px "Chakra Petch"`; ctx.letterSpacing = `${H * 0.004}px`; ctx.fillText(s.sub.toUpperCase(), x + H * 0.034, y + H * 0.04); }
    ctx.restore();
  };
  /** The title, `u` s after it slams in, over the scene or over black. */
  const title = (u: number, dark: boolean): void => {
    if (u < 0) return;
    const a = smooth(u / 0.1), scale = 1 + 0.25 * (1 - easeOut(u / 0.35)), line = easeOut((u - 0.2) / 0.3), tag = smooth((u - 0.35) / 0.3);
    ctx.save();
    if (!dark) {
      // the sky darkened from the top of the frame down past the title, as a graduated filter does: a pale sky is as
      // light as the title's letters, and a shade of any other shape shows on smooth sky as a blob
      ctx.globalAlpha = a;
      const sky = ctx.createLinearGradient(0, 0, 0, H * 0.62);
      sky.addColorStop(0, `rgba(${INK}, 0.5)`); sky.addColorStop(0.5, `rgba(${INK}, 0.45)`); sky.addColorStop(1, `rgba(${INK}, 0)`);
      ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H * 0.62);
      // a shade behind the thin line under the title, as wide as it and low, an ellipse with no edge
      ctx.globalAlpha = tag;
      ctx.save(); ctx.translate(W / 2, H * 0.47); ctx.scale(W * 0.42 / (H * 0.12), 1);
      const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, H * 0.12);
      shade.addColorStop(0, `rgba(${INK}, 0.6)`); shade.addColorStop(0.55, `rgba(${INK}, 0.45)`); shade.addColorStop(1, `rgba(${INK}, 0)`);
      ctx.fillStyle = shade; ctx.fillRect(-H * 0.12, -H * 0.12, H * 0.24, H * 0.24); ctx.restore();
    }
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    // it comes in larger and settles, about its middle
    ctx.globalAlpha = a;
    ctx.save(); ctx.translate(W / 2, H * 0.335); ctx.scale(scale, scale);
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)'; ctx.shadowBlur = H * 0.02;
    ctx.fillStyle = FROST; ctx.font = `700 ${H * 0.125}px "Chakra Petch"`; ctx.letterSpacing = `${H * 0.01}px`;
    ctx.fillText('HAIRPIN THEORY', H * 0.005, H * 0.045);
    ctx.restore();
    ctx.fillStyle = LIME; ctx.fillRect(W / 2 - H * 0.1 * line, H * 0.412, H * 0.2 * line, H * 0.008);
    // the line's strokes are thin: a tight, dark edge holds them against bright leaves
    ctx.globalAlpha = tag;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.75)'; ctx.shadowBlur = H * 0.004; ctx.fillStyle = FROST; ctx.font = `600 ${H * 0.034}px "Chakra Petch"`; ctx.letterSpacing = `${H * 0.003}px`;
    ctx.fillText('A rally simulator with gravity and air as settings', W / 2, H * 0.48);
    ctx.restore();
  };

  return {
    first, count: Math.round(total * fps), fps, width: W, height: H,
    about: `${course.name} from ${from} m · ` + scenes.map(s => `${s.env.id} (${s.shot}) at ${s.start.toFixed(1)} s`).join(', ') + ` · the title at ${slamAt.toFixed(1)} s, black at ${blackAt.toFixed(1)} s · ${total.toFixed(1)} s`,
    piece: (from, to) => picture.slice(from, to),
    frame(i, draw = true) {
      if (i !== done + 1) throw new Error(`frame ${i} was asked for after frame ${done}: the frames go in order`);
      done = i;
      // the race steps 60 times a second: as many ticks as bring it to this frame's time
      const want = Math.floor((i - first) * 60 / fps + 1e-9);
      while (tick < want) step();
      const c = race.car.pos;
      if (c[0] !== track[tick * 3] || c[1] !== track[tick * 3 + 1] || c[2] !== track[tick * 3 + 2]) throw new Error(`at tick ${tick} the car is not where the drive stepped ahead has it`);
      const t = i / fps, dt = 1 / fps;
      // the scene that has been cut to (before the first cut, the first, which warms up)
      let now = scenes[0]!;
      for (const s of scenes) if (i >= cut(s.start)) now = s;
      camera(now, t, dt, i === first);
      // each shot starts a little narrower, and widens
      eye.fov *= 1 - PUNCH * (1 - easeOut((i - cut(now.start)) / fps / PUNCH_T));
      if (!draw) return 0;
      const brake = (tick - braked) * STEP <= LAMP;
      let shown: Scene | undefined;
      for (const s of scenes) {
        const from = cut(s.start), to = s === final ? blackFrame : cut(s.end);
        if (i < from - WARM * fps || i >= to) continue;
        // a view drawn for the first time starts as at a start; else it moves on by the time since it was drawn
        const fresh = Number.isNaN(s.last);
        const f: Frame = { car: race.car, dt: fresh ? dt : t - s.last, time: PREROLL + WARM + t, camera: 'chase', look: AHEAD, ghost: null, brake, snap: fresh, eye };
        s.view.draw(f); s.last = t;
        // shown from its cut to the next, drawn at once, while the view's drawing buffer still holds this frame
        if (i >= from && i >= 0) { ctx.drawImage(s.canvas, 0, 0, W, H); shown = s; }
      }
      if (i < 0) return 0;
      ctx.globalAlpha = 1;
      if (!shown) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); }
      const white = flash(i);
      if (white > 0) { ctx.globalAlpha = white; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
      // the last scene's name goes as the title comes
      if (shown) caption(shown, (i - cut(shown.start)) / fps, shown === final ? 1 - smooth((t - (slamAt - 0.3)) / 0.2) : 1);
      title((i - slamFrame) / fps, !shown);
      const url = out.toDataURL('image/png');
      picture = url.slice(url.indexOf(',') + 1);
      return picture.length;
    },
  };
}
