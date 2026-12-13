import type { Heightmap } from '../world/Heightmap';
import type { RGB } from '../data/zones';

/** Paints a hill-shaded top-down map of the island (used by the minimap and, later, the world map). */
export function paintIslandMap(hm: Heightmap, size = 512): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const col: RGB = [0, 0, 0];
  const wbuf: number[] = [];
  const light = [-0.6, 0.65, 0.45];
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const x = -hm.half + ((i + 0.5) / size) * hm.size;
      const z = hm.half - ((j + 0.5) / size) * hm.size; // north up
      const h = hm.getHeight(x, z);
      let r: number, g: number, b: number;
      if (h < 0) {
        const d = Math.min(1, -h / 20);
        r = 0.32 - 0.22 * d; g = 0.72 - 0.4 * d; b = 0.78 - 0.3 * d;
        if (h > -0.8) { r = 0.85; g = 0.92; b = 0.9; }
      } else {
        const e = hm.step;
        const dx = hm.getHeight(x + e, z) - hm.getHeight(x - e, z);
        const dz = hm.getHeight(x, z + e) - hm.getHeight(x, z - e);
        const nx = -dx, ny = 2 * e, nz = -dz;
        const nl = Math.hypot(nx, ny, nz);
        const shade = Math.max(0.35, (nx * light[0] + ny * light[1] + nz * light[2]) / nl);
        const slope = 1 - ny / nl;
        hm.colorAt(x, z, h, slope, hm.getRoad(x, z), col, wbuf);
        const s = 0.55 + shade * 0.65;
        r = col[0] * s; g = col[1] * s; b = col[2] * s;
      }
      const k = (j * size + i) * 4;
      img.data[k] = Math.min(255, r * 255);
      img.data[k + 1] = Math.min(255, g * 255);
      img.data[k + 2] = Math.min(255, b * 255);
      img.data[k + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  // Agora plaza
  const px = (0 + hm.half) / hm.size * size, pz = (hm.half - 0) / hm.size * size;
  ctx.fillStyle = 'rgba(244,238,227,0.95)';
  ctx.beginPath(); ctx.arc(px, pz, (62 / hm.size) * size, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(160,140,110,0.9)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(px, pz, (150 / hm.size) * size, 0, Math.PI * 2); ctx.stroke();
  return c;
}
