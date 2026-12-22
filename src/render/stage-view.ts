// A stage as three.js objects: the land and the road in chunks, the gates, what stands beside the road, and the
// scenery as instances.

import { Group, Matrix4, Mesh, Vector3, type BufferGeometry, type Material, type Texture } from 'three';
import { BASE_KINDS, LIFE_KINDS, gridH, roadAt, type Instances, type BuildingKind, type InstanceKind, type Stage } from '../sim/stage.ts';
import { NO_SHADOW_LAYER, WATCH_LAYER, chunkGeometry, instancedGeometry, meshGeometry, portalGeometry, portalMaterial, worldMaterial, type World } from './gl.ts';
import { buildBase, buildLife, buildBirch, buildBuilding, buildCamera, buildFern, buildPerson, buildRock, buildSpruce, buildStone, buildTuft } from './models.ts';
import { buildFarLand } from './far-land.ts';
import type { Land } from '../sim/land.ts';
import { portalSheet, type Passage } from './portal.ts';
import { buildRoadsideMesh } from './roadside.ts';
import { buildArchMesh, buildBoxMesh, buildDomeMesh, buildGuideBar, guidePlace, shoreDrop, shores, buildGateMesh, buildRoadMesh, buildTerrainMesh, type Chunk } from './stage-mesh.ts';
import { themeOf } from './theme.ts';

const DRAW_DIST = 2500;     // metres: the scenery is drawn this far (the land at every distance). Under a dome, all of it
const NEAR = 150;           // ferns and grass are drawn this far, and the spruces with all their sides
const ROADSIDE = 900;       // posts, poles and signs are drawn this far: past it a pole is a third of a pixel across
const PEOPLE = 400;         // spectators are drawn this far: a crowd across a valley is seen
const LIFE = 400;           // the life of LHS 1140 b is drawn this far: a dark patch on snow is seen from afar

interface Part { chunk: Chunk; mesh: Mesh; near: boolean; far: boolean; reach?: number }

export interface StageView {
  group: Group;
  /** Shows the chunks that are near enough to the eye. three.js leaves out those that are not in the picture. */
  update(eyeX: number, eyeZ: number): void;
  /** Takes out of the picture the fences' posts that are broken (their places in Obstacles.list: physics.ts, breaks),
   *  with the rails on each, and puts back any other. */
  breakPosts(broken: ReadonlySet<number>): void;
  /** The driving school's guide (game/stops.ts): a bar across the road at each end of where the car would stand at rest,
   *  from and to m past the start line; none hides it. Only where a lesson's box is painted. */
  guide(span: readonly [from: number, to: number] | null): void;
  /** The land's height at a place, m, near the road or far from it (far-land.ts); NaN where the picture has no land. */
  landAt(x: number, z: number): number;
  dispose(): void;
}

/** `airless`: the stage is on a world with no air and not under a dome, so its splits have signs and not arches.
 *  `outside`: the world's land, which is seen through a dome's glass. `ocean`: the world has a sea round its islands.
 *  `passage`: on a portal track, the portals at its gates, and then no arches stand at thirds of it, where no split is. */
export function createStageView(st: Stage, world: World, airless = false, outside?: Land, ocean = false, box?: readonly [from: number, to: number], passage?: Passage<Texture>): StageView {
  const th = themeOf(st.def, st.land), group = new Group(), parts: Part[] = [], owned: (BufferGeometry | Material | Texture)[] = [];
  const reach = st.dome ? st.dome.r * 2 : DRAW_DIST;
  // the land's textures are laid without their repeat (gl.ts: VARY)
  const solid = worldMaterial(world), ground = worldMaterial(world, { varied: true });
  owned.push(solid, ground);
  const keep = <T extends BufferGeometry>(g: T): T => { owned.push(g); return g; };
  const add = (g: BufferGeometry, material: Material, chunk: Chunk, near = false, far = false, most?: number): Mesh => {
    const mesh = new Mesh(g, material); mesh.matrixAutoUpdate = false;
    group.add(mesh); parts.push({ chunk, mesh, near, far, ...(most !== undefined ? { reach: most } : {}) });
    return mesh;
  };

  const land = buildTerrainMesh(st), road = buildRoadMesh(st);
  // on LHS 1140 b's islands, what stands where the picture lowers the land toward the sea is lowered with it
  const lowered = (it: Instances): Instances => {
    if (!shores(st) || !it.count) return it;
    const data = it.data.slice();
    for (let i = 0; i < data.length; i += 8) data[i + 1] = data[i + 1]! + shoreDrop(st, data[i]!, data[i + 2]!);
    return { ...it, data };
  };
  const landG = keep(meshGeometry(land.mesh)), roadG = keep(meshGeometry(road.mesh));
  // the land far from the road: always drawn, and left out by three.js where it is not in the picture
  const far = buildFarLand(st, outside, ocean);
  if (far) {
    const farG = keep(meshGeometry(far.mesh));
    for (const c of far.chunks) { const m = new Mesh(keep(chunkGeometry(farG, c)), ground); m.matrixAutoUpdate = false; group.add(m); }
  }
  // the sea, with a gloss: water reflects 2% straight on and more at a slant, and its floes, rough, little (Fresnel's
  // f0 of water; the roughness chosen, for a swell); laid without its repeat, which shows from a road by the shore
  if (far?.sea) {
    const water = worldMaterial(world, { varied: true, calm: true, gloss: { f0: 0.02, roughness: 0.25 } }), seaG = keep(meshGeometry(far.sea.mesh));
    owned.push(water);
    for (const c of far.sea.chunks) { const m = new Mesh(keep(chunkGeometry(seaG, c)), water); m.matrixAutoUpdate = false; group.add(m); }
  }
  // the land and the road are drawn at every distance, as the far land is, which leaves out the cells they cover;
  // three.js leaves out a chunk that is not in the picture
  for (const c of [...land.chunks.map(c => chunkGeometry(landG, c)), ...road.chunks.map(c => chunkGeometry(roadG, c))]) {
    const m = new Mesh(keep(c), ground); m.matrixAutoUpdate = false; group.add(m);
  }
  // The gates are seen from their front faces only, like the rest: the tape is two sheets in one place, one facing
  // each way, and with both faces drawn the two fight for every pixel.
  const gates = new Mesh(keep(meshGeometry(buildGateMesh(st, [...(passage?.from ? ['start'] as const : []), ...(passage?.to ? ['finish'] as const : [])]))), solid); gates.frustumCulled = false; gates.matrixAutoUpdate = false;
  group.add(gates);
  // the splits' arches, or signs where there is no air: a mesh of their own, so that the gates' stays as the reference records it
  if (!passage) {
    const arches = new Mesh(keep(meshGeometry(buildArchMesh(st, airless))), solid); arches.frustumCulled = false; arches.matrixAutoUpdate = false;
    group.add(arches);
  }
  // the portals' sheets, which give their own light and cast no shadow
  // (their pictures are the view's: view.ts, portalPicture)
  for (const [kind, picture] of [['start', passage?.from], ['finish', passage?.to]] as const) if (picture) {
    const s = portalSheet(st, kind), look = portalMaterial(world, picture, s.w, s.h);
    const sheet = new Mesh(keep(portalGeometry(s.corners)), look); sheet.matrixAutoUpdate = false; sheet.layers.set(NO_SHADOW_LAYER);
    owned.push(look); group.add(sheet);
  }
  // a lesson's box, painted on the road
  if (box) { const marks = new Mesh(keep(meshGeometry(buildBoxMesh(st, box[0], box[1]))), solid); marks.frustumCulled = false; marks.matrixAutoUpdate = false; group.add(marks); }
  // the guide, two bars across the road as wide as the box's, placed each frame where it says
  const bars: Mesh[] = [];
  if (box) {
    const bar = keep(meshGeometry(buildGuideBar(roadAt(st, st.startS + (box[0] + box[1]) / 2).hw - 0.5)));
    for (let k = 0; k < 2; k++) { const m = new Mesh(bar, solid); m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; group.add(m); bars.push(m); }
  }
  // the dome: its footing and frame, lit as the rest is, and its clear glass, which reflects a little of the light
  // inside (lit by the sky and the ground and not by the beam, which goes through it), drawn before anything else
  // that is laid over the picture, as it is behind all of it. Neither is in the sun's depth map: the beam comes
  // through the glass, and the frame's shadow is left out (chosen; its members are far above a car)
  const shell = buildDomeMesh(st);
  if (shell) {
    const frame = new Mesh(keep(meshGeometry(shell.frame)), solid); frame.frustumCulled = false; frame.matrixAutoUpdate = false;
    const clear = worldMaterial(world, { blend: true, sunCol: new Vector3(0, 0, 0) });
    const glass = new Mesh(keep(meshGeometry(shell.glass)), clear); glass.frustumCulled = false; glass.matrixAutoUpdate = false; glass.renderOrder = -1;
    frame.layers.set(NO_SHADOW_LAYER); glass.layers.set(NO_SHADOW_LAYER);
    owned.push(clear); group.add(frame, glass);
  }
  // what stands beside the road (sim/world.ts: roadside)
  const side = buildRoadsideMesh(st);
  let sideG: BufferGeometry | null = null;
  if (side) {
    sideG = keep(meshGeometry(side.mesh));
    for (const c of side.chunks) add(keep(chunkGeometry(sideG, c)), solid, c, false, false, ROADSIDE);
  }
  // the broken posts that the picture leaves out, and the indices of the roadside's mesh as they were built
  const hidden = new Set<number>();
  let indices: Uint32Array | null = null;
  /** The spans of indices that a broken post at `o` takes out: its post, its rails to the next, and the rails of the
   *  post before it in its run, which end at it. */
  const spansOf = (o: number): [number, number][] => {
    const i = st.obst.gives?.get(o), t = i === undefined ? undefined : st.roadside[i], s = t && side?.spans.get(t);
    if (!s) return [];
    const out: [number, number][] = [[s[0], s[1]], [s[2], s[3]]], before = st.roadside[i! - 1], b = before && side!.spans.get(before);
    if (b && before!.len > 0 && Math.hypot(before!.x + before!.ax * before!.len - t!.x, before!.z + before!.az * before!.len - t!.z) < 0.01) out.push([b[2], b[3]]);
    return out;
  };

  // scenery: each kind is one model, drawn once for every instance in a chunk of the land
  const models: Record<InstanceKind, BufferGeometry> = {
    spruce: keep(meshGeometry(buildSpruce(th, 0))), birch: keep(meshGeometry(buildBirch(th))), rock: keep(meshGeometry(buildRock(th, 3))),
    // what lies on the ground near the road: ferns and grass where they grow, else stones (sim/world.ts)
    fern: keep(meshGeometry(st.land.plants ? buildFern(th) : buildStone(th, 5))), tuft: keep(meshGeometry(st.land.plants ? buildTuft(th) : buildStone(th, 9))),
  };
  const spruceLo = keep(meshGeometry(buildSpruce(th, 1)));
  for (const kind of Object.keys(st.inst) as InstanceKind[]) {
    const it = lowered(st.inst[kind]);
    for (const c of land.chunks) {
      const r = it.ranges.get(c.key!); if (!r) continue;
      const cover = kind === 'fern' || kind === 'tuft';
      add(keep(instancedGeometry(models[kind], it.data, r[0], r[1], c)), solid, c, cover || kind === 'spruce');
      if (kind === 'spruce') add(keep(instancedGeometry(spruceLo, it.data, r[0], r[1], c)), solid, c, false, true);
    }
  }
  // spectators: each turns to watch the car (gl.ts: WATCH)
  const watch = worldMaterial(world, { watch: true }); owned.push(watch);
  // and off Earth the cameras where they would stand, which turn to follow the car as they do
  const people: [BufferGeometry, typeof st.people.stand][] = [[keep(meshGeometry(buildPerson(false))), st.people.stand], [keep(meshGeometry(buildPerson(true))), st.people.sit],
    [keep(meshGeometry(buildCamera())), st.people.cameras]];
  for (const [model, it] of people) for (const c of land.chunks) {
    const r = it.ranges.get(c.key!); if (!r) continue;
    add(keep(instancedGeometry(model, it.data, r[0], r[1], c)), watch, c, false, false, PEOPLE).layers.set(WATCH_LAYER);
  }
  // buildings, each in its paint (gl.ts: BUILT)
  const built = worldMaterial(world, { built: true }); owned.push(built);
  for (const kind of Object.keys(st.buildings) as BuildingKind[]) {
    const it = st.buildings[kind]; if (!it.count) continue;
    const model = keep(meshGeometry(buildBuilding(kind)));
    for (const c of land.chunks) {
      const r = it.ranges.get(c.key!); if (!r) continue;
      add(keep(instancedGeometry(model, it.data, r[0], r[1], c)), built, c);
    }
  }
  // a camp's things and a colony's, each in its own colours
  for (const kind of BASE_KINDS) {
    const it = lowered(st.base[kind]); if (!it.count) continue;
    const model = keep(meshGeometry(buildBase(kind)));
    for (const c of land.chunks) {
      const r = it.ranges.get(c.key!); if (!r) continue;
      add(keep(instancedGeometry(model, it.data, r[0], r[1], c)), built, c);
    }
  }
  // the life of LHS 1140 b, lit as the rest is
  for (const kind of LIFE_KINDS) {
    const it = st.life[kind]; if (!it.count) continue;
    const model = keep(meshGeometry(buildLife(kind)));
    for (const c of land.chunks) {
      const r = it.ranges.get(c.key!); if (!r) continue;
      add(keep(instancedGeometry(model, it.data, r[0], r[1], c)), solid, c, false, false, LIFE);
    }
  }

  return {
    group,
    update(eyeX, eyeZ) {
      for (const p of parts) {
        const d = Math.hypot(p.chunk.x - eyeX, p.chunk.z - eyeZ);
        p.mesh.visible = d <= Math.min(reach, p.reach ?? reach) + p.chunk.r && (!p.near || d <= NEAR) && (!p.far || d > NEAR);
      }
    },
    breakPosts(broken) {
      if (!sideG?.index || (broken.size === hidden.size && [...broken].every(o => hidden.has(o)))) return;
      const index = sideG.index, a = index.array as Uint32Array;
      const built = indices ??= a.slice();
      for (const o of hidden) for (const [from, to] of spansOf(o)) a.set(built.subarray(from, to), from);
      hidden.clear();
      // a span left as triangles of no area, each of the first vertex of the span
      for (const o of broken) { hidden.add(o); for (const [from, to] of spansOf(o)) a.fill(built[from]!, from, to); }
      index.needsUpdate = true;
    },
    guide(span) {
      bars.forEach((m, k) => {
        m.visible = !!span;
        if (!span) return;
        const p = guidePlace(st, span[k]!);
        m.matrix.copy(GUIDE_BASIS.set(p.tz, 0, p.tx, p.at[0], 0, 1, 0, p.at[1], -p.tx, 0, p.tz, p.at[2], 0, 0, 0, 1)); m.matrixWorldNeedsUpdate = true;
      });
    },
    landAt(x, z) { const h = gridH(st, x, z); return h === h || !far ? h : far.heightAt(x, z); },
    dispose() { for (const o of owned) o.dispose(); },
  };
}
// the guide's bar: across the road (to its left) as x, up as y, along it as z, at its place: a turn, not a mirror
const GUIDE_BASIS = new Matrix4();
