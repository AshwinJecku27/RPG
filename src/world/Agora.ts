import { Vector3, type Mesh, type Scene, type StandardMaterial, type ParticleSystem } from '@babylonjs/core';
import { PropBuilder } from './meshKit';
import type { Heightmap } from './Heightmap';
import { Colliders } from './Colliders';
import { createFlame } from './fx';
import { SURFACE_ZONES, type RGB } from '../data/zones';
import { WORLD } from '../data/world';
import { PENTARCHY, type Appearance } from '../data/appearances';
import { CharacterModel } from '../entities/CharacterModel';
import { CharacterAnimator, STATUE_POSES } from '../entities/CharacterAnimator';
import { TrainingDummy, type Targetable } from '../entities/Targets';
import { mulberry32 } from './noise';

const MARBLE: RGB = [0.94, 0.92, 0.87];
const MARBLE_D: RGB = [0.84, 0.81, 0.75];
const PLASTER: RGB = [0.95, 0.92, 0.85];
const TERRACOTTA: RGB = [0.74, 0.37, 0.22];
const BRONZE: RGB = [0.74, 0.53, 0.27];
const WOOD: RGB = [0.48, 0.33, 0.2];
const AEGEAN: RGB = [0.16, 0.38, 0.6];
const STONE: RGB = [0.72, 0.66, 0.56];

export interface BuiltSet {
  meshes: Mesh[];
  targets: Targetable[];
  flames: ParticleSystem[];
  statues: CharacterModel[];
  update?(dt: number): void;
}

/** Gate angles: the direction each road leaves Agora. */
export function roadAngles(): number[] {
  return SURFACE_ZONES.filter((z) => z.road).map((z) => Math.atan2(z.road![0][1], z.road![0][0]));
}

function angleNear(a: number, list: number[], tol: number): boolean {
  return list.some((b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < tol);
}

export function buildAgora(scene: Scene, hm: Heightmap, mat: StandardMaterial): BuiltSet {
  const Y = WORLD.agora.height;
  const col = new Colliders(scene, 'agoraColliders');
  const meshes: Mesh[] = [];
  const flames: ParticleSystem[] = [];
  const rnd = mulberry32(7);
  const gates = roadAngles();

  // ---------------- plaza ----------------
  const plaza = new PropBuilder(scene);
  plaza.cyl(MARBLE_D, 0.5, 63, 64, 64, { pos: [0, Y - 0.2, 0], colorVar: 0.02 });
  for (let i = 0; i < 6; i++) {
    const r = 60 - i * 9.5;
    plaza.cyl(i % 2 ? MARBLE : [0.88, 0.85, 0.78], 0.5, r, r, 64, { pos: [0, Y - 0.19 + i * 0.02, 0], colorVar: 0.02 });
  }
  // inlaid terracotta meander ring
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    plaza.box(TERRACOTTA, 2.2, 0.06, 0.5, { pos: [Math.cos(a) * 24, Y + 0.2, Math.sin(a) * 24], rot: [0, -a + Math.PI / 2, 0] });
    plaza.box(TERRACOTTA, 0.5, 0.06, 1.4, { pos: [Math.cos(a + 0.03) * 24.6, Y + 0.2, Math.sin(a + 0.03) * 24.6], rot: [0, -a + Math.PI / 2, 0] });
  }
  // paved avenues to each gate
  for (const a of gates) {
    for (let r = 34; r < 82; r += 3.2) {
      plaza.box(i2(rnd) ? MARBLE_D : STONE, 6.5, 0.3, 3.0, { pos: [Math.cos(a) * r, Y - 0.05, Math.sin(a) * r], rot: [0, -a + Math.PI / 2, 0], colorVar: 0.08 });
    }
  }
  meshes.push(plaza.build('plaza', mat));

  // ---------------- fountain ----------------
  const ft = new PropBuilder(scene);
  ft.cyl(MARBLE, 0.9, 8, 8.5, 32, { pos: [0, Y + 0.35, 0] });
  ft.cyl([0.3, 0.62, 0.68], 0.1, 7.3, 7.3, 32, { pos: [0, Y + 0.72, 0] });
  ft.cyl(MARBLE_D, 2.2, 1.6, 2.2, 12, { pos: [0, Y + 1.5, 0] });
  ft.cyl(MARBLE, 0.4, 4.2, 3.8, 24, { pos: [0, Y + 2.7, 0] });
  ft.cyl([0.3, 0.62, 0.68], 0.06, 3.7, 3.7, 24, { pos: [0, Y + 2.92, 0] });
  ft.cyl(MARBLE_D, 1.6, 0.6, 0.9, 10, { pos: [0, Y + 3.6, 0] });
  ft.sphere(BRONZE, 1.0, 12, { pos: [0, Y + 4.6, 0] });
  meshes.push(ft.build('fountain', mat));
  col.cylinder(0, Y, 0, 1.4, 8.2);
  const spray = createFlame(scene, new Vector3(0, Y + 5, 0), [0.75, 0.9, 1.0], 1.4, 50);
  spray.gravity = new Vector3(0, -9, 0);
  spray.direction1 = new Vector3(-1.2, 3, -1.2);
  spray.direction2 = new Vector3(1.2, 3.5, 1.2);
  spray.minEmitPower = 1.6; spray.maxEmitPower = 2.4;
  spray.minLifeTime = 0.8; spray.maxLifeTime = 1.1;
  spray.blendMode = 0;
  flames.push(spray);

  // ---------------- Temple of the Pentarchy (north) ----------------
  {
    const t = new PropBuilder(scene);
    const cx = 0, cz = 57.5, W = 24, D = 36;
    for (let s = 0; s < 3; s++) {
      t.box(s % 2 ? MARBLE : MARBLE_D, W + 6 - s * 2, 0.6, D + 6 - s * 2, { pos: [cx, Y + 0.3 + s * 0.6, cz], colorVar: 0.03 });
    }
    const top = Y + 1.8;
    const colH = 9;
    const nx = 6, nz = 9;
    for (let i = 0; i < nx; i++) {
      for (let j = 0; j < nz; j++) {
        if (i !== 0 && i !== nx - 1 && j !== 0 && j !== nz - 1) continue;
        const x = cx - W / 2 + 1.2 + (i * (W - 2.4)) / (nx - 1);
        const z = cz - D / 2 + 1.2 + (j * (D - 2.4)) / (nz - 1);
        column(t, x, top, z, colH, 1.3);
        col.cylinder(x, top, z, colH, 0.7);
      }
    }
    t.box(MARBLE_D, W, 1.2, D, { pos: [cx, top + colH + 0.6, cz] });
    t.box(MARBLE, W + 0.4, 0.5, D + 0.4, { pos: [cx, top + colH + 1.45, cz] });
    // triglyph band
    for (let i = 0; i < 16; i++) {
      t.box(AEGEAN, 0.5, 0.9, 0.12, { pos: [cx - W / 2 + 0.75 + i * ((W - 1.5) / 15), top + colH + 0.6, cz - D / 2 - 0.05] });
    }
    // cella
    t.box(PLASTER, W - 9, colH, D - 11, { pos: [cx, top + colH / 2, cz + 1.5] });
    t.box([0.22, 0.16, 0.12], 3.6, 6, 0.3, { pos: [cx, top + 3, cz + 1.5 - (D - 11) / 2 - 0.1] });
    col.box(cx, top + colH / 2, cz + 1.5, W - 9, colH, D - 11);
    // pediment + roof
    t.prism(MARBLE, W + 0.6, 3.6, D + 0.6, { pos: [cx, top + colH + 1.7, cz] });
    t.prism(TERRACOTTA, W + 1.4, 3.75, D - 0.2, { pos: [cx, top + colH + 1.85, cz], colorVar: 0.04 });
    t.box(BRONZE, 0.6, 1.2, 0.6, { pos: [cx, top + colH + 5.9, cz - D / 2] });
    meshes.push(t.build('temple', mat));
    col.box(cx, Y + 0.9, cz, W + 6, 1.8, D + 6);
    // steps up are handled by the character controller's step height (0.6 m per tier)
    for (const sx of [-7, 7]) {
      flames.push(...brazier(scene, mat, meshes, col, cx + sx, Y, cz - D / 2 - 6, [1.0, 0.62, 0.25]));
    }
  }

  // ---------------- Stoas (east & west colonnades) ----------------
  for (const side of [1, -1]) {
    const s = new PropBuilder(scene);
    const x0 = 46 * side;
    const len = 46;
    s.box(MARBLE_D, 10, 0.6, len + 2, { pos: [x0, Y + 0.3, 0] });
    for (let i = 0; i < 8; i++) {
      const z = -len / 2 + 2 + (i * (len - 4)) / 7;
      column(s, x0 - 3.6 * side, Y + 0.6, z, 6, 0.9);
      col.cylinder(x0 - 3.6 * side, Y, z, 6.6, 0.45);
    }
    s.box(PLASTER, 0.8, 6.6, len, { pos: [x0 + 4.4 * side, Y + 3.9, 0] });
    col.box(x0 + 4.4 * side, Y + 3.3, 0, 0.8, 6.6, len);
    s.box(MARBLE, 10.4, 0.8, len + 1, { pos: [x0, Y + 7, 0] });
    s.box(TERRACOTTA, 11, 0.5, len + 1.6, { pos: [x0 + 0.6 * side, Y + 7.8, 0], rot: [0, 0, -0.12 * side] });
    // shop doorways along the back wall
    for (let i = 0; i < 4; i++) {
      const z = -len / 2 + 7 + i * ((len - 14) / 3);
      s.box(i % 2 ? AEGEAN : [0.36, 0.24, 0.16], 0.2, 2.6, 1.6, { pos: [x0 + 3.95 * side, Y + 1.9, z] });
    }
    meshes.push(s.build(side > 0 ? 'stoaEast' : 'stoaWest', mat));
  }

  // ---------------- Market stalls (south-east of plaza) ----------------
  {
    const m = new PropBuilder(scene);
    const awnings: RGB[] = [TERRACOTTA, AEGEAN, [0.86, 0.68, 0.3], [0.5, 0.58, 0.32], [0.62, 0.24, 0.3]];
    for (let i = 0; i < 6; i++) {
      const a = -0.35 - i * 0.2;
      const r = 27;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const yaw = -a - Math.PI / 2;
      const stall = new PropBuilder(scene);
      stall.box(WOOD, 3.2, 1.0, 1.4, { pos: [0, 0.5, 0] });
      for (const [px, pz] of [[-1.5, -0.6], [1.5, -0.6], [-1.5, 1.2], [1.5, 1.2]]) stall.cyl(WOOD, 2.8, 0.12, 0.12, 6, { pos: [px, 1.4, pz] });
      stall.box(awnings[i % awnings.length], 3.6, 0.1, 2.4, { pos: [0, 2.85, 0.3], rot: [-0.2, 0, 0] });
      // wares: amphorae and fruit baskets
      stall.lathe(TERRACOTTA, [[0, 0], [0.16, 0.05], [0.22, 0.25], [0.12, 0.5], [0.08, 0.6], [0, 0.62]], 10, { pos: [-0.8, 1.0, 0] });
      stall.lathe(TERRACOTTA, [[0, 0], [0.14, 0.05], [0.2, 0.22], [0.1, 0.45], [0.07, 0.55], [0, 0.56]], 10, { pos: [-0.3, 1.0, 0.2] });
      stall.cyl([0.62, 0.45, 0.25], 0.25, 0.6, 0.45, 10, { pos: [0.6, 1.12, 0] });
      stall.sphere(i % 2 ? [0.9, 0.55, 0.2] : [0.45, 0.6, 0.25], 0.5, 6, { pos: [0.6, 1.3, 0], scale: [1, 0.4, 1], jitter: 0.05 });
      const merged = stall.build('stall', mat);
      merged.rotation.y = yaw;
      merged.position.set(x, Y, z);
      merged.bakeCurrentTransformIntoVertices();
      m.addRaw(merged);
      col.box(x, Y + 0.5, z, 3.2, 1.0, 1.4, yaw);
    }
    meshes.push(m.build('stalls', mat, false));
  }

  // ---------------- Houses ring ----------------
  {
    const h = new PropBuilder(scene);
    let placed = 0;
    for (let tries = 0; tries < 400 && placed < 20; tries++) {
      const a = rnd() * Math.PI * 2;
      const r = 57 + rnd() * 16;
      if (angleNear(a, gates, 0.13)) continue;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (z > 30 && Math.abs(x) < 22) continue; // temple
      if (Math.abs(Math.abs(x) - 46) < 11 && Math.abs(z) < 30) continue; // stoas
      if (Math.hypot(x + 33, z + 42) < 19) continue; // training yard
      if (placedSpots.some(([px, pz]) => Math.hypot(px - x, pz - z) < 13)) continue;
      placedSpots.push([x, z]);
      const w = 7 + rnd() * 5, d = 6 + rnd() * 4, ht = 3.4 + rnd() * 2.2;
      const yaw = -a + Math.PI / 2;
      const gy = Math.min(hm.getHeight(x, z), Y) - 0.4;
      const house = new PropBuilder(scene);
      house.box(PLASTER, w, ht + 0.4, d, { colorVar: 0.04, pos: [0, (ht + 0.4) / 2, 0] });
      house.prism(TERRACOTTA, w + 0.8, 1.6 + rnd() * 0.6, d + 0.8, { pos: [0, ht + 0.4, 0], rot: [0, Math.PI / 2, 0], colorVar: 0.05 });
      house.box(rnd() > 0.5 ? AEGEAN : [0.36, 0.24, 0.16], 1.3, 2.3, 0.2, { pos: [0, 1.15, -d / 2 - 0.05] });
      for (const wx of [-w / 3, w / 3]) house.box([0.2, 0.18, 0.18], 0.8, 0.8, 0.2, { pos: [wx, ht * 0.62, -d / 2 - 0.05] });
      house.box(STONE, w + 0.2, 0.5, d + 0.2, { pos: [0, 0.25, 0] });
      if (rnd() > 0.5) house.lathe(TERRACOTTA, [[0, 0], [0.2, 0.05], [0.3, 0.3], [0.14, 0.62], [0, 0.65]], 10, { pos: [w / 2 - 0.5, 0, -d / 2 - 0.8] });
      const mesh = house.build('house', mat);
      mesh.rotation.y = yaw + Math.PI;
      mesh.position.set(x, gy, z);
      mesh.bakeCurrentTransformIntoVertices();
      h.addRaw(mesh);
      col.box(x, gy + ht / 2, z, w, ht + 1, d, yaw + Math.PI);
      placed++;
    }
    if (h.count) meshes.push(h.build('houses', mat, false));
  }

  // ---------------- City wall with gates ----------------
  {
    const w = new PropBuilder(scene);
    const R = 80;
    const segs = 72;
    for (let i = 0; i < segs; i++) {
      const a = ((i + 0.5) / segs) * Math.PI * 2;
      if (angleNear(a, gates, 0.085)) continue;
      const x = Math.cos(a) * R, z = Math.sin(a) * R;
      const len = (2 * Math.PI * R) / segs + 0.2;
      const gy = hm.getHeight(x, z);
      w.box(STONE, len, 4.2, 1.4, { pos: [x, gy + 1.6, z], rot: [0, -a + Math.PI / 2, 0], colorVar: 0.1 });
      w.box(MARBLE_D, len, 0.4, 1.8, { pos: [x, gy + 3.85, z], rot: [0, -a + Math.PI / 2, 0] });
      col.box(x, gy + 1.6, z, len, 4.2, 1.4, -a + Math.PI / 2);
    }
    for (const a of gates) {
      for (const off of [-0.09, 0.09]) {
        const x = Math.cos(a + off) * R, z = Math.sin(a + off) * R;
        const gy = hm.getHeight(x, z);
        w.box(MARBLE, 2.4, 7.5, 2.4, { pos: [x, gy + 3.3, z], rot: [0, -a, 0] });
        w.box(BRONZE, 2.8, 0.5, 2.8, { pos: [x, gy + 7.2, z], rot: [0, -a, 0] });
        col.box(x, gy + 3.3, z, 2.4, 7.5, 2.4, -a);
        flames.push(createFlame(scene, new Vector3(x, gy + 7.6, z), [1.0, 0.6, 0.25], 0.9, 40));
      }
    }
    meshes.push(w.build('walls', mat));
  }

  // ---------------- Training yard (south-west) ----------------
  const targets: Targetable[] = [];
  {
    const cx = -33, cz = -42;
    const f = new PropBuilder(scene);
    const S = 20;
    for (let i = 0; i <= 12; i++) {
      for (const side of [0, 1, 2, 3]) {
        const t = -S / 2 + (i * S) / 12;
        const [x, z] = side === 0 ? [t, -S / 2] : side === 1 ? [t, S / 2] : side === 2 ? [-S / 2, t] : [S / 2, t];
        if (side === 1 && Math.abs(t) < 3) continue; // entrance facing the plaza
        f.cyl(WOOD, 1.3, 0.16, 0.18, 6, { pos: [cx + x, Y + 0.65, cz + z] });
      }
    }
    for (const side of [0, 1, 2, 3]) {
      const horiz = side < 2;
      const off = side % 2 === 0 ? -S / 2 : S / 2;
      if (side === 1) {
        f.box(WOOD, S / 2 - 3, 0.12, 0.12, { pos: [cx - S / 4 - 1.5, Y + 1.05, cz + off] });
        f.box(WOOD, S / 2 - 3, 0.12, 0.12, { pos: [cx + S / 4 + 1.5, Y + 1.05, cz + off] });
        continue;
      }
      f.box(WOOD, horiz ? S : 0.12, 0.12, horiz ? 0.12 : S, { pos: [cx + (horiz ? 0 : off), Y + 1.05, cz + (horiz ? off : 0)] });
    }
    f.cyl([0.78, 0.68, 0.48], 0.12, S - 2, S - 2, 24, { pos: [cx, Y + 0.0, cz], scale: [1, 1, 1] });
    // weapon rack
    f.box(WOOD, 3, 0.15, 0.4, { pos: [cx - 6, Y + 1.4, cz - 8.5] });
    for (let i = 0; i < 5; i++) f.cyl([0.55, 0.4, 0.25], 2.2, 0.06, 0.06, 6, { pos: [cx - 7.2 + i * 0.6, Y + 1.1, cz - 8.5], rot: [0.2, 0, 0] });
    meshes.push(f.build('trainingYard', mat));
    for (const [dx, dz] of [[-5, -2], [0, -5], [5, -2], [0, 3]]) {
      const d = new TrainingDummy(scene, new Vector3(cx + dx, Y, cz + dz), Math.atan2(-dx, -(dz - 8)), col);
      meshes.push(...d.meshes);
      targets.push(d);
    }
  }

  // ---------------- Statues of the Pentarchy around the fountain ----------------
  const statues: CharacterModel[] = [];
  {
    const p = new PropBuilder(scene);
    PENTARCHY.forEach((god, i) => {
      const a = Math.PI / 2 + (i - 2) * 0.62 + Math.PI; // arc facing the southern gate
      const r = 17;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      p.box(MARBLE_D, 3.2, 2.4, 3.2, { pos: [x, Y + 1.2, z], rot: [0, -a, 0] });
      p.box(MARBLE, 3.6, 0.4, 3.6, { pos: [x, Y + 2.6, z], rot: [0, -a, 0] });
      p.box(god.color as RGB, 3.25, 0.3, 3.25, { pos: [x, Y + 1.9, z], rot: [0, -a, 0], colorVar: 0 });
      col.box(x, Y + 1.4, z, 3.6, 2.8, 3.6, -a);
      const look: Appearance = {
        skin: MARBLE, hair: MARBLE, eyes: MARBLE, tunic: MARBLE, tunicTrim: MARBLE, belt: MARBLE, boots: MARBLE,
        armor: god.id === 'areon' ? MARBLE : undefined, helmet: god.id === 'areon' ? 'corinthian' : 'none', crest: MARBLE,
        hairStyle: god.id === 'lyssa' || god.id === 'astraia' ? 'tied' : 'short', build: 1.05, height: 1.9,
        weapon: god.weapon, offhand: god.offhand, material: 'marble',
      };
      const statue = new CharacterModel(scene, look, `statue_${god.id}`);
      statue.root.position.set(x, Y + 2.8, z);
      statue.root.rotation.y = Math.atan2(-x, -z);
      const anim = new CharacterAnimator(statue);
      anim.staticPose = STATUE_POSES[god.id] ?? null;
      anim.update(0, { speed: 0, localMove: { x: 0, z: 0 }, grounded: true, verticalVel: 0, sprinting: false, action: 'none', actionT: 0 });
      for (const m of statue.meshes) m.freezeWorldMatrix();
      statues.push(statue);
      flames.push(createFlame(scene, new Vector3(x + Math.cos(a) * 2.2, Y + 2.9, z + Math.sin(a) * 2.2), god.color as [number, number, number], 0.5, 25));
    });
    meshes.push(p.build('plinths', mat));
  }

  col.finish();
  return { meshes, targets, flames, statues, update: (dt) => targets.forEach((t) => t.update(dt)) };
}

const placedSpots: [number, number][] = [];
function i2(r: () => number): boolean { return r() > 0.5; }

/** Fluted-look doric column. */
export function column(b: PropBuilder, x: number, y: number, z: number, h: number, d: number, color: RGB = MARBLE): void {
  b.cyl(MARBLE_D, 0.3, d * 1.25, d * 1.3, 12, { pos: [x, y + 0.15, z] });
  b.cyl(color, h - 0.8, d * 0.82, d, 12, { pos: [x, y + 0.3 + (h - 0.8) / 2, z], colorVar: 0.03 });
  b.cyl(MARBLE_D, 0.25, d * 1.15, d * 0.85, 12, { pos: [x, y + h - 0.37, z] });
  b.box(color, d * 1.35, 0.25, d * 1.35, { pos: [x, y + h - 0.12, z] });
}

function brazier(scene: Scene, mat: StandardMaterial, meshes: Mesh[], col: Colliders, x: number, y: number, z: number, color: [number, number, number]): ParticleSystem[] {
  const b = new PropBuilder(scene);
  b.cyl(BRONZE, 1.6, 0.25, 0.5, 8, { pos: [x, y + 0.8, z] });
  b.cyl(BRONZE, 0.5, 1.1, 0.5, 12, { pos: [x, y + 1.8, z] });
  b.cyl([0.95, 0.6, 0.25], 0.1, 0.9, 0.9, 12, { pos: [x, y + 2.0, z] });
  meshes.push(b.build('brazier', mat));
  col.cylinder(x, y, z, 2, 0.5);
  return [createFlame(scene, new Vector3(x, y + 2.05, z), color, 1.3, 70)];
}
