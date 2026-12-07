// A placeholder picture: one hairpin of road on a grid, and a camera that circles it.
// It proves the renderer, the bundling and the paths under /hairpin-theory/. It is not the game's renderer yet.
import {
  BufferAttribute, BufferGeometry, Color, DoubleSide, GridHelper, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene, WebGLRenderer,
} from 'three';

const INK = 0x0c1820, SLATE = 0x2a4152, LIME = 0xc5df51;

export interface View {
  /** Draws one frame. `seconds` is simulation time. */
  draw(seconds: number): void;
  /** Fits the picture to the size the canvas has on the page. */
  resize(): void;
}

/** A flat ribbon: a straight, a half circle and a straight back. Metres, on the ground plane. */
function hairpinRibbon(radius: number, length: number, halfWidth: number, arcSteps: number): BufferGeometry {
  const line: [x: number, z: number, tx: number, tz: number][] = [[radius, length, 0, -1]];
  for (let i = 0; i <= arcSteps; i++) {
    const a = Math.PI * i / arcSteps;
    line.push([radius * Math.cos(a), -radius * Math.sin(a), -Math.sin(a), -Math.cos(a)]);
  }
  line.push([-radius, length, 0, 1]);
  const positions = new Float32Array(line.length * 6), indices: number[] = [];
  line.forEach(([x, z, tx, tz], i) => {
    positions.set([x - tz * halfWidth, 0.02, z + tx * halfWidth, x + tz * halfWidth, 0.02, z - tx * halfWidth], i * 6);
    if (i > 0) { const b = i * 2; indices.push(b - 2, b - 1, b, b - 1, b + 1, b); }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  return geometry;
}

/** Throws when the browser has no WebGL. */
export function createView(canvas: HTMLCanvasElement): View {
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  const scene = new Scene();
  scene.background = new Color(INK);
  scene.add(new GridHelper(160, 80, SLATE, SLATE));
  scene.add(new Mesh(hairpinRibbon(9, 34, 3.1, 24), new MeshBasicMaterial({ color: LIME, side: DoubleSide })));
  const camera = new PerspectiveCamera(46, 1, 0.3, 600);
  return {
    draw(seconds) {
      const a = 0.6 + seconds * 0.12;
      camera.position.set(Math.sin(a) * 44, 15, 10 + Math.cos(a) * 44);
      camera.lookAt(0, 0, 10);
      renderer.render(scene, camera);
    },
    resize() {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },
  };
}
