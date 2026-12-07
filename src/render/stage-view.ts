// A stage as three.js objects: the land and the road in chunks, the gates, and the scenery as instances. From
// uploadStage and the world part of renderFrame in Loose Gravel's 09-render.js.

import { Group, Mesh, type BufferGeometry, type Material } from 'three';
import type { InstanceKind, Stage } from '../sim/stage.ts';
import { chunkGeometry, instancedGeometry, meshGeometry, worldMaterial, type World } from './gl.ts';
import { buildBirch, buildFern, buildRock, buildSpruce, buildTuft } from './models.ts';
import { buildGateMesh, buildRoadMesh, buildTerrainMesh, type Chunk } from './stage-mesh.ts';
import { THEMES } from './theme.ts';

const DRAW_DIST = 430;      // metres; the fog has hidden everything by then
const NEAR = 150;           // ferns and grass are drawn this far, and the spruces with all their sides

interface Part { chunk: Chunk; mesh: Mesh; near: boolean; far: boolean }

export interface StageView {
  group: Group;
  /** Shows the chunks that are near enough to the eye. three.js leaves out those that are not in the picture. */
  update(eyeX: number, eyeZ: number): void;
  dispose(): void;
}

export function createStageView(st: Stage, world: World): StageView {
  const th = THEMES[st.def.surface], group = new Group(), parts: Part[] = [], owned: (BufferGeometry | Material)[] = [];
  const solid = worldMaterial(world);
  owned.push(solid);
  const keep = <T extends BufferGeometry>(g: T): T => { owned.push(g); return g; };
  const add = (g: BufferGeometry, material: Material, chunk: Chunk, near = false, far = false): void => {
    const mesh = new Mesh(g, material); mesh.matrixAutoUpdate = false;
    group.add(mesh); parts.push({ chunk, mesh, near, far });
  };

  const land = buildTerrainMesh(st), road = buildRoadMesh(st);
  const landG = keep(meshGeometry(land.mesh)), roadG = keep(meshGeometry(road.mesh));
  for (const c of land.chunks) add(keep(chunkGeometry(landG, c)), solid, c);
  for (const c of road.chunks) add(keep(chunkGeometry(roadG, c)), solid, c);
  // The gates are seen from their front faces only, like the rest. Loose Gravel draws both faces of them, and the
  // tape is two sheets in one place, one facing each way: with both faces drawn, the two fight for every pixel.
  const gates = new Mesh(keep(meshGeometry(buildGateMesh(st))), solid); gates.frustumCulled = false; gates.matrixAutoUpdate = false;
  group.add(gates);

  // scenery: each kind is one model, drawn once for every instance in a chunk of the land
  const models: Record<InstanceKind, BufferGeometry> = {
    spruce: keep(meshGeometry(buildSpruce(th, 0))), birch: keep(meshGeometry(buildBirch(th))), rock: keep(meshGeometry(buildRock(th, 3))),
    fern: keep(meshGeometry(buildFern(th))), tuft: keep(meshGeometry(buildTuft(th))),
  };
  const spruceLo = keep(meshGeometry(buildSpruce(th, 1)));
  for (const kind of Object.keys(st.inst) as InstanceKind[]) {
    const it = st.inst[kind];
    for (const c of land.chunks) {
      const r = it.ranges.get(c.key!); if (!r) continue;
      const cover = kind === 'fern' || kind === 'tuft';
      add(keep(instancedGeometry(models[kind], it.data, r[0], r[1], c)), solid, c, cover || kind === 'spruce');
      if (kind === 'spruce') add(keep(instancedGeometry(spruceLo, it.data, r[0], r[1], c)), solid, c, false, true);
    }
  }

  return {
    group,
    update(eyeX, eyeZ) {
      for (const p of parts) {
        const d = Math.hypot(p.chunk.x - eyeX, p.chunk.z - eyeZ);
        p.mesh.visible = d <= DRAW_DIST + p.chunk.r && (!p.near || d <= NEAR) && (!p.far || d > NEAR);
      }
    },
    dispose() { for (const o of owned) o.dispose(); },
  };
}
