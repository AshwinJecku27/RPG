/**
 * 2D obstacle registry fed by every static collider, so ground-following actors (enemies, pets, NPCs) can slide
 * around walls, columns and trunks without running a physics body each. Stored in a coarse spatial hash.
 */
interface Circle { k: 0; x: number; z: number; r: number; y0: number; y1: number }
interface Box { k: 1; x: number; z: number; hw: number; hd: number; c: number; s: number; y0: number; y1: number }
type Ob = Circle | Box;

const CELL = 16;

export class ObstacleGrid {
  private cells = new Map<number, Ob[]>();
  count = 0;

  private key(cx: number, cz: number): number { return (cx + 4096) * 8192 + (cz + 4096); }

  private insert(o: Ob, minX: number, minZ: number, maxX: number, maxZ: number): void {
    for (let cx = Math.floor(minX / CELL); cx <= Math.floor(maxX / CELL); cx++) {
      for (let cz = Math.floor(minZ / CELL); cz <= Math.floor(maxZ / CELL); cz++) {
        const k = this.key(cx, cz);
        let l = this.cells.get(k);
        if (!l) { l = []; this.cells.set(k, l); }
        l.push(o);
      }
    }
    this.count++;
  }

  circle(x: number, z: number, r: number, y0: number, y1: number): void {
    this.insert({ k: 0, x, z, r, y0, y1 }, x - r, z - r, x + r, z + r);
  }

  box(x: number, z: number, w: number, d: number, yaw: number, y0: number, y1: number): void {
    const hw = w / 2, hd = d / 2;
    const ext = Math.hypot(hw, hd);
    this.insert({ k: 1, x, z, hw, hd, c: Math.cos(yaw), s: Math.sin(yaw), y0, y1 }, x - ext, z - ext, x + ext, z + ext);
  }

  /** Push a circle of radius r at (x, z) out of any obstacle overlapping height y..y+h. Mutates and returns p. */
  resolve(p: { x: number; z: number }, r: number, y: number, h = 1.6): { x: number; z: number } {
    const l = this.cells.get(this.key(Math.floor(p.x / CELL), Math.floor(p.z / CELL)));
    if (!l) return p;
    for (const o of l) {
      if (y + h < o.y0 || y > o.y1 - 0.4) continue;
      if (o.k === 0) {
        const dx = p.x - o.x, dz = p.z - o.z;
        const d = Math.hypot(dx, dz);
        const min = o.r + r;
        if (d < min && d > 1e-4) { p.x = o.x + (dx / d) * min; p.z = o.z + (dz / d) * min; }
      } else {
        // into box space (yaw rotates +z toward +x)
        const dx = p.x - o.x, dz = p.z - o.z;
        const lx = dx * o.c - dz * o.s;
        const lz = dx * o.s + dz * o.c;
        const ex = o.hw + r, ez = o.hd + r;
        if (Math.abs(lx) < ex && Math.abs(lz) < ez) {
          let nx = lx, nz = lz;
          if (ex - Math.abs(lx) < ez - Math.abs(lz)) nx = Math.sign(lx || 1) * ex; else nz = Math.sign(lz || 1) * ez;
          p.x = o.x + nx * o.c + nz * o.s;
          p.z = o.z - nx * o.s + nz * o.c;
        }
      }
    }
    return p;
  }

  /** True if the straight segment a→b crosses an obstacle (coarse: samples every metre). */
  blocked(ax: number, az: number, bx: number, bz: number, y: number): boolean {
    const d = Math.hypot(bx - ax, bz - az);
    const n = Math.ceil(d);
    const p = { x: 0, z: 0 };
    for (let i = 1; i < n; i++) {
      p.x = ax + ((bx - ax) * i) / n; p.z = az + ((bz - az) * i) / n;
      const ox = p.x, oz = p.z;
      this.resolve(p, 0.2, y);
      if (Math.abs(p.x - ox) + Math.abs(p.z - oz) > 0.01) return true;
    }
    return false;
  }
}

export const OBSTACLES = new ObstacleGrid();
