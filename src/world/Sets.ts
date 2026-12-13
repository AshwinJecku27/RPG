import {
  Color3, MeshBuilder, StandardMaterial, Vector3, type Mesh, type ParticleSystem, type Scene,
} from '@babylonjs/core';
import { PropBuilder } from './meshKit';
import type { Heightmap } from './Heightmap';
import { Colliders } from './Colliders';
import { createFlame, createSmoke } from './fx';
import { column, type BuiltSet } from './Agora';
import { oliveTree } from './props/nature';
import { WORLD, SHRINE_OF_FIVE_FLAMES } from '../data/world';
import { PENTARCHY, type GodDef } from '../data/appearances';
import { zoneById, type RGB } from '../data/zones';
import { DriftwoodHusk, type Targetable } from '../entities/Targets';
import { mulberry32 } from './noise';

const MARBLE: RGB = [0.93, 0.9, 0.84];
const MARBLE_D: RGB = [0.8, 0.77, 0.7];
const WOOD: RGB = [0.45, 0.31, 0.2];
const WOOD_D: RGB = [0.32, 0.22, 0.15];
const TERRACOTTA: RGB = [0.72, 0.36, 0.22];

function emissiveMat(scene: Scene, name: string, c: RGB, strength = 1): StandardMaterial {
  const m = new StandardMaterial(name, scene);
  m.emissiveColor = new Color3(c[0] * strength, c[1] * strength, c[2] * strength);
  m.diffuseColor = Color3.Black();
  m.specularColor = Color3.Black();
  m.disableLighting = true;
  return m;
}

/** Walk from `from` toward `dir` until the ground drops below `level`. */
function findShore(hm: Heightmap, fromX: number, fromZ: number, dx: number, dz: number, level: number): [number, number] {
  let x = fromX, z = fromZ;
  for (let i = 0; i < 400; i++) {
    if (hm.getHeight(x, z) < level) return [x, z];
    x += dx * 2; z += dz * 2;
  }
  return [x, z];
}

// ===================================================================== Shipwreck Shore
export interface ShoreSet extends BuiltSet { spawn: Vector3; spawnYaw: number }

export function buildShore(scene: Scene, hm: Heightmap, mat: StandardMaterial): ShoreSet {
  const col = new Colliders(scene, 'shoreColliders');
  const meshes: Mesh[] = [];
  const flames: ParticleSystem[] = [];
  const rnd = mulberry32(21);
  const [wx, wz] = findShore(hm, WORLD.cove.center[0] - 15, WORLD.cove.center[1] + 30, 0, -1, 0.4);
  const wreckX = wx - 6, wreckZ = wz + 6;
  const wy = hm.getHeight(wreckX, wreckZ);

  // --- the wreck: plank hull lying on its side, half buried in sand ---
  const w = new PropBuilder(scene);
  const L = 24, R = 3.6;
  for (let k = -5; k <= 5; k++) {
    if (k >= 2 && k <= 3) continue; // a torn hole in the hull
    const a = (k / 5) * 1.35;
    const taper = 1 - 0.28 * Math.abs(Math.sin(a));
    w.box(k % 2 ? WOOD : WOOD_D, 0.22, 0.78, L * taper, { pos: [Math.sin(a) * R, R - Math.cos(a) * R * 0.85, 0], rot: [0, 0, a], colorVar: 0.12 });
  }
  for (let i = 0; i < 7; i++) {
    const z = -L / 2 + 2.5 + i * ((L - 5) / 6);
    w.torus(WOOD_D, R * 2, 0.22, 18, { pos: [0, R, z], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 0.85] });
  }
  // prow and keel
  w.box(WOOD_D, 0.4, 0.5, L + 3, { pos: [0, 0.3, 0] });
  w.box(WOOD, 0.4, 4.5, 0.6, { pos: [0, 2.4, L / 2 + 1.2], rot: [0.35, 0, 0] });
  w.sphere([0.18, 0.36, 0.55], 0.8, 8, { pos: [0, 4.6, L / 2 + 2.0] }); // painted eye ornament
  const hull = w.build('wreckHull', mat);
  hull.rotation.set(-0.06, 0.5, 1.0);
  hull.position.set(wreckX, wy - 1.0, wreckZ);
  hull.bakeCurrentTransformIntoVertices();
  meshes.push(hull);
  col.box(wreckX, wy + 1.5, wreckZ, 6.5, 4, 22, 0.5);

  const debris = new PropBuilder(scene);
  // fallen mast with torn sail
  const mx = wreckX + 9, mz = wreckZ + 8;
  const my = hm.getHeight(mx, mz);
  debris.cyl(WOOD, 15, 0.38, 0.5, 8, { pos: [mx, my + 0.35, mz], rot: [Math.PI / 2, 0.9, 0], colorVar: 0.1 });
  debris.box([0.88, 0.84, 0.74], 6, 0.06, 5, { pos: [mx + 2.5, my + 0.2, mz - 2], rot: [0.05, 0.9, 0.04], jitter: 0.35, colorVar: 0.06 });
  debris.box([0.7, 0.24, 0.18], 6.05, 0.07, 0.9, { pos: [mx + 2.5, my + 0.24, mz - 2], rot: [0.05, 0.9, 0.04], jitter: 0.2 });
  col.cylinder(mx, my, mz, 0.9, 0.5);
  // crates, barrels, amphorae, rope
  for (let i = 0; i < 16; i++) {
    const a = rnd() * Math.PI * 2, r = 6 + rnd() * 22;
    const x = wreckX + Math.cos(a) * r, z = wreckZ + Math.abs(Math.sin(a)) * r * 0.9;
    const y = hm.getHeight(x, z);
    if (y < 0.1) continue;
    const kind = i % 4;
    if (kind === 0) { debris.box(WOOD, 1.1, 1.1, 1.1, { pos: [x, y + 0.45, z], rot: [rnd() * 0.3, rnd() * 3, rnd() * 0.3], colorVar: 0.15 }); col.box(x, y + 0.5, z, 1.1, 1.1, 1.1); }
    else if (kind === 1) debris.cyl([0.5, 0.34, 0.2], 1.1, 0.75, 0.75, 10, { pos: [x, y + 0.3, z], rot: [Math.PI / 2, rnd() * 3, 0] });
    else if (kind === 2) debris.lathe(TERRACOTTA, [[0, 0], [0.18, 0.05], [0.28, 0.35], [0.12, 0.75], [0.08, 0.9], [0, 0.92]], 10, { pos: [x, y + 0.25, z], rot: [1.4, rnd() * 3, 0] });
    else debris.torus([0.7, 0.6, 0.42], 0.9, 0.12, 14, { pos: [x, y + 0.06, z] });
  }
  meshes.push(debris.build('wreckDebris', mat));

  // husks lurking on the sand
  const targets: Targetable[] = [];
  for (const [ox, oz] of [[16, 22], [-14, 30], [24, 40], [-4, 48]]) {
    const x = wreckX + ox, z = wreckZ + oz;
    const y = hm.getHeight(x, z);
    const h = new DriftwoodHusk(scene, new Vector3(x, y, z), rnd() * Math.PI * 2, col);
    meshes.push(...h.model.meshes);
    targets.push(h);
  }

  // spawn on dry sand just inland of the wreck, facing the cliffs
  const sx = wreckX + 6, sz = wreckZ + 16;
  const spawn = new Vector3(sx, hm.getHeight(sx, sz) + 0.1, sz);

  // a bonfire left by previous castaways
  const fx = sx + 5, fz = sz + 4, fy = hm.getHeight(fx, fz);
  const fire = new PropBuilder(scene);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    fire.ico([0.5, 0.48, 0.45], 0.25, 0, { pos: [fx + Math.cos(a) * 0.8, fy + 0.1, fz + Math.sin(a) * 0.8], jitter: 0.08 });
  }
  fire.cyl(WOOD_D, 1.2, 0.12, 0.14, 5, { pos: [fx, fy + 0.25, fz], rot: [0.9, 0, 0.3] });
  fire.cyl(WOOD_D, 1.2, 0.12, 0.14, 5, { pos: [fx, fy + 0.25, fz], rot: [-0.9, 0.6, 0.3] });
  meshes.push(fire.build('bonfire', mat));
  flames.push(createFlame(scene, new Vector3(fx, fy + 0.3, fz), [1.0, 0.55, 0.2], 1.1, 60));

  col.finish();
  return {
    meshes, flames, targets, statues: [], spawn, spawnYaw: 0,
    update: (dt) => targets.forEach((t) => t.update(dt)),
  };
}

// ===================================================================== Shrine of Five Flames
export function buildShrine(scene: Scene, hm: Heightmap, mat: StandardMaterial): BuiltSet {
  const col = new Colliders(scene, 'shrineColliders');
  const { x: cx, z: cz } = SHRINE_OF_FIVE_FLAMES;
  let top = -Infinity;
  for (let a = 0; a < 16; a++) {
    for (const r of [0, 6, 12]) top = Math.max(top, hm.getHeight(cx + Math.cos(a) * r, cz + Math.sin(a) * r));
  }
  top += 0.6;
  const b = new PropBuilder(scene);
  b.cyl(MARBLE_D, 10, 26, 27, 40, { pos: [cx, top - 5, cz] });
  b.cyl(MARBLE, 0.4, 24, 24, 40, { pos: [cx, top + 0.2, cz] });
  b.torus([0.75, 0.55, 0.28], 18, 0.25, 40, { pos: [cx, top + 0.42, cz] });
  col.cylinder(cx, top - 10, cz, 10.4, 12.5);
  // stairs down toward the road (west), each tread reaching the ground
  for (let i = 0; i < 14; i++) {
    const stepTop = top + 0.4 - (i + 1) * 0.42;
    const sx = cx - 12.6 - i * 0.9;
    const ground = Math.min(hm.getHeight(sx, cz - 2), hm.getHeight(sx, cz + 2));
    if (stepTop < ground - 0.1) break;
    const hgt = stepTop - ground + 1.5;
    b.box(i % 2 ? MARBLE : MARBLE_D, 0.95, hgt, 5, { pos: [sx, stepTop - hgt / 2, cz] });
    col.box(sx, stepTop - hgt / 2, cz, 0.95, hgt, 5);
  }
  // broken outer colonnade
  for (let i = 0; i < 10; i++) {
    if (i === 5) continue; // leave the stair landing open
    const a = (i / 10) * Math.PI * 2;
    const h = i % 3 === 0 ? 2 + (i % 2) : 6;
    column(b, cx + Math.cos(a) * 11.2, top + 0.4, cz + Math.sin(a) * 11.2, h, 0.8);
    col.cylinder(cx + Math.cos(a) * 11.2, top, cz + Math.sin(a) * 11.2, h, 0.45);
  }
  const flames: ParticleSystem[] = [];
  PENTARCHY.forEach((god: GodDef, i) => {
    const a = -Math.PI / 2 + (i / 5) * Math.PI * 2;
    const x = cx + Math.cos(a) * 7, z = cz + Math.sin(a) * 7;
    b.box(MARBLE_D, 1.6, 1.4, 1.6, { pos: [x, top + 1.1, z], rot: [0, -a, 0] });
    b.box(god.color as RGB, 1.7, 0.2, 1.7, { pos: [x, top + 1.5, z], rot: [0, -a, 0], colorVar: 0 });
    b.cyl([0.72, 0.52, 0.26], 0.4, 1.1, 0.7, 12, { pos: [x, top + 1.8, z] });
    col.box(x, top + 1.1, z, 1.6, 1.6, 1.6, -a);
    const f = createFlame(scene, new Vector3(x, top + 2.0, z), god.color as [number, number, number], 1.0, 45);
    flames.push(f);
  });
  // central monolith with Nereus's pale spirit flame
  b.cyl(MARBLE, 3.2, 0.9, 1.3, 6, { pos: [cx, top + 2.0, cz] });
  col.cylinder(cx, top, cz, 3.6, 0.7);
  flames.push(createFlame(scene, new Vector3(cx, top + 3.7, cz), [0.6, 0.85, 1.0], 1.2, 40));
  const mesh = b.build('shrine', mat);
  col.finish();
  return { meshes: [mesh], flames, targets: [], statues: [] };
}

// ===================================================================== Zone landmarks
export function buildLandmarks(scene: Scene, hm: Heightmap, mat: StandardMaterial): BuiltSet {
  const col = new Colliders(scene, 'landmarkColliders');
  const meshes: Mesh[] = [];
  const flames: ParticleSystem[] = [];
  const rnd = mulberry32(5);

  // Olive Groves: the Elder Olive, an ancient giant tree
  {
    const [x, z] = zoneById('olive_groves').center;
    const tree = oliveTree(scene, mat);
    tree.scaling.setAll(6);
    tree.position.set(x, hm.getHeight(x, z) - 1, z);
    tree.bakeCurrentTransformIntoVertices();
    meshes.push(tree);
    col.cylinder(x, hm.getHeight(x, z) - 1, z, 14, 2.8);
  }

  // Whispering Necropolis: black obelisk, mausoleum and gravestones
  {
    const [x, z] = zoneById('necropolis').center;
    const y = hm.getHeight(x, z);
    const n = new PropBuilder(scene);
    const stone: RGB = [0.24, 0.3, 0.32];
    n.box(stone, 6, 3, 6, { pos: [x, y + 1, z] });
    n.cyl(stone, 34, 1.6, 4.6, 4, { pos: [x, y + 19, z], rot: [0, Math.PI / 4, 0] });
    n.cyl([0.4, 0.9, 0.85], 2.4, 0, 1.6, 4, { pos: [x, y + 37.2, z], rot: [0, Math.PI / 4, 0] });
    col.box(x, y + 10, z, 6, 22, 6);
    const mx = x + 30, mz = z - 10, my = hm.getHeight(mx, mz);
    n.box([0.5, 0.55, 0.55], 16, 1.2, 12, { pos: [mx, my + 0.4, mz] });
    for (let i = 0; i < 4; i++) column(n, mx - 6 + i * 4, my + 1, mz - 5, 6, 0.8, [0.6, 0.64, 0.64]);
    n.box([0.42, 0.46, 0.46], 14, 6, 7, { pos: [mx, my + 4, mz + 1.5] });
    n.prism([0.5, 0.55, 0.55], 16.5, 2.4, 12.5, { pos: [mx, my + 7.2, mz], rot: [0, Math.PI / 2, 0] });
    col.box(mx, my + 3.5, mz + 1.5, 14, 7, 7);
    for (let i = 0; i < 70; i++) {
      const gx = x + (rnd() - 0.5) * 130, gz = z + (rnd() - 0.5) * 130;
      const gy = hm.getHeight(gx, gz);
      if (hm.getSlope(gx, gz) > 0.3 || gy < 2) continue;
      n.box([0.55, 0.58, 0.58], 0.9, 1.3 + rnd() * 0.6, 0.25, { pos: [gx, gy + 0.5, gz], rot: [(rnd() - 0.5) * 0.3, rnd() * 3, (rnd() - 0.5) * 0.3], colorVar: 0.12 });
    }
    meshes.push(n.build('necropolis', mat));
    flames.push(createFlame(scene, new Vector3(x, y + 38.5, z), [0.4, 1.0, 0.85], 2.5, 40));
  }

  // Sunken Temple: half-drowned colonnade rising from the lagoon
  {
    const [x, z] = [WORLD.sunken.center[0], WORLD.sunken.center[1]];
    const y = hm.getHeight(x, z);
    const s = new PropBuilder(scene);
    s.box(MARBLE_D, 26, 2, 40, { pos: [x, y + 0.5, z], rot: [0.04, 0.3, -0.03] });
    for (let i = 0; i < 14; i++) {
      const side = i < 7 ? -1 : 1;
      const j = i % 7;
      const lx = side * 10, lz = -16 + j * 5.3;
      const ca = Math.cos(0.3), sa = Math.sin(0.3);
      const px = x + lx * ca + lz * sa, pz = z - lx * sa + lz * ca;
      const h = j % 3 === 1 ? 3 + rnd() * 3 : 10;
      column(s, px, y + 1.4, pz, h, 1.3, [0.82, 0.86, 0.82]);
      col.cylinder(px, y, pz, h + 1.4, 0.7);
    }
    s.box([0.75, 0.8, 0.76], 24, 1.4, 12, { pos: [x + 3, y + 12.2, z + 6], rot: [0.05, 0.3, 0.12] });
    s.prism([0.78, 0.8, 0.76], 24, 4, 6, { pos: [x + 6, y + 0.5, z - 26], rot: [0.5, 0.6, 0.3] });
    meshes.push(s.build('sunkenTemple', mat));
  }

  // Ember Caldera: lava lake + smoke plume
  {
    const v = WORLD.volcano;
    const [x, z] = v.center;
    let low = Infinity;
    for (let a = 0; a < 12; a++) low = Math.min(low, hm.getHeight(x + Math.cos(a) * 15, z + Math.sin(a) * 15));
    const lava = MeshBuilder.CreateDisc('lava', { radius: v.craterRadius - 4, tessellation: 40 }, scene);
    lava.rotation.x = Math.PI / 2;
    lava.position.set(x, low + 1.2, z);
    lava.material = emissiveMat(scene, 'lavaMat', [1.0, 0.38, 0.08], 1.2);
    lava.isPickable = false;
    createSmoke(scene, new Vector3(x, low + 6, z), 1);
    flames.push(createFlame(scene, new Vector3(x, low + 1.5, z), [1.0, 0.45, 0.1], 12, 30));
  }

  // The Labyrinth: walled maze with a central watchtower
  {
    const l = WORLD.labyrinth;
    const [cx, cz] = l.center;
    const y = hm.getHeight(cx, cz);
    const m = new PropBuilder(scene);
    const N = 9, cell = 12, half = (N * cell) / 2;
    const wallC: RGB = [0.78, 0.66, 0.5];
    // recursive-backtracker maze
    const visited = new Array(N * N).fill(false);
    const wallsH = Array.from({ length: N + 1 }, () => new Array(N).fill(true));
    const wallsV = Array.from({ length: N }, () => new Array(N + 1).fill(true));
    const stack: [number, number][] = [[0, 0]];
    visited[0] = true;
    while (stack.length) {
      const [i, j] = stack[stack.length - 1];
      const nb = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const)
        .map(([di, dj]) => [i + di, j + dj, di, dj] as const)
        .filter(([a, b2]) => a >= 0 && b2 >= 0 && a < N && b2 < N && !visited[b2 * N + a]);
      if (!nb.length) { stack.pop(); continue; }
      const [ni, nj, di, dj] = nb[Math.floor(rnd() * nb.length)];
      if (di === 1) wallsV[j][i + 1] = false;
      if (di === -1) wallsV[j][i] = false;
      if (dj === 1) wallsH[j + 1][i] = false;
      if (dj === -1) wallsH[j][i] = false;
      visited[nj * N + ni] = true;
      stack.push([ni, nj]);
    }
    wallsV[Math.floor(N / 2)][N] = false; // entrance facing Agora (east)
    const H = 7;
    for (let j = 0; j <= N; j++) for (let i = 0; i < N; i++) if (wallsH[j][i]) {
      const x = cx - half + i * cell + cell / 2, z = cz - half + j * cell;
      m.box(wallC, cell + 1, H, 1.2, { pos: [x, y + H / 2 - 0.5, z], colorVar: 0.08 });
      col.box(x, y + H / 2 - 0.5, z, cell + 1, H, 1.2);
    }
    for (let j = 0; j < N; j++) for (let i = 0; i <= N; i++) if (wallsV[j][i]) {
      const x = cx - half + i * cell, z = cz - half + j * cell + cell / 2;
      m.box(wallC, 1.2, H, cell + 1, { pos: [x, y + H / 2 - 0.5, z], colorVar: 0.08 });
      col.box(x, y + H / 2 - 0.5, z, 1.2, H, cell + 1);
    }
    m.cyl([0.72, 0.6, 0.46], 34, 6, 8, 10, { pos: [cx, y + 17, cz] });
    m.cyl([0.74, 0.52, 0.26], 4, 9, 7, 10, { pos: [cx, y + 36, cz] });
    m.cyl([0.62, 0.24, 0.16], 6, 0.5, 10, 10, { pos: [cx, y + 41, cz] });
    col.cylinder(cx, y, cz, 38, 4);
    meshes.push(m.build('labyrinth', mat));
  }

  // Stormspire: a needle tower on the summit, crowned by a violet storm-crystal
  {
    const s = WORLD.stormspire;
    let best = [s.center[0], s.center[1], -Infinity];
    for (let i = 0; i < 400; i++) {
      const x = s.center[0] + (rnd() - 0.5) * 150, z = s.center[1] + (rnd() - 0.5) * 150;
      const h = hm.getHeight(x, z);
      if (h > best[2]) best = [x, z, h];
    }
    const [x, z, y] = best;
    const t = new PropBuilder(scene);
    t.cyl([0.36, 0.34, 0.42], 46, 1.2, 7, 6, { pos: [x, y + 20, z], jitter: 0.3 });
    t.cyl([0.3, 0.28, 0.36], 3, 9, 9, 6, { pos: [x, y + 1, z] });
    meshes.push(t.build('stormspireTower', mat));
    const crystal = MeshBuilder.CreatePolyhedron('crystal', { type: 1, size: 3 }, scene);
    crystal.scaling.set(1, 2.2, 1);
    crystal.position.set(x, y + 47, z);
    crystal.material = emissiveMat(scene, 'crystalMat', [0.7, 0.5, 1.0], 1.4);
    flames.push(createFlame(scene, new Vector3(x, y + 47, z), [0.7, 0.55, 1.0], 6, 30));
    col.cylinder(x, y - 2, z, 44, 3.5);
  }

  col.finish();
  return { meshes, flames, targets: [], statues: [] };
}
