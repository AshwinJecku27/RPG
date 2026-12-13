import { WORLD } from '../data/world';
import { SURFACE_ZONES, type ZoneDef, type RGB } from '../data/zones';
import { Noise2D, clamp, lerp, smoothstep } from './noise';

/**
 * Generates and stores the island heightfield. The grid is the single source of truth for
 * ground height: the terrain mesh, physics collider, prop placement and minimap all read it.
 */
interface RoadSample { x: number; z: number; h: number }
interface Segment { a: RoadSample; b: RoadSample }

export class Heightmap {
  readonly size = WORLD.terrainSize;
  readonly res = WORLD.terrainRes;
  readonly half = WORLD.terrainSize / 2;
  readonly step = WORLD.terrainSize / WORLD.terrainRes;
  readonly heights: Float32Array;
  /** 0..1 road mask per vertex */
  readonly roadMask: Float32Array;
  readonly noise = new Noise2D(WORLD.seed);
  private readonly noise2 = new Noise2D(WORLD.seed + 17);
  private segments: Segment[] = [];
  private segGrid = new Map<number, Segment[]>();
  private readonly segCell = 120;

  constructor() {
    const n = (this.res + 1) * (this.res + 1);
    this.heights = new Float32Array(n);
    this.roadMask = new Float32Array(n);
    this.buildRoads();
    for (let iz = 0; iz <= this.res; iz++) {
      for (let ix = 0; ix <= this.res; ix++) {
        const x = -this.half + ix * this.step;
        const z = -this.half + iz * this.step;
        const i = iz * (this.res + 1) + ix;
        const base = this.baseHeight(x, z);
        const road = this.roadInfluence(x, z);
        let h = base;
        if (road.w > 0 && base > -1) {
          h = lerp(base, road.h, road.w);
        }
        this.heights[i] = h;
        this.roadMask[i] = road.paint;
      }
    }
  }

  /** Coastline radius as a function of angle (periodic noise). */
  coastRadius(x: number, z: number): number {
    const a = Math.atan2(z, x);
    const c = Math.cos(a), s = Math.sin(a);
    return WORLD.islandRadius * (1 + 0.12 * this.noise2.fbm(c * 1.4 + 3, s * 1.4 + 7, 3) + 0.05 * this.noise2.noise(c * 4, s * 4));
  }

  /** Terrain height before roads are carved. */
  baseHeight(x: number, z: number): number {
    const dist = Math.hypot(x, z);
    const R = this.coastRadius(x, z);
    const d = dist / R;
    const N = this.noise;
    // noise is sampled in "design space" so hills keep their shape when the island is resized
    const F = WORLD.featureScale;
    const nu = x / F, nv = z / F;

    // land vs. sea floor
    const land = smoothstep(1.02, 0.8, d);
    const seabed = -3 - 26 * smoothstep(0.98, 1.4, d) + 2 * N.noise(nu / 80, nv / 80);
    const rolling = 0.5 + 0.5 * N.fbm(nu / 520, nv / 520, 4);
    let hills = 4 + 22 * rolling + 4 * N.fbm(nu / 110 + 9, nv / 110, 3);
    // coastal shelf: gentle beaches near the shore
    const shelf = smoothstep(0.98, 0.84, d);
    hills = lerp(1.2 + 2 * N.noise(nu / 60, nv / 60), hills, shelf);
    let h = lerp(seabed, hills, land);

    // --- Stormspire Peak: jagged mountain to the north ---
    {
      const s = WORLD.stormspire;
      const dd = Math.hypot(x - s.center[0], z - s.center[1]);
      const m = Math.exp(-Math.pow(dd / s.radius, 2) * 2.2);
      const ridge = N.ridged(nu / 160, nv / 160, 4);
      h += m * (s.height * 0.75 + s.height * 0.45 * ridge);
    }
    // --- Ember Caldera volcano with crater ---
    {
      const v = WORLD.volcano;
      const dd = Math.hypot(x - v.center[0], z - v.center[1]);
      const cone = Math.pow(clamp(1 - dd / v.radius, 0, 1), 1.7);
      const rimH = h + v.height * Math.pow(1 - (v.craterRadius + 6) / v.radius, 1.7);
      h += cone * v.height * (1 + 0.08 * N.noise(nu / 40, nv / 40));
      // raised rim, then a flat-bottomed crater
      h += 6 * smoothstep(v.craterRadius + 24, v.craterRadius + 6, dd) * smoothstep(v.craterRadius - 3, v.craterRadius + 6, dd);
      h = lerp(h, rimH - v.craterDepth + 1.5 * N.noise(nu / 12, nv / 12), smoothstep(v.craterRadius + 5, v.craterRadius - 8, dd));
    }
    // --- Labyrinth plateau ---
    {
      const l = WORLD.labyrinth;
      const dd = Math.hypot(x - l.center[0], z - l.center[1]);
      h = lerp(h, l.height + 1.0 * N.noise(nu / 50, nv / 50), smoothstep(l.radius + 40, l.radius, dd));
    }
    // --- Sunken Temple: drowned lowland lagoon ---
    {
      const s = WORLD.sunken;
      const dd = Math.hypot(x - s.center[0], z - s.center[1]);
      h = lerp(h, -2.5 + 3 * N.noise(nu / 45, nv / 45), smoothstep(s.radius, s.radius * 0.45, dd));
    }
    // --- Shipwreck cove: sandy bowl ringed by cliffs ---
    {
      const c = WORLD.cove;
      const dd = Math.hypot(x - c.center[0], z - c.center[1]);
      const inward = clamp((z - (c.center[1] - 40)) / (c.radius + 40), 0, 1);
      const beach = 0.6 + inward * 4.5 + 0.8 * N.noise(nu / 30, nv / 30);
      const mask = smoothstep(c.radius + c.blend, c.radius, dd);
      const target = Math.min(h, beach);
      h = lerp(h, target, mask);
      // raise the rim into proper cliffs
      const rim = smoothstep(c.radius - 5, c.radius + 15, dd) * smoothstep(c.radius + 80, c.radius + 20, dd);
      if (h > 4) h += rim * 8 * (0.6 + 0.4 * N.noise(nu / 25, nv / 25));
    }
    // --- Agora plateau (flat, central, slightly raised) ---
    {
      const a = WORLD.agora;
      const dd = Math.hypot(x - a.center[0], z - a.center[1]);
      h = lerp(h, a.height, smoothstep(a.blendRadius, a.flatRadius, dd));
    }
    return h;
  }

  private buildRoads(): void {
    const gate = (wp: [number, number][]): [number, number][] => [[0, 0], ...wp];
    for (const zone of SURFACE_ZONES) {
      if (!zone.road) continue;
      const pts = gate(zone.road);
      // resample every ~15 m
      const samples: RoadSample[] = [];
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, az] = pts[i];
        const [bx, bz] = pts[i + 1];
        const len = Math.hypot(bx - ax, bz - az);
        const steps = Math.max(1, Math.ceil(len / 10));
        for (let s = 0; s < steps; s++) {
          const t = s / steps;
          // gentle curvature via noise offset perpendicular to the segment
          const px = lerp(ax, bx, t), pz = lerp(az, bz, t);
          const wob = this.noise2.noise(px / 70, pz / 70) * 9 * Math.sin(Math.PI * t);
          const nx = -(bz - az) / len, nz = (bx - ax) / len;
          samples.push({ x: px + nx * wob, z: pz + nz * wob, h: 0 });
        }
      }
      const last = pts[pts.length - 1];
      samples.push({ x: last[0], z: last[1], h: 0 });
      for (const s of samples) s.h = this.baseHeight(s.x, s.z);
      // smooth heights along the road so it ramps up cliffs instead of following them
      for (let pass = 0; pass < 6; pass++) {
        const copy = samples.map((s) => s.h);
        for (let i = 1; i < samples.length - 1; i++) {
          let sum = 0, c = 0;
          for (let k = -3; k <= 3; k++) {
            const j = clamp(i + k, 0, samples.length - 1);
            sum += copy[j]; c++;
          }
          samples[i].h = sum / c;
        }
      }
      for (const s of samples) s.h = Math.max(s.h, WORLD.seaLevel + 1.0);
      for (let i = 0; i < samples.length - 1; i++) {
        const seg = { a: samples[i], b: samples[i + 1] };
        this.segments.push(seg);
        const minx = Math.min(seg.a.x, seg.b.x) - 40, maxx = Math.max(seg.a.x, seg.b.x) + 40;
        const minz = Math.min(seg.a.z, seg.b.z) - 40, maxz = Math.max(seg.a.z, seg.b.z) + 40;
        for (let cx = Math.floor(minx / this.segCell); cx <= Math.floor(maxx / this.segCell); cx++) {
          for (let cz = Math.floor(minz / this.segCell); cz <= Math.floor(maxz / this.segCell); cz++) {
            const key = cx * 10007 + cz;
            let arr = this.segGrid.get(key);
            if (!arr) { arr = []; this.segGrid.set(key, arr); }
            arr.push(seg);
          }
        }
      }
    }
  }

  /** Distance to nearest road and that road's height. w = flatten weight, paint = dirt colour weight. */
  roadInfluence(x: number, z: number): { w: number; h: number; paint: number; dist: number } {
    const key = Math.floor(x / this.segCell) * 10007 + Math.floor(z / this.segCell);
    const segs = this.segGrid.get(key);
    if (!segs) return { w: 0, h: 0, paint: 0, dist: Infinity };
    let best = Infinity, bestH = 0;
    for (const s of segs) {
      const dx = s.b.x - s.a.x, dz = s.b.z - s.a.z;
      const l2 = dx * dx + dz * dz;
      let t = l2 > 0 ? ((x - s.a.x) * dx + (z - s.a.z) * dz) / l2 : 0;
      t = clamp(t, 0, 1);
      const px = s.a.x + dx * t, pz = s.a.z + dz * t;
      const d = Math.hypot(x - px, z - pz);
      if (d < best) { best = d; bestH = lerp(s.a.h, s.b.h, t); }
    }
    const W = WORLD.roadWidth;
    const w = smoothstep(W * 5, W * 1.2, best);
    const paint = smoothstep(W * 1.15, W * 0.55, best + this.noise.noise(x / 6, z / 6) * 1.2);
    return { w, h: bestH, paint, dist: best };
  }

  /** Bilinear height lookup in world space. */
  getHeight(x: number, z: number): number {
    const fx = clamp((x + this.half) / this.step, 0, this.res - 0.0001);
    const fz = clamp((z + this.half) / this.step, 0, this.res - 0.0001);
    const ix = Math.floor(fx), iz = Math.floor(fz);
    const tx = fx - ix, tz = fz - iz;
    const r = this.res + 1;
    const h00 = this.heights[iz * r + ix], h10 = this.heights[iz * r + ix + 1];
    const h01 = this.heights[(iz + 1) * r + ix], h11 = this.heights[(iz + 1) * r + ix + 1];
    // match the triangle split used by the mesh (diagonal from 00 to 11)
    if (tx > tz) return h00 + (h10 - h00) * tx + (h11 - h10) * tz;
    return h00 + (h11 - h01) * tx + (h01 - h00) * tz;
  }

  getRoad(x: number, z: number): number {
    const fx = clamp(Math.round((x + this.half) / this.step), 0, this.res);
    const fz = clamp(Math.round((z + this.half) / this.step), 0, this.res);
    return this.roadMask[fz * (this.res + 1) + fx];
  }

  /** Approximate slope (0 flat .. 1 vertical) */
  getSlope(x: number, z: number): number {
    const e = this.step;
    const dx = this.getHeight(x + e, z) - this.getHeight(x - e, z);
    const dz = this.getHeight(x, z + e) - this.getHeight(x, z - e);
    const ny = (2 * e) / Math.hypot(dx, 2 * e, dz);
    return 1 - ny;
  }

  /** Smooth zone weights for blending palettes. */
  zoneWeights(x: number, z: number, out: number[]): number[] {
    let sum = 0;
    for (let i = 0; i < SURFACE_ZONES.length; i++) {
      const zn = SURFACE_ZONES[i];
      const d = Math.hypot(x - zn.center[0], z - zn.center[1]) / zn.radius;
      const w = Math.exp(-d * d * 2.2) + 1e-6;
      out[i] = w; sum += w;
    }
    for (let i = 0; i < SURFACE_ZONES.length; i++) out[i] /= sum;
    return out;
  }

  /** The zone a point belongs to (weighted Voronoi). */
  zoneAt(x: number, z: number): ZoneDef {
    let best = SURFACE_ZONES[0], bestScore = Infinity;
    for (const zn of SURFACE_ZONES) {
      const s = Math.hypot(x - zn.center[0], z - zn.center[1]) / zn.radius;
      if (s < bestScore) { bestScore = s; best = zn; }
    }
    return best;
  }

  /** Terrain colour at a vertex — used by the mesh and minimap. */
  colorAt(x: number, z: number, h: number, slope: number, road: number, out: RGB, wbuf: number[]): RGB {
    this.zoneWeights(x, z, wbuf);
    let gr = 0, gg = 0, gb = 0, dr = 0, dg = 0, db = 0, rr = 0, rg = 0, rb = 0, sr = 0, sg = 0, sb = 0;
    for (let i = 0; i < SURFACE_ZONES.length; i++) {
      const w = wbuf[i], t = SURFACE_ZONES[i].terrain;
      gr += t.grass[0] * w; gg += t.grass[1] * w; gb += t.grass[2] * w;
      dr += t.grassDry[0] * w; dg += t.grassDry[1] * w; db += t.grassDry[2] * w;
      rr += t.rock[0] * w; rg += t.rock[1] * w; rb += t.rock[2] * w;
      sr += t.sand[0] * w; sg += t.sand[1] * w; sb += t.sand[2] * w;
    }
    const N = this.noise;
    const dry = clamp(0.32 + 0.6 * N.fbm(x / 140, z / 140, 3), 0, 1);
    let r = lerp(gr, dr, dry), g = lerp(gg, dg, dry), b = lerp(gb, db, dry);
    // sand near sea level
    const sandW = smoothstep(3.2, 1.6, h);
    r = lerp(r, sr, sandW); g = lerp(g, sg, sandW); b = lerp(b, sb, sandW);
    // wet sand / sea floor
    const wet = smoothstep(0.6, -0.6, h);
    r = lerp(r, sr * 0.72, wet); g = lerp(g, sg * 0.7, wet); b = lerp(b, sb * 0.66, wet);
    const deep = smoothstep(-3, -18, h);
    r = lerp(r, 0.36, deep); g = lerp(g, 0.44, deep); b = lerp(b, 0.42, deep);
    // rock on steep slopes
    const rockW = smoothstep(0.24, 0.42, slope + 0.05 * N.noise(x / 20, z / 20));
    r = lerp(r, rr, rockW); g = lerp(g, rg, rockW); b = lerp(b, rb, rockW);
    // snow on the high peak
    const snow = smoothstep(108, 128, h + 8 * N.noise(x / 30, z / 30)) * (1 - rockW * 0.5);
    r = lerp(r, 0.94, snow); g = lerp(g, 0.95, snow); b = lerp(b, 0.98, snow);
    // dirt roads
    const dirt = road * (1 - wet);
    r = lerp(r, 0.7, dirt); g = lerp(g, 0.56, dirt); b = lerp(b, 0.4, dirt);
    // cartoon palette: broad, clean patches (quantized noise) and punchy saturation
    const patch = Math.round((N.noise(x / 38 + 50, z / 38) * 0.5 + 0.5) * 3) / 3;
    const v = 0.95 + 0.1 * patch + 0.02 * N.noise(x / 9, z / 9);
    const lum = 0.3 * r + 0.59 * g + 0.11 * b;
    const sat = 1.12;
    r = lum + (r - lum) * sat; g = lum + (g - lum) * sat; b = lum + (b - lum) * sat;
    out[0] = clamp(r * v * 0.96, 0, 1); out[1] = clamp(g * v * 0.93, 0, 1); out[2] = clamp(b * v * 0.96, 0, 1);
    return out;
  }
}
