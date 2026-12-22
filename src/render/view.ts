// The picture: a stage, the car and the sky, drawn with three.js in the light of the world (light.ts) in its weather
// and at its hour, with the sun's shadows from a depth map that follows the eye (shadow-box.ts), the car's lamps at
// night, the rain (rain.ts), and the dust, sand and stones that the wheels throw (dust.ts, sand.ts). From the seat the cabin's glass
// (glass.ts) is drawn over all of it, last.

import {
  BufferAttribute, BufferGeometry, DepthTexture, InstancedBufferGeometry, DynamicDrawUsage, LessEqualCompare, LineSegments, LinearFilter, LinearSRGBColorSpace, Matrix4, Mesh,
  OrthographicCamera, PerspectiveCamera, Scene, Vector2, Vector3, WebGLRenderTarget, WebGLRenderer, type Quaternion,
} from 'three';
import type { Environment } from '../sim/environment.ts';
import type { Seen } from '../sim/physics.ts';
import type { Stage } from '../sim/stage.ts';
import type { Quat, Vec3 } from '../sim/util.ts';
import { windAt, windOf, windTime, type Wind } from '../sim/wind.ts';
import { tyresOf, type TyreMaterial, type Vehicle } from '../sim/vehicle.ts';
import { createChaser, type CameraMode, type Look } from './camera.ts';
import { createCarView, createGhostView, type CarView, type GhostView } from './car-view.ts';
import { NO_SHADOW_LAYER, WATCH_LAYER, arrayTexture, createSky, createWorld, aroundGeometry, aroundMaterial, createCarBox, depthMaterial, dustGeometry, dustMaterial, noiseTexture, rainMaterial, showCloud, trackGeometry, trackMaterial } from './gl.ts';
import { clearTracks, createTracks, layTracks, takeFresh } from './tracks.ts';
import { MARS_DUST, SMOKE, STEAM, STEAM_FADE, STONE, clearDust, createDust, dustAir, dustAround, dustOf, raiseDust, raiseFanDust, raiseFumes, smokeRate, sprayOf, steamRate, stepDust, stoneColour, type Cloud, type DustAir, type Grain } from './dust.ts';
import { clearSand, createSand, sandOf, stepSand, throwSand, type SandKind } from './sand.ts';
import { createDevils, hasDevils, standDevils } from './devils.ts';
import { DRIFT_TILES } from './gusts.ts';
import { createRain, stepRain } from './rain.ts';
import { shadowBox } from './shadow-box.ts';
import { createStageView, type StageView } from './stage-view.ts';
import { makeTextures } from './textures.ts';
import { LAMP_AIM, LAMP_APART, LAMP_CD, LAMP_HEIGHT, LAMP_SPREAD, lightIn, luminance, placeOf } from './light.ts';
import { adaptation, degreeOf } from './adapt.ts';
import { portalEye } from './portal.ts';
const FAR = 20000;          // metres: the land far from the road reaches 6 km past the stage (far-land.ts)
const RIDGES: [far: number, near: number] = [25000, 12000];      // how far away the sky's ridges stand, m
// The sun's shadow map: 2048 texels a side over 220 m (11 cm a texel), its middle 70 m ahead of the eye, and deep
// enough for the tallest trees and the steepest land in it. Past its edge the shadows fade out. A low sun looks along
// the land, and its box is as deep as it takes to reach SHADOW_RISE over the car toward the sun (the mountain stage's
// valley wall rises 700 m); its texels lie stretched on level ground by 1 / sin of its height (0.9 m at 7°).
const SHADOW_SIZE = 2048, SHADOW_HALF = 110, SHADOW_AHEAD = 70, SHADOW_DEPTH = 1200, SHADOW_RISE = 800;
/** In the cockpit no puff of dust or spray is drawn nearer the eye than this, m (gl.ts: DUST_VS): past the windscreen's
 *  foot, which is 1.0 to 1.4 m from the eye, and the side glass, 0.4 to 0.8 m (glass.ts: PANES). Chosen. */
const CABIN_DEPTH = 1.5;
/** The box round a car's hull (sim/vehicle.ts: hull, its points to the right, up and back of its middle), into two
 *  corners. */
function boxOf(v: Vehicle, lo: Vector3, hi: Vector3): void {
  lo.setScalar(Infinity); hi.setScalar(-Infinity);
  for (const p of v.hull) { lo.set(Math.min(lo.x, p[0]), Math.min(lo.y, p[1]), Math.min(lo.z, p[2])); hi.set(Math.max(hi.x, p[0]), Math.max(hi.y, p[1]), Math.max(hi.z, p[2])); }
}
/** How far the wind of 4 m/s leans what grows at its tips, and shakes it, m, before its stiffness (MeshB.sway): chosen,
 *  the shaking what it was before there was a wind (until 2026-12-22, everywhere the same). */
const LEAN = 0.15, SHAKE = 0.16;
/** The height of the wind that the rain is drawn in, m: the middle of the drops round the eye. */
const RAIN_WIND = 4;
/** How much the noise tears the sand, and how fine (gl.ts: dustMaterial); and the grid of looks over the picture along
 *  which the haze round the eye is worked out, across and up. Chosen. */
const SAND_RAG: readonly [number, number] = [6, 0.8], DEVIL_RAG: readonly [number, number] = [5, 0.4], AROUND_GRID: readonly [number, number] = [5, 4];
/** A portal's picture of the world past it (portal.ts), in pixels: a little over the 480×270 of the menu's pictures,
 *  which it showed until 2026-12-17, as the sheet shows half of its width. Chosen. */
const PORTAL_PICTURE: [width: number, height: number] = [512, 288];
// from the sun camera's clip space (−1..1) to the map's (0..1)
const TO_MAP = new Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

const NONE_BROKEN: ReadonlySet<number> = new Set();

export interface Frame {
  car: Seen;
  /** Seconds since the last frame, and seconds in all (for the wind and the clouds). */
  dt: number; time: number;
  camera: CameraMode;
  /** Where the driver looks, from straight ahead (camera.ts). */
  look: Look;
  /** Where the best run's car is now, if it is shown. */
  ghost: { pos: Vec3; q: Quat } | null;
  /** The brake lamps are lit. */
  brake: boolean;
  /** The strength of an anti-lag bang in this frame (game/bangs.ts), 0 or none for none: a flame at the exhaust. */
  bang?: number;
  /** Put the camera straight behind the car: at a start and after a reset. */
  snap: boolean;
  /** The driver asks for less motion: the camera's arm does not swing past, the head stays still, and a hit or a
   *  landing does not shake the picture (camera.ts). */
  calm?: boolean;
  /** How far a hit or a landing turns the picture, as a share of what camera.ts sets: the driver's setting
   *  (game/prefs.ts); 1 if not given. On a picture wider than 16:9 the camera turns it down further (shakeForWidth). */
  shake?: number;
  /** Degrees more (or fewer) of view from top to bottom for the cameras that follow the car: the driver's setting
   *  (game/prefs.ts); 0 if not given. */
  fov?: number;
  /** How the eye adapts to the colour of the light: the driver's setting (game/prefs.ts: ADAPT_STEPS, adapt.ts); none
   *  if not given. Over time it adapts by the frames' seconds since the stage was shown. */
  adapt?: number;
  /** The fences' posts that the car has broken by this moment (sim/physics.ts: Car.broken; in a replay, as its
   *  events say: game/replay.ts), which the picture leaves out; none if not given. */
  broken?: ReadonlySet<number>;
  /** The driving school's guide on the road (game/stops.ts): where the car would stand at rest with the brake held,
   *  from and to m past the start line; none, not shown. */
  guide?: readonly [from: number, to: number] | null;
  /** Where the camera is, which way it looks and how wide, in place of the camera that follows the car: a film
   *  (src/film.ts) works it out once a frame and shows the same frame in several views, each with a chaser of its own
   *  that would otherwise move on its own. */
  eye?: { position: Vector3; quaternion: Quaternion; fov: number; near: number };
}
export interface View {
  /** Builds the picture of a stage and of the car that drives it, in the light of the world (`placeOf` in light.ts;
   *  under a dome, the dome's), in the environment's weather and at its hour, with its gravity and air for the dust. It
   *  replaces the stage that was shown. `box`: a box painted on the road, from and to m past the start line, for the
   *  lesson that stops in it (game/school.ts: BOX). */
  show(st: Stage, vehicle: Vehicle, world: Environment, env: Environment, box?: readonly [from: number, to: number]): void;
  /** Builds the pictures of a portal track's stages, in the order they are driven, each with its portals (portal.ts),
   *  before they are shown: `show` of one of these stages takes it as it is and keeps it when another is shown, so that
   *  little is left to do at a portal. The portal at each one's finish shows the next and the one at its start the one
   *  before, each drawn here once in its own light (`portalPicture`). They replace those that were built before; none
   *  frees them. A stage is shown after it, which sets the light again. */
  prepare(stages: readonly { st: Stage; world: Environment; env: Environment }[]): void;
  /** Another car, or the same one set up otherwise, on the stage and in the world that are shown: the land, the light,
   *  the dust, the wheels' marks and the eye's adaptation stay as they are. */
  swapCar(vehicle: Vehicle): void;
  draw(frame: Frame): void;
  /** Fits the picture to the size the canvas has on the page. */
  resize(): void;
  /** Where the camera was at the last picture: for the sound, which a camera outside the car hears from there. */
  eye(): Vec3;
  /** How bright each portal's picture of the portal track prepared is, the mean of its pixels' channels, 0 to 255
   *  (none: no track): for tools/smoke.mjs, that none is black. Read back from the graphics card when asked. */
  portalBrightness(): number[];
  /** How many geometries and textures the graphics card holds: a stage that is replaced must free its own. */
  memory(): { geometries: number; textures: number };
  /** The field of view of the picture last drawn, degrees from top to bottom: for tools/smoke.mjs. */
  fov(): number;
  /** What the last picture took, all its passes together (the sun's depth map and the scene): for the benchmark. */
  drawn(): { calls: number; triangles: number };
  /** The graphics card as the browser names it, and how the picture is drawn: the pixel ratio, the drawing buffer in
   *  pixels and the antialiasing's samples. For the benchmark (game/bench.ts). */
  device(): { gpu: string; ratio: number; buffer: [number, number]; samples: number };
}

/** Throws when the browser has no WebGL 2. */
export function createView(canvas: HTMLCanvasElement): View {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.outputColorSpace = LinearSRGBColorSpace;      // the shaders write the colours of the textures as they are
  // the counts of draw calls and triangles are of a whole picture, whose passes each render: reset at each picture
  renderer.info.autoReset = false;
  const textures = makeTextures();
  const noise = noiseTexture(textures), world = createWorld(arrayTexture(textures, Math.min(4, renderer.capabilities.getMaxAnisotropy())), noise);
  const { sky, material: skyMaterial, geometry: skyGeometry } = createSky(noise, world.uAdapt);

  const scene = new Scene(), camera = new PerspectiveCamera(62, 1, 0.3, FAR), chaser = createChaser();
  const skyMesh = new Mesh(skyGeometry, skyMaterial); skyMesh.frustumCulled = false; skyMesh.renderOrder = -1;
  skyMesh.layers.set(NO_SHADOW_LAYER); camera.layers.enable(NO_SHADOW_LAYER); camera.layers.enable(WATCH_LAYER);
  scene.add(skyMesh);
  // the sun's depth map, read with the hardware's comparison (four samples each, filtered)
  const depth = new DepthTexture(SHADOW_SIZE, SHADOW_SIZE);
  depth.compareFunction = LessEqualCompare; depth.minFilter = depth.magFilter = LinearFilter;
  const shadowTarget = new WebGLRenderTarget(SHADOW_SIZE, SHADOW_SIZE, { depthTexture: depth, depthBuffer: true });
  const sunCamera = new OrthographicCamera(-SHADOW_HALF, SHADOW_HALF, SHADOW_HALF, -SHADOW_HALF, 0, SHADOW_DEPTH), depthOnly = depthMaterial(world), depthWatch = depthMaterial(world, true);
  world.uShadow.value = depth; world.uShadowTexel.value = 2 * SHADOW_HALF / SHADOW_SIZE;
  // Cleared once now, so that the map is made with its comparison on: a shadow sampler bound to a texture that is not
  // made fails every draw, even where the shader does not read it (where the sun casts no shadow).
  renderer.setRenderTarget(shadowTarget); renderer.clear(); renderer.setRenderTarget(null);
  let sunDir: Vec3 = [0, 1, 0], shadows = false, shadowDepth = SHADOW_DEPTH;
  // the rain: streaks around the eye, drawn only in the rain
  const rain = createRain(2500), rainGeometry = new BufferGeometry(), rainColour = new Vector3();
  const rainLines = new BufferAttribute(rain.lines, 3); rainLines.setUsage(DynamicDrawUsage); rainGeometry.setAttribute('position', rainLines);
  const rainMesh = new LineSegments(rainGeometry, rainMaterial(world, rainColour));
  rainMesh.frustumCulled = false; rainMesh.renderOrder = 2; rainMesh.layers.set(NO_SHADOW_LAYER); rainMesh.visible = false;
  scene.add(rainMesh);
  const eyeWas = new Vector3();
  const right = new Vector3(), up = new Vector3(), back = new Vector3(), size = new Vector2();
  let lamps = 0;
  // the dust and the stones
  const carBox = createCarBox(), dust = createDust(), dustAlbedo = new Vector3(), stoneAlbedo = new Vector3(), dustGeo = dustGeometry(dust);
  const dustMat = dustMaterial(world, carBox, noise, dustAlbedo, stoneAlbedo), dustMesh = new Mesh(dustGeo, dustMat);
  dustMesh.frustumCulled = false; dustMesh.renderOrder = 3; dustMesh.layers.set(NO_SHADOW_LAYER);
  scene.add(dustMesh);
  // steam and smoke from a hurt engine (dust.ts: raiseFumes), each drawn as the dust is, in its own colour
  const fumes = ([STEAM, SMOKE] as const).map((g, i) => {
    const d = createDust(2 + i), geo = dustGeometry(d), mat = dustMaterial(world, carBox, noise, new Vector3().fromArray(g.albedo), new Vector3()), mesh = new Mesh(geo, mat);
    mesh.frustumCulled = false; mesh.renderOrder = 3; mesh.layers.set(NO_SHADOW_LAYER); scene.add(mesh);
    return { d, geo, mat, grain: g };
  });
  const [steam, smoke] = fumes as [typeof fumes[0], typeof fumes[0]];
  // the sand that the wheels throw (sand.ts), finer torn than the dust
  const sand = createSand(), sandAlbedo = new Vector3(), sandGeo = dustGeometry(sand), sandMat = dustMaterial(world, carBox, noise, sandAlbedo, new Vector3(), SAND_RAG), sandMesh = new Mesh(sandGeo, sandMat);
  sandMesh.frustumCulled = false; sandMesh.renderOrder = 3; sandMesh.layers.set(NO_SHADOW_LAYER); scene.add(sandMesh);
  let sandKind: SandKind | null = null, sheetNew = 0;
  // the haze round the eye where it is in any of them (dust.ts: dustAround): the looks through a grid over the picture,
  // the optical depth along each, and the colour, by how much each cloud adds
  const corners = new Float32Array(AROUND_GRID[0] * AROUND_GRID[1] * 3).map((_, i) => { const n = Math.floor(i / 3), [w, h] = AROUND_GRID; return i % 3 === 0 ? n % w / (w - 1) * 2 - 1 : i % 3 === 1 ? Math.floor(n / w) / (h - 1) * 2 - 1 : 0; });
  const looksAround = new Float32Array(corners.length), around = new Float32Array(corners.length / 3), aroundAlbedo = new Vector3();
  const aroundGeo = aroundGeometry(corners, AROUND_GRID[0], around), aroundMat = aroundMaterial(world, aroundAlbedo), aroundMesh = new Mesh(aroundGeo, aroundMat);
  aroundMesh.frustumCulled = false; aroundMesh.renderOrder = 5; aroundMesh.layers.set(NO_SHADOW_LAYER); aroundMesh.visible = false; scene.add(aroundMesh);
  const clouds: { c: Cloud; albedo: Vector3 }[] = [{ c: dust, albedo: dustAlbedo }, { c: sand, albedo: sandAlbedo }, ...fumes.map(x => ({ c: x.d, albedo: new Vector3().fromArray(x.grain.albedo) }))];
  /** Works out the haze round the eye for the camera as it stands, and shows it if there is any. */
  const hazeRound = (tan: number, near: number): void => {
    for (let i = 0; i < around.length; i++) {
      const x = corners[i * 3]! * tan * camera.aspect, y = corners[i * 3 + 1]! * tan, l = Math.hypot(x, y, 1);
      looksAround[i * 3] = (right.x * x + up.x * y - back.x) / l; looksAround[i * 3 + 1] = (right.y * x + up.y * y - back.y) / l; looksAround[i * 3 + 2] = (right.z * x + up.z * y - back.z) / l;
    }
    around.fill(0); aroundAlbedo.set(0, 0, 0);
    let all = 0;
    for (const { c, albedo } of clouds) {
      dustAround(c, [camera.position.x, camera.position.y, camera.position.z], looksAround, around);
      let sum = 0;
      for (const t of around) sum += t;
      aroundAlbedo.addScaledVector(albedo, sum - all); all = sum;
    }
    // (empty on a stage's first pictures, so that the graphics card has its shader before it is needed)
    aroundMesh.visible = all / around.length > 0.002 || sheetNew > 0;
    if (sheetNew > 0) sheetNew--;
    if (!aroundMesh.visible) return;
    if (all > 0) aroundAlbedo.multiplyScalar(1 / all);
    aroundMat.uniforms.uSheet!.value = near; aroundGeo.getAttribute('depth').needsUpdate = true;
  };
  // the wheels' marks on the ground
  const tracks = createTracks(), trackGeo = trackGeometry(tracks.pos, tracks.shade), trackMesh = new Mesh(trackGeo, trackMaterial(world));
  trackMesh.frustumCulled = false; trackMesh.renderOrder = 1; trackMesh.layers.set(NO_SHADOW_LAYER);
  scene.add(trackMesh);
  let grain: Grain = STONE, air: DustAir = { density: 0, viscosity: 0, path: Infinity, gravity: 0 };
  // the wind (sim/wind.ts), and the dust devils that it carries on Mars
  let wind: Wind | null = null, devils = false;
  const devilCloud = createDevils(), devilAlbedo = new Vector3().fromArray(MARS_DUST.albedo), devilGeo = dustGeometry(devilCloud), devilMat = dustMaterial(world, carBox, noise, devilAlbedo, new Vector3(), DEVIL_RAG), devilMesh = new Mesh(devilGeo, devilMat);
  devilMesh.frustumCulled = false; devilMesh.renderOrder = 3; devilMesh.layers.set(NO_SHADOW_LAYER); scene.add(devilMesh);
  clouds.push({ c: devilCloud, albedo: devilAlbedo });
  const blowing: Vec3 = [0, 0, 0];
  /** Sets the wind that every shader reads, at a time. */
  const blow = (w: Wind, t: number): void => {
    windTime(w, t);
    world.uWind.value.set(w.to[0], w.to[1], w.speed, w.lift < Infinity ? w.lift : 0); world.uGusts.value.fromArray(w.phase);
    const pull = w.speed / 4;
    world.uBend.value.set(LEAN * w.density * pull * pull, SHAKE * Math.sqrt(w.density) * pull);
    world.uDrifted.value.set(...DRIFT_TILES.map(([long, , pace]) => w.speed * pace * t / long % 1) as [number, number]);
    sky.uCloudsTo.value.set(w.to[0], w.to[1]);
  };
  let wet = false, shown: Stage | null = null;
  // the light's white, for the eye's adaptation, the seconds since the stage was shown and the degree it was set at
  let white: [number, number, number] = [1, 1, 1], adaptSeen = 0, adaptAt = -1;
  let stage: StageView | null = null, car: CarView | null = null, ghost: GhostView | null = null;
  // how the car is drawn on this stage, for another in its place; and the cars replaced since the last picture, which
  // are freed after the next: freed before it, the last car of its shaders would take them along, and the next picture
  // would wait while the graphics card compiled them again
  let carLook: { skyShare: number; tyres: TyreMaterial['id'] } = { skyShare: 1, tyres: 'rubber' };
  const replaced: { dispose(): void }[] = [];
  // the stages built ahead (prepare), which are kept while another is shown
  const ready = new Map<Stage, StageView>(), isReady = (v: StageView): boolean => [...ready.values()].includes(v);
  // the pictures that the portals of those stages show, and those of the stages built before, freed when the next stage
  // is shown (a stage shown may still show them until then)
  let portalPictures: WebGLRenderTarget[] = [], portalPicturesBefore: WebGLRenderTarget[] = [];
  const portalCamera = new PerspectiveCamera(64, PORTAL_PICTURE[0] / PORTAL_PICTURE[1], 0.3, FAR);
  portalCamera.layers.enable(NO_SHADOW_LAYER); portalCamera.layers.enable(WATCH_LAYER);
  /** LHS 1140 b's sea round its islands (cars-and-worlds.md), where it has air to keep it liquid. */
  const seaOn = (planet: Environment): boolean => planet.land.id === 'lhs1140b' && planet.airDensity > 0;
  /** Draws one triangle of every part of a stage into a target of one pixel, so that the graphics card has all of it before
   *  it is shown: a part's buffers are sent whole when it is first drawn, which is else at a portal, all at once. */
  const warm = (v: StageView): void => {
    const apart = new Scene(), pixel = new WebGLRenderTarget(1, 1), were: (() => void)[] = [];
    v.group.traverse(o => { 
      if (!(o instanceof Mesh)) return;
      const g = o.geometry as BufferGeometry, { visible, frustumCulled } = o, { start, count } = g.drawRange, many = g instanceof InstancedBufferGeometry ? g.instanceCount : 0;
      o.visible = true; o.frustumCulled = false; g.setDrawRange(start, Math.min(3, count)); if (g instanceof InstancedBufferGeometry) g.instanceCount = Math.min(1, many);
      were.push(() => { o.visible = visible; o.frustumCulled = frustumCulled; g.setDrawRange(start, count); if (g instanceof InstancedBufferGeometry) g.instanceCount = many; });
    });
    apart.add(v.group); renderer.setRenderTarget(pixel); renderer.render(apart, camera); renderer.setRenderTarget(null);
    for (const back of were) back();
    apart.remove(v.group); pixel.dispose();
  };
  const free = (): void => { for (const x of replaced) x.dispose(); replaced.length = 0; };
  /** Sets the world's light for a stage (`placeOf` in light.ts; under a dome, the dome's) in its weather and at its
   *  hour: the sun, the sky, the haze, the sea, the shadows, the lamps and the rain. */
  const light = (st: Stage, planet: Environment, env: Environment): ReturnType<typeof lightIn> => {
    const conditions = env.conditions, wet = !st.dome && conditions?.weather === 'rain';
    const L = lightIn(placeOf(planet), st.dome ? undefined : conditions, { snow: st.def.surface === 'snow', dome: !!st.dome, bare: !st.land.plants });
    world.uSun.value.fromArray(L.sunDir); world.uSunCol.value.fromArray(L.sun); world.uAmb.value.fromArray(L.sky); world.uGround.value.fromArray(L.ground);
    world.uZenith.value.fromArray(L.zenith); world.uHorizon.value.fromArray(L.horizon);
    world.uFogCol.value.fromArray(L.horizon); world.uExt.value.fromArray(L.extinction); world.uCurv.value = L.curvature;
    sky.uHorizon.value.fromArray(L.horizon); sky.uZenith.value.fromArray(L.zenith); sky.uSunDir.value.fromArray(L.sunDir); sky.uSunR.value = L.sunRadius;
    sky.uDisc.value.fromArray(L.disc); sky.uAureole.value.fromArray(L.aureole); sky.uG.value = L.g; sky.uClouds.value = L.clouds ? 1 : 0;
    const level = [0, 1, 2].map(c => L.sun[c]! * L.sunDir[1] + L.sky[c]!);
    sky.uCloud.value.set(level[0]! * 0.8, level[1]! * 0.8, level[2]! * 0.8);      // a cloud spreads 80% of the light it gets
    // a ridge far away: the lit land, through the haze of that much air
    const ridge = (d: number): number[] => [0, 1, 2].map(c => { const k = Math.exp(-L.extinction[c]! * d); return L.ground[c]! * k + L.horizon[c]! * (1 - k); });
    sky.uRidgeFar.value.fromArray(ridge(RIDGES[0])); sky.uRidgeNear.value.fromArray(ridge(RIDGES[1]));
    // LHS 1140 b's sea round its islands (cars-and-worlds.md), where it has air to keep it liquid: at the horizon a
    // grazing light, of which water mirrors about half (Fresnel, from memory), shows the sky's horizon
    sky.uSeaOn.value = seaOn(planet) ? 1 : 0; sky.uSea.value.set(L.horizon[0] * 0.5, L.horizon[1] * 0.5, L.horizon[2] * 0.5);
    // a sun that is too faint to see a shadow of casts none: Titan's (under a dome too, whose glass is clear)
    sunDir = L.sunDir; shadows = luminance(L.sun) > 0.05; world.uShadowOn.value = 0;
    shadowDepth = sunDir[1] > 0.5 ? SHADOW_DEPTH : 2 * SHADOW_RISE / sunDir[1];
    sunCamera.far = shadowDepth; sunCamera.updateProjectionMatrix();
    // at night the lamps, in the picture's units; in the rain a wet world, and drops as bright as the sky they show
    lamps = L.lamps * LAMP_CD; world.uLampI.value = lamps; world.uLampTan.value.set(Math.tan(LAMP_SPREAD[0]), Math.tan(LAMP_SPREAD[1]));
    world.uWet.value = wet ? 1 : 0; rainMesh.visible = wet;
    rainColour.set((L.zenith[0] + L.horizon[0]) / 2, (L.zenith[1] + L.horizon[1]) / 2, (L.zenith[2] + L.horizon[2]) / 2);
    return L;
  };

  /** Draws a stage, in its light, into `target`, as the chase camera would see it some way along it with no car there:
   *  what a portal to it shows (gl.ts: PORTAL_FS takes the sky and the far land from it). Until 2026-12-17 the portal
   *  showed the menu's picture of the stage, taken by tools/pictures.mjs; now it is drawn by the page as it is. The
   *  picture is left as a camera set for sunlight takes it, and the sheet adapts it as the eye is where it is seen. */
  const portalPicture = (v: StageView, st: Stage, planet: Environment, env: Environment, target: WebGLRenderTarget): void => {
    const L = light(st, planet, env);
    blow(windOf(st, env), 0); world.uDrift.value.fromArray(sandOf(st, env).albedo);
    world.uAdapt.value.set(...adaptation(L.white, 0)); world.uLampI.value = 0; world.uShadowOn.value = 0;
    // the chase camera over a car some way along the stage (portal.ts: portalEye)
    const at = portalEye(st);
    portalCamera.position.fromArray(at.eye); portalCamera.up.set(0, 1, 0);
    portalCamera.lookAt(...at.at); portalCamera.updateMatrixWorld();
    portalCamera.matrixWorld.extractBasis(right, up, back);
    const tan = Math.tan(portalCamera.fov * Math.PI / 360);
    sky.uR.value.copy(right); sky.uU.value.copy(up); sky.uF.value.copy(back).negate(); sky.uTan.value.set(tan * portalCamera.aspect, tan); sky.uTime.value = 0;
    world.uEye.value.copy(portalCamera.position); world.uTime.value = 0; world.uCar.value.fromArray(at.car);
    v.update(portalCamera.position.x, portalCamera.position.z);
    // the sky and this stage alone: what else the scene holds (the stage shown, the car, the dust, the rain) is put out
    const out = scene.children.filter(o => o !== skyMesh && o.visible);
    for (const o of out) o.visible = false;
    scene.add(v.group);
    renderer.setRenderTarget(target); renderer.render(scene, portalCamera); renderer.setRenderTarget(null);
    scene.remove(v.group);
    for (const o of out) o.visible = true;
  };

  return {
    prepare(stages) {
      for (const v of ready.values()) if (v !== stage) v.dispose();
      // (the one shown is freed as any stage is, when the next is shown)
      ready.clear();
      portalPicturesBefore.push(...portalPictures);
      portalPictures = stages.map(() => new WebGLRenderTarget(PORTAL_PICTURE[0], PORTAL_PICTURE[1], { depthBuffer: true, samples: 4 }));
      const views = stages.map(({ st, world: planet, env }, i) => {
        const passage = { from: portalPictures[i - 1]?.texture ?? null, to: portalPictures[i + 1]?.texture ?? null };
        const v = createStageView(st, world, !(env.airDensity > 0), planet.land, seaOn(planet), undefined, passage);
        ready.set(st, v); warm(v);
        return v;
      });
      stages.forEach(({ st, world: planet, env }, i) => portalPicture(views[i]!, st, planet, env, portalPictures[i]!));
      adaptAt = -1;
    },
    swapCar(vehicle) {
      if (!car || !ghost) return;
      scene.remove(car.group, ghost.group); replaced.push(car, ghost);
      car = createCarView(vehicle, world, carLook.skyShare, wet, carLook.tyres); ghost = createGhostView(vehicle, world, carLook.tyres);
      scene.add(car.group, ghost.group);
    },
    show(st, vehicle, planet, env, box) {
      const conditions = env.conditions;
      // in the rain the wheels throw spray, not dust (dust.ts: SPRAY)
      wet = !st.dome && conditions?.weather === 'rain';
      shown = st; grain = wet ? sprayOf(st) : dustOf(st, env); air = dustAir(env); sandKind = sandOf(st, env); clearDust(dust); clearSand(sand); sheetNew = 3; clearTracks(tracks); for (const f of fumes) clearDust(f.d);
      chaser.world(env.gravity, env.airDensity);
      dustAlbedo.fromArray(grain.albedo); stoneAlbedo.fromArray(stoneColour(st, env)); sandAlbedo.fromArray(sandKind.albedo);
      wind = windOf(st, env); devils = hasDevils(st, env); world.uDrift.value.fromArray(sandKind.albedo);
      if (stage) { scene.remove(stage.group); if (!isReady(stage)) stage.dispose(); }
      for (const t of portalPicturesBefore) t.dispose();
      portalPicturesBefore = [];
      if (car) { scene.remove(car.group); car.dispose(); }
      if (ghost) { scene.remove(ghost.group); ghost.dispose(); }
      const L = light(st, planet, env), ocean = seaOn(planet);
      white = [L.white[0], L.white[1], L.white[2]]; adaptSeen = 0; adaptAt = -1;
      stage = ready.get(st) ?? createStageView(st, world, !(env.airDensity > 0), planet.land, ocean, box); const tyres = tyresOf(vehicle, env).id;
      carLook = { skyShare: L.skyShare, tyres };
      car = createCarView(vehicle, world, L.skyShare, wet, tyres); ghost = createGhostView(vehicle, world, tyres);
      scene.add(stage.group, car.group, ghost.group);
    },
    draw(f) {
      renderer.info.reset();
      if (!stage || !car || !ghost) return;
      if (f.eye) {
        camera.position.copy(f.eye.position); camera.quaternion.copy(f.eye.quaternion);
        if (camera.fov !== f.eye.fov || camera.near !== f.eye.near) { camera.fov = f.eye.fov; camera.near = f.eye.near; camera.updateProjectionMatrix(); }
      } else {
        const shot = chaser.follow(f.car, f.camera, f.look, f.dt, f.snap, f.calm, f.shake, camera.aspect, f.fov);
        camera.position.set(shot.eye[0], shot.eye[1], shot.eye[2]); camera.up.set(shot.up[0], shot.up[1], shot.up[2]); camera.lookAt(shot.at[0], shot.at[1], shot.at[2]);
        if (camera.fov !== shot.fov || camera.near !== shot.near) { camera.fov = shot.fov; camera.near = shot.near; camera.updateProjectionMatrix(); }
      }
      camera.updateMatrixWorld();
      camera.matrixWorld.extractBasis(right, up, back);
      // the eye's adaptation to the colour of the light, set again when its degree has moved by a thousandth
      adaptSeen += f.dt;
      const degree = degreeOf(f.adapt ?? 0, adaptSeen);
      if (Math.abs(degree - adaptAt) > 1e-3) { adaptAt = degree; const m = adaptation(white, degree); world.uAdapt.value.set(...m); }
      const tan = Math.tan(camera.fov * Math.PI / 360);
      sky.uR.value.copy(right); sky.uU.value.copy(up); sky.uF.value.copy(back).negate(); sky.uTan.value.set(tan * camera.aspect, tan); sky.uTime.value = f.time;
      world.uEye.value.copy(camera.position); world.uTime.value = f.time; world.uCar.value.set(f.car.pos[0], f.car.pos[1], f.car.pos[2]);
      carBox.uBoxR.value.fromArray(f.car.right); carBox.uBoxU.value.fromArray(f.car.up); carBox.uBoxB.value.fromArray(f.car.fwd).negate();
      boxOf(f.car.spec, carBox.uBoxLo.value, carBox.uBoxHi.value);
      if (wind) blow(wind, f.time);
      stage.update(camera.position.x, camera.position.z);
      stage.breakPosts(f.broken ?? NONE_BROKEN);
      stage.guide(f.guide ?? null);
      car.update(f.car, f.brake, true, f.camera === 'cockpit', f.time, f.bang ?? 0);
      const pixel = tan / renderer.getDrawingBufferSize(size).y;
      for (const m of [dustMat, sandMat, devilMat, ...fumes.map(x => x.mat)]) { m.uniforms.uNear!.value = f.camera === 'cockpit' ? CABIN_DEPTH : 0; m.uniforms.uPixel!.value = pixel; }
      ghost.update(f.ghost, f.car);
      if (lamps > 0) {
        // the lamps: at the car's front, LAMP_HEIGHT over the road, aimed LAMP_AIM down
        const c = f.car, F = c.fwd, U = c.up, R = c.right, lift = LAMP_HEIGHT - c.rideH, ahead = c.spec.a + 0.8, ca = Math.cos(LAMP_AIM), sa = Math.sin(LAMP_AIM);
        const at = (side: number): [number, number, number] => [0, 1, 2].map(k => c.pos[k]! + F[k]! * ahead + U[k]! * lift + R[k]! * side * LAMP_APART) as [number, number, number];
        world.uLampA.value.fromArray(at(-1)); world.uLampB.value.fromArray(at(1));
        world.uLampDir.value.set(F[0] * ca - U[0] * sa, F[1] * ca - U[1] * sa, F[2] * ca - U[2] * sa);
        world.uLampUp.value.set(U[0] * ca + F[0] * sa, U[1] * ca + F[1] * sa, U[2] * ca + F[2] * sa);
      }
      if (rainMesh.visible) {
        // the eye's velocity, from its move since the last frame (none at a snap, when it jumps)
        const v: Vec3 = f.dt > 0 && !f.snap ? [(camera.position.x - eyeWas.x) / f.dt, (camera.position.y - eyeWas.y) / f.dt, (camera.position.z - eyeWas.z) / f.dt] : [0, 0, 0];
        stepRain(rain, [camera.position.x, camera.position.y, camera.position.z], v, f.dt, f.car, wind ? windAt(wind, camera.position.x, camera.position.z, RAIN_WIND, blowing) : undefined);      // none in the cabin
        rainGeometry.setDrawRange(0, rain.drawn * 2); rainLines.needsUpdate = true;
      }
      eyeWas.copy(camera.position);
      if (shown) {
        raiseDust(dust, f.car, wet, f.dt); raiseFanDust(dust, f.car, air, wet, f.dt); stepDust(dust, shown, grain, air, f.dt, Infinity, wind ?? undefined);
        showCloud(dustGeo, dust);
        if (sandKind) { throwSand(sand, f.car, sandKind, wet, f.dt); stepSand(sand, shown, sandKind, air, f.dt, wind ?? undefined); showCloud(sandGeo, sand); }
        // (a replay that jumps, or a car put back on the road: what its engine let out before is not where it is now)
        if (f.snap) for (const x of fumes) clearDust(x.d);
        raiseFumes(steam.d, f.car, steamRate(f.car), 0.35, air, f.dt); raiseFumes(smoke.d, f.car, smokeRate(f.car), 0.8, air, f.dt);
        for (const x of fumes) {
          stepDust(x.d, shown, x.grain, air, f.dt, x.grain === STEAM ? STEAM_FADE : Infinity, wind ?? undefined);
          showCloud(x.geo, x.d);
        }
        if (devils && wind) standDevils(devilCloud, shown, wind, stage.landAt); else devilCloud.drawn = 0;
        devilMesh.visible = devils; showCloud(devilGeo, devilCloud);
        hazeRound(tan, f.camera === 'cockpit' ? CABIN_DEPTH : camera.near * 1.5);
        // (a car put back on the road, however near: its marks do not join those from before)
        if (f.snap) tracks.state.fill(0);
        if (f.dt > 0) layTracks(tracks, f.car, wet);
        const fresh = takeFresh(tracks);
        if (fresh.length) {
          const p = trackGeo.getAttribute('position') as BufferAttribute, s = trackGeo.getAttribute('shade') as BufferAttribute;
          p.clearUpdateRanges(); s.clearUpdateRanges();
          for (const [first, n] of fresh) { p.addUpdateRange(first * 12, n * 12); s.addUpdateRange(first * 4, n * 4); }
          p.needsUpdate = true; s.needsUpdate = true;
        }
      }
      if (shadows) {
        // the box: ahead of the eye, at the car's height
        const ax = -back.x, az = -back.z, l = Math.hypot(ax, az) || 1;
        const b = shadowBox([camera.position.x + ax / l * SHADOW_AHEAD, f.car.pos[1], camera.position.z + az / l * SHADOW_AHEAD], sunDir, SHADOW_HALF, shadowDepth, SHADOW_SIZE);
        sunCamera.position.set(b.eye[0], b.eye[1], b.eye[2]); sunCamera.up.set(b.up[0], b.up[1], b.up[2]);
        sunCamera.lookAt(b.eye[0] + b.fwd[0], b.eye[1] + b.fwd[1], b.eye[2] + b.fwd[2]); sunCamera.updateMatrixWorld();
        scene.overrideMaterial = depthOnly;
        renderer.setRenderTarget(shadowTarget); renderer.render(scene, sunCamera);
        // then the spectators, turned to watch the car, into the same map
        scene.overrideMaterial = depthWatch; sunCamera.layers.set(WATCH_LAYER); renderer.autoClear = false;
        renderer.render(scene, sunCamera);
        renderer.autoClear = true; sunCamera.layers.set(0);
        scene.overrideMaterial = null; renderer.setRenderTarget(null);
        world.uShadowM.value.multiplyMatrices(TO_MAP, sunCamera.projectionMatrix).multiply(sunCamera.matrixWorldInverse);
        world.uShadowOn.value = 1;
      }
      renderer.render(scene, camera);
      if (replaced.length) free();
    },
    portalBrightness: () => portalPictures.map(t => {
      const [w, h] = PORTAL_PICTURE, px = new Uint8Array(w * h * 4);
      renderer.readRenderTargetPixels(t, 0, 0, w, h, px);
      let sum = 0;
      for (let i = 0; i < px.length; i += 4) sum += px[i]! + px[i + 1]! + px[i + 2]!;
      return sum / (3 * w * h);
    }),
    memory: () => ({ geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures }),
    fov: () => camera.fov,
    drawn: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }),
    device() {
      // Chrome names the card only through the debug extension; Firefox and Safari name it (as far as they tell) as the
      // renderer, and Firefox warns that the extension is going
      const gl = renderer.getContext(), named = String(gl.getParameter(gl.RENDERER)), ext = named === 'WebKit WebGL' ? gl.getExtension('WEBGL_debug_renderer_info') : null;
      const size = renderer.getDrawingBufferSize(new Vector2());
      return { gpu: ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : named, ratio: renderer.getPixelRatio(), buffer: [size.x, size.y], samples: Number(gl.getContextAttributes()?.antialias ? gl.getParameter(gl.SAMPLES) : 0) };
    },
    eye() { return [camera.position.x, camera.position.y, camera.position.z]; },
    resize() {
      const width = canvas.clientWidth, height = canvas.clientHeight;
      if (!width || !height) return;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    },
  };
}
