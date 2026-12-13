import type { Matrix, Scene, StandardMaterial } from '@babylonjs/core';
import type { Heightmap } from './Heightmap';
import { SURFACE_ZONES } from '../data/zones';
import { WORLD, SHRINE_OF_FIVE_FLAMES } from '../data/world';
import { ScatterLayer } from './Scatter';
import { mulberry32 } from './noise';
import { trs } from './meshKit';
import * as N from './props/nature';
import type { Mesh } from '@babylonjs/core';

/**
 * Scatter rules: how dense each layer is per zone. Data-driven so zones can be retuned freely.
 */
interface LayerRule {
  id: string;
  attempts: number;
  zoneDensity: Record<string, number>;
  minH: number;
  maxH: number;
  maxSlope: number;
  scale: [number, number];
  cell: number;
  distance: number;
  shadows: boolean;
  roadClearance: number;
  sink?: number;
  tilt?: number;
  build: (scene: Scene, mat: StandardMaterial) => Mesh;
}

const RULES: LayerRule[] = [
  { id: 'olive', attempts: 22000, zoneDensity: { olive_groves: 0.75, agora: 0.06, labyrinth: 0.05, shipwreck_shore: 0.03, sunken_temple: 0.02 }, minH: 3, maxH: 90, maxSlope: 0.28, scale: [0.9, 1.4], cell: 140, distance: 1700, shadows: true, roadClearance: 7, build: N.oliveTree },
  { id: 'cypress', attempts: 18000, zoneDensity: { necropolis: 0.45, agora: 0.08, olive_groves: 0.04, sunken_temple: 0.08, stormspire: 0.08, labyrinth: 0.06 }, minH: 3, maxH: 150, maxSlope: 0.32, scale: [0.85, 1.35], cell: 140, distance: 1700, shadows: true, roadClearance: 6, build: N.cypress },
  { id: 'pine', attempts: 14000, zoneDensity: { shipwreck_shore: 0.2, stormspire: 0.22, olive_groves: 0.04, agora: 0.05, sunken_temple: 0.1, labyrinth: 0.04 }, minH: 4, maxH: 165, maxSlope: 0.34, scale: [0.85, 1.3], cell: 140, distance: 1700, shadows: true, roadClearance: 7, build: N.stonePine },
  { id: 'dead', attempts: 4000, zoneDensity: { ember_caldera: 0.18, necropolis: 0.1 }, minH: 3, maxH: 140, maxSlope: 0.4, scale: [0.8, 1.3], cell: 140, distance: 900, shadows: true, roadClearance: 5, build: N.deadTree },
  { id: 'rock', attempts: 12000, zoneDensity: { ember_caldera: 0.5, stormspire: 0.45, shipwreck_shore: 0.3, labyrinth: 0.25, necropolis: 0.2, olive_groves: 0.12, sunken_temple: 0.25, agora: 0.06 }, minH: -1, maxH: 400, maxSlope: 0.9, scale: [0.5, 2.6], cell: 140, distance: 900, shadows: true, roadClearance: 5, sink: 0.35, tilt: 0.3, build: (s, m) => N.rock(s, m) },
  { id: 'bush', attempts: 20000, zoneDensity: { olive_groves: 0.35, agora: 0.25, shipwreck_shore: 0.25, necropolis: 0.2, sunken_temple: 0.35, labyrinth: 0.2, stormspire: 0.15, ember_caldera: 0.03 }, minH: 2.2, maxH: 160, maxSlope: 0.35, scale: [0.6, 1.4], cell: 160, distance: 500, shadows: true, roadClearance: 4, build: N.bush },
  { id: 'flowers', attempts: 10000, zoneDensity: { olive_groves: 0.4, agora: 0.4, shipwreck_shore: 0.15, labyrinth: 0.15, sunken_temple: 0.2 }, minH: 3, maxH: 120, maxSlope: 0.25, scale: [0.8, 1.3], cell: 80, distance: 140, shadows: false, roadClearance: 3, build: N.flowers },
  { id: 'grass', attempts: 90000, zoneDensity: { olive_groves: 0.9, agora: 0.8, shipwreck_shore: 0.6, necropolis: 0.5, sunken_temple: 0.8, labyrinth: 0.55, stormspire: 0.45, ember_caldera: 0.05 }, minH: 2.6, maxH: 170, maxSlope: 0.3, scale: [0.8, 1.6], cell: 64, distance: 110, shadows: false, roadClearance: 2.5, build: N.grassTuft },
  { id: 'driftwood', attempts: 5000, zoneDensity: { shipwreck_shore: 0.6, sunken_temple: 0.2, olive_groves: 0.08, agora: 0.04, labyrinth: 0.05 }, minH: 0.35, maxH: 2.4, maxSlope: 0.25, scale: [0.7, 1.3], cell: 200, distance: 500, shadows: true, roadClearance: 2, build: N.driftwood },
];

/** Areas kept clear for handcrafted sets (Agora, shrine, wreck). */
export function isReserved(x: number, z: number, pad = 0): boolean {
  if (Math.hypot(x, z) < WORLD.agora.flatRadius + 8 + pad) return true;
  if (Math.hypot(x - SHRINE_OF_FIVE_FLAMES.x, z - SHRINE_OF_FIVE_FLAMES.z) < 26 + pad) return true;
  if (Math.hypot(x - WORLD.cove.center[0] + 20, z - WORLD.cove.center[1] + 40) < 28 + pad) return true; // shipwreck
  const v = WORLD.volcano;
  if (Math.hypot(x - v.center[0], z - v.center[1]) < v.craterRadius + 20) return true;
  return false;
}

export class Vegetation {
  readonly layers: ScatterLayer[] = [];

  constructor(scene: Scene, hm: Heightmap, mat: StandardMaterial) {
    const rnd = mulberry32(WORLD.seed + 99);
    const wbuf: number[] = [];
    const R = WORLD.islandRadius * 1.15;
    for (const rule of RULES) {
      const mats: Matrix[] = [];
      // the attempt counts were tuned for a 1120 m island; on the compact island they give a lush, dense look
      const tries = rule.attempts;
      for (let a = 0; a < tries; a++) {
        const x = (rnd() * 2 - 1) * R;
        const z = (rnd() * 2 - 1) * R;
        const h = hm.getHeight(x, z);
        if (h < rule.minH || h > rule.maxH) continue;
        if (isReserved(x, z)) continue;
        const slope = hm.getSlope(x, z);
        if (slope > rule.maxSlope) continue;
        const road = hm.roadInfluence(x, z);
        if (road.dist < rule.roadClearance) continue;
        hm.zoneWeights(x, z, wbuf);
        let p = 0;
        for (let i = 0; i < SURFACE_ZONES.length; i++) p += wbuf[i] * (rule.zoneDensity[SURFACE_ZONES[i].id] ?? 0);
        // clumping: noise-modulated density gives groves and clearings
        p *= 0.35 + 1.3 * Math.max(0, hm.noise.noise(x / 70 + rule.attempts, z / 70));
        if (rnd() > p) continue;
        const s = rule.scale[0] + rnd() * (rule.scale[1] - rule.scale[0]);
        const sink = (rule.sink ?? 0.05) * s;
        const tilt = (rule.tilt ?? 0.05) * (rnd() - 0.5);
        mats.push(trs(x, h - sink, z, rnd() * Math.PI * 2, s, s * (0.9 + rnd() * 0.2), tilt));
      }
      const template = rule.build(scene, mat);
      const layer = new ScatterLayer(rule.id, template, mats, rule.cell, rule.distance, rule.shadows);
      this.layers.push(layer);
    }
  }

  setQuality(density: number, grassDistance: number): void {
    for (const l of this.layers) {
      l.setDensity(l.name === 'grass' || l.name === 'flowers' ? Math.min(1, density + 0.15) : density);
      if (l.name === 'grass') l.maxDistance = grassDistance;
      if (l.name === 'flowers') l.maxDistance = grassDistance * 1.2;
    }
  }

  get shadowCasters(): Mesh[] {
    return this.layers.filter((l) => l.castShadows).flatMap((l) => l.meshes);
  }

  update(cam: import('@babylonjs/core').Vector3): void {
    for (const l of this.layers) l.update(cam);
  }
}
