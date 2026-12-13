import { Mesh, type Matrix, type Vector3 } from '@babylonjs/core';

/**
 * Thin-instanced prop layer split into spatial cells, so each cell can be frustum- and
 * distance-culled independently while still drawing hundreds of props per call.
 */
export class ScatterLayer {
  readonly cells: { mesh: Mesh; cx: number; cz: number; total: number }[] = [];
  density = 1;

  constructor(
    readonly name: string,
    template: Mesh,
    matrices: Matrix[],
    private cellSize: number,
    public maxDistance: number,
    readonly castShadows: boolean,
  ) {
    template.setEnabled(false);
    const buckets = new Map<string, Matrix[]>();
    for (const m of matrices) {
      const t = m.getTranslation();
      const key = `${Math.floor(t.x / cellSize)},${Math.floor(t.z / cellSize)}`;
      let arr = buckets.get(key);
      if (!arr) { arr = []; buckets.set(key, arr); }
      arr.push(m);
    }
    for (const [key, arr] of buckets) {
      // shuffle so lowering density removes a random subset
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      const [ix, iz] = key.split(',').map(Number);
      const mesh = template.clone(`${name}_${key}`) as Mesh;
      mesh.setEnabled(true);
      mesh.isPickable = false;
      const buf = new Float32Array(arr.length * 16);
      arr.forEach((m, i) => m.copyToArray(buf, i * 16));
      mesh.thinInstanceSetBuffer('matrix', buf, 16, true);
      mesh.thinInstanceRefreshBoundingInfo(false);
      mesh.receiveShadows = true;
      mesh.alwaysSelectAsActiveMesh = false;
      this.cells.push({ mesh, cx: (ix + 0.5) * cellSize, cz: (iz + 0.5) * cellSize, total: arr.length });
    }
  }

  setDensity(d: number): void {
    this.density = d;
    for (const c of this.cells) c.mesh.thinInstanceCount = Math.max(0, Math.floor(c.total * d));
  }

  update(cam: Vector3): void {
    const md = this.maxDistance + this.cellSize * 0.71;
    const md2 = md * md;
    for (const c of this.cells) {
      const dx = c.cx - cam.x, dz = c.cz - cam.z;
      const on = dx * dx + dz * dz < md2;
      if (c.mesh.isEnabled() !== on) c.mesh.setEnabled(on);
    }
  }

  get meshes(): Mesh[] { return this.cells.map((c) => c.mesh); }
}
