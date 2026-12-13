import {
  Color3, Mesh, MeshBuilder, StandardMaterial, TransformNode, type Scene,
} from '@babylonjs/core';
import type { Appearance } from '../data/appearances';
import type { RGB } from '../data/zones';
import { PropBuilder } from '../world/meshKit';
import { toonify } from '../core/ToonPlugin';

/**
 * Procedural stylized humanoid: smooth-shaded primitives on a joint hierarchy.
 * Designed so a rigged GLB (Quaternius/Mixamo) can later replace it behind the same interface:
 * `root` (yaw + position), `joints` (animated by CharacterAnimator) and `meshes` (shadows).
 * The model faces +Z; +X is its right hand.
 */
export type JointName =
  | 'body' | 'hips' | 'spine' | 'chest' | 'neck' | 'head'
  | 'shoulderR' | 'elbowR' | 'handR' | 'shoulderL' | 'elbowL' | 'handL'
  | 'thighR' | 'kneeR' | 'footR' | 'thighL' | 'kneeL' | 'footL' | 'weapon';

export const HIP_HEIGHT = 0.95;

const MARBLE: RGB = [0.93, 0.91, 0.86];

export class CharacterModel {
  readonly root: TransformNode;
  readonly joints = {} as Record<JointName, TransformNode>;
  readonly meshes: Mesh[] = [];
  readonly material: StandardMaterial;
  readonly weaponTip: TransformNode;
  private flashT = 0;

  constructor(private scene: Scene, readonly look: Appearance, name = 'character') {
    this.root = new TransformNode(name, scene);
    this.material = new StandardMaterial(`${name}_mat`, scene);
    this.material.diffuseColor = Color3.White();
    this.material.specularColor = look.material === 'marble' ? new Color3(0.12, 0.12, 0.12) : new Color3(0.06, 0.06, 0.06);
    this.material.specularPower = 24;
    toonify(this.material, 1.2);

    const J = (n: JointName, parent: TransformNode, x: number, y: number, z: number): TransformNode => {
      const t = new TransformNode(`${name}_${n}`, scene);
      t.parent = parent;
      t.position.set(x, y, z);
      this.joints[n] = t;
      return t;
    };
    const b = look.build;
    const body = J('body', this.root, 0, HIP_HEIGHT, 0);
    const hips = J('hips', body, 0, 0, 0);
    const spine = J('spine', hips, 0, 0.1, 0);
    const chest = J('chest', spine, 0, 0.22, 0);
    const neck = J('neck', chest, 0, 0.3, 0);
    J('head', neck, 0, 0.07, 0);
    const shR = J('shoulderR', chest, 0.2 * b, 0.24, 0);
    const elR = J('elbowR', shR, 0, -0.29, 0);
    J('handR', elR, 0, -0.26, 0);
    const shL = J('shoulderL', chest, -0.2 * b, 0.24, 0);
    const elL = J('elbowL', shL, 0, -0.29, 0);
    J('handL', elL, 0, -0.26, 0);
    const thR = J('thighR', hips, 0.1, -0.04, 0);
    const knR = J('kneeR', thR, 0, -0.44, 0);
    J('footR', knR, 0, -0.43, 0);
    const thL = J('thighL', hips, -0.1, -0.04, 0);
    const knL = J('kneeL', thL, 0, -0.44, 0);
    J('footL', knL, 0, -0.43, 0);
    const weapon = J('weapon', this.joints.handR, 0, -0.03, 0.02);
    weapon.rotation.x = Math.PI / 2;
    this.weaponTip = new TransformNode(`${name}_tip`, scene);
    this.weaponTip.parent = weapon;

    this.buildParts();
    // cartoon proportions: a bigger head and hands read well from the third-person camera
    this.joints.head.scaling.setAll(1.22);
    this.joints.handR.scaling.setAll(1.25);
    this.joints.handL.scaling.setAll(1.25);
    for (const m of this.meshes) {
      m.renderOutline = look.material !== 'marble';
      m.outlineWidth = 0.012;
      m.outlineColor = new Color3(0.12, 0.07, 0.04);
    }
    this.root.scaling.setAll(look.height);
  }

  private c(col: RGB): RGB {
    const m = this.look.material;
    if (m === 'marble') return MARBLE;
    if (m === 'driftwood') return [col[0] * 0.9 + 0.05, col[1] * 0.85 + 0.04, col[2] * 0.8 + 0.03];
    return col;
  }

  private attach(joint: JointName, pb: PropBuilder): void {
    if (pb.count === 0) return;
    const mesh = pb.build(`${this.root.name}_${joint}`, this.material, false);
    mesh.parent = this.joints[joint];
    mesh.isPickable = false;
    mesh.receiveShadows = true;
    this.meshes.push(mesh);
  }

  private buildParts(): void {
    const L = this.look;
    const s = this.scene;
    const skin = this.c(L.skin), tunic = this.c(L.tunic), trim = this.c(L.tunicTrim), belt = this.c(L.belt);
    const boots = this.c(L.boots), hair = this.c(L.hair), armor = L.armor ? this.c(L.armor) : null;
    const b = L.build;
    const P = () => new PropBuilder(s);

    // hips: pelvis, belt, skirt
    const hips = P();
    hips.sphere(tunic, 1, 12, { scale: [0.34 * b, 0.22, 0.24], pos: [0, 0.02, 0] });
    hips.torus(belt, 0.33 * b, 0.05, 16, { pos: [0, 0.08, 0], scale: [1, 1, 0.72] });
    hips.cyl(tunic, 0.34, 0.32 * b, 0.5 * b, 14, { pos: [0, -0.1, 0], scale: [1, 1, 0.78] });
    hips.torus(trim, 0.5 * b, 0.025, 18, { pos: [0, -0.27, 0], scale: [1, 1, 0.78] });
    if (armor) {
      // pteruges: leather strips over the skirt
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        hips.box(belt, 0.07, 0.2, 0.02, { pos: [Math.sin(a) * 0.22 * b, -0.08, Math.cos(a) * 0.17], rot: [0, a, 0] });
      }
    }
    this.attach('hips', hips);

    const spine = P();
    spine.sphere(armor ?? tunic, 1, 12, { scale: [0.31 * b, 0.28, 0.21], pos: [0, 0.1, 0] });
    this.attach('spine', spine);

    const chest = P();
    chest.sphere(armor ?? tunic, 1, 14, { scale: [0.43 * b, 0.42, 0.27], pos: [0, 0.14, 0.005] });
    if (armor) {
      // sculpted cuirass ridge + shoulder guards
      chest.sphere([armor[0] * 1.08, armor[1] * 1.08, armor[2] * 1.08], 1, 10, { scale: [0.3 * b, 0.26, 0.08], pos: [0, 0.16, 0.11] });
      chest.sphere(armor, 1, 10, { scale: [0.17, 0.1, 0.17], pos: [0.21 * b, 0.25, 0] });
      chest.sphere(armor, 1, 10, { scale: [0.17, 0.1, 0.17], pos: [-0.21 * b, 0.25, 0] });
    } else {
      chest.sphere(tunic, 1, 10, { scale: [0.13, 0.12, 0.13], pos: [0.19 * b, 0.22, 0] });
      chest.sphere(tunic, 1, 10, { scale: [0.13, 0.12, 0.13], pos: [-0.19 * b, 0.22, 0] });
      // chiton neckline trim
      chest.torus(trim, 0.17, 0.02, 14, { pos: [0, 0.31, 0.01], scale: [1, 1, 0.75], rot: [0.15, 0, 0] });
      // diagonal strap
      chest.box(belt, 0.05, 0.5, 0.02, { pos: [0, 0.15, 0.13], rot: [0, 0, 0.6] });
    }
    this.attach('chest', chest);

    const neck = P();
    neck.cyl(skin, 0.13, 0.1, 0.11, 10, { pos: [0, 0.03, 0] });
    this.attach('neck', neck);

    this.buildHead(P, skin, hair, armor);

    // arms
    for (const side of ['R', 'L'] as const) {
      const ua = P();
      ua.add(MeshBuilder.CreateCapsule('c', { height: 0.32, radius: 0.068, tessellation: 10, subdivisions: 1 }, s), skin, { pos: [0, -0.145, 0] });
      if (!armor) ua.cyl(tunic, 0.1, 0.13, 0.135, 10, { pos: [0, -0.03, 0] });
      this.attach(`shoulder${side}` as JointName, ua);
      const fa = P();
      fa.add(MeshBuilder.CreateCapsule('c', { height: 0.28, radius: 0.06, tessellation: 10, subdivisions: 1 }, s), skin, { pos: [0, -0.13, 0] });
      fa.cyl(armor ?? belt, 0.1, 0.11, 0.115, 10, { pos: [0, -0.18, 0] });
      this.attach(`elbow${side}` as JointName, fa);
      const hand = P();
      hand.sphere(skin, 0.1, 10, { scale: [0.8, 1.05, 0.95], pos: [0, -0.04, 0.005] });
      this.attach(`hand${side}` as JointName, hand);

      const th = P();
      th.add(MeshBuilder.CreateCapsule('c', { height: 0.48, radius: 0.092, tessellation: 10, subdivisions: 1 }, s), skin, { pos: [0, -0.22, 0] });
      this.attach(`thigh${side}` as JointName, th);
      const sh = P();
      sh.add(MeshBuilder.CreateCapsule('c', { height: 0.45, radius: 0.076, tessellation: 10, subdivisions: 1 }, s), skin, { pos: [0, -0.21, 0] });
      if (armor) sh.cyl(armor, 0.3, 0.14, 0.12, 12, { pos: [0, -0.17, 0.01], scale: [1, 1, 1.1] });
      else {
        sh.cyl(boots, 0.03, 0.135, 0.135, 10, { pos: [0, -0.3, 0] });
        sh.cyl(boots, 0.03, 0.14, 0.14, 10, { pos: [0, -0.2, 0] });
      }
      this.attach(`knee${side}` as JointName, sh);
      const ft = P();
      ft.box(boots, 0.13, 0.085, 0.27, { pos: [0, -0.0, 0.055] });
      ft.sphere(boots, 0.11, 8, { pos: [0, -0.005, 0.17], scale: [1, 0.65, 0.8] });
      this.attach(`foot${side}` as JointName, ft);
    }
    this.setGear(L.weapon ?? 'none', L.offhand ?? 'none');
  }

  private buildHead(P: () => PropBuilder, skin: RGB, hair: RGB, armor: RGB | null): void {
    const L = this.look;
    const s = this.scene;
    const head = P();
    head.sphere(skin, 0.25, 16, { scale: [0.9, 1.04, 0.98], pos: [0, 0.13, 0] });
    // jaw / chin softness
    head.sphere(skin, 0.17, 12, { scale: [1.05, 0.8, 1], pos: [0, 0.06, 0.03] });
    // ears
    head.sphere(skin, 0.06, 8, { scale: [0.5, 1, 0.8], pos: [0.112, 0.12, -0.005] });
    head.sphere(skin, 0.06, 8, { scale: [0.5, 1, 0.8], pos: [-0.112, 0.12, -0.005] });
    // nose
    head.sphere([skin[0] * 0.95, skin[1] * 0.92, skin[2] * 0.9], 0.045, 8, { scale: [0.7, 1, 0.9], pos: [0, 0.115, 0.118] });
    const eyes = L.material === 'marble' ? MARBLE : L.eyes;
    if (!L.glowEyes) {
      head.sphere([0.97, 0.96, 0.94], 0.042, 8, { pos: [0.044, 0.138, 0.098], scale: [1.1, 0.8, 0.6] });
      head.sphere([0.97, 0.96, 0.94], 0.042, 8, { pos: [-0.044, 0.138, 0.098], scale: [1.1, 0.8, 0.6] });
      head.sphere(eyes, 0.026, 8, { pos: [0.044, 0.138, 0.111] });
      head.sphere(eyes, 0.026, 8, { pos: [-0.044, 0.138, 0.111] });
    }
    // brows
    head.box(hair, 0.055, 0.012, 0.02, { pos: [0.046, 0.168, 0.108], rot: [0, -0.15, -0.08] });
    head.box(hair, 0.055, 0.012, 0.02, { pos: [-0.046, 0.168, 0.108], rot: [0, 0.15, 0.08] });
    // mouth
    head.box([skin[0] * 0.7, skin[1] * 0.5, skin[2] * 0.5], 0.04, 0.008, 0.01, { pos: [0, 0.068, 0.112] });

    if (L.helmet === 'corinthian' && armor) {
      head.add(MeshBuilder.CreateSphere('h', { diameter: 0.29, segments: 14, slice: 0.58 }, s), armor, { pos: [0, 0.135, -0.005], rot: [-0.25, 0, 0], scale: [1, 1.05, 1.05] });
      head.box(armor, 0.03, 0.09, 0.03, { pos: [0, 0.14, 0.135] });
      head.box(armor, 0.03, 0.12, 0.12, { pos: [0.125, 0.09, 0.04] });
      head.box(armor, 0.03, 0.12, 0.12, { pos: [-0.125, 0.09, 0.04] });
      if (L.crest) head.box(L.crest, 0.035, 0.12, 0.34, { pos: [0, 0.32, -0.03], colorVar: 0.15 });
    } else if (L.helmet === 'hood') {
      const hc = this.c(L.tunic);
      head.add(MeshBuilder.CreateSphere('h', { diameter: 0.31, segments: 14, slice: 0.62 }, s), hc, { pos: [0, 0.13, -0.02], rot: [-0.55, 0, 0], scale: [1, 1.08, 1.1] });
      head.cyl(hc, 0.16, 0.16, 0.2, 12, { pos: [0, -0.02, -0.06], scale: [1, 1, 0.8] });
      head.sphere(hair, 0.2, 10, { pos: [0, 0.2, 0.02], scale: [1, 0.4, 0.8] });
    } else if (L.hairStyle !== 'bald') {
      head.add(MeshBuilder.CreateSphere('h', { diameter: 0.272, segments: 14, slice: 0.5 }, s), hair, { pos: [0, 0.14, -0.006], rot: [-0.38, 0, 0], colorVar: 0.1 });
      head.sphere(hair, 0.235, 12, { pos: [0, 0.115, -0.035], scale: [1.02, 1, 0.95], colorVar: 0.1 });
      if (L.hairStyle === 'long') head.box(hair, 0.22, 0.3, 0.08, { pos: [0, -0.02, -0.08], colorVar: 0.15 });
      if (L.hairStyle === 'tied') head.sphere(hair, 0.1, 10, { pos: [0, 0.16, -0.15] });
    }
    this.attach('head', head);

    if (L.glowEyes) {
      const gm = new StandardMaterial(`${this.root.name}_glow`, s);
      gm.emissiveColor = new Color3(...L.glowEyes);
      gm.diffuseColor = Color3.Black();
      gm.disableLighting = true;
      for (const x of [0.045, -0.045]) {
        const e = MeshBuilder.CreateSphere('eye', { diameter: 0.045, segments: 6 }, s);
        e.parent = this.joints.head;
        e.position.set(x, 0.135, 0.108);
        e.scaling.set(1.2, 0.7, 0.6);
        e.material = gm;
        e.isPickable = false;
      }
    }
  }

  /** Swap the held weapon and offhand (equipment changes, remote players). `tint` colours the business end. */
  setGear(weapon: NonNullable<Appearance['weapon']>, offhand: NonNullable<Appearance['offhand']>, tint?: RGB): void {
    if (weapon === this.gearKey[0] && offhand === this.gearKey[1] && (tint?.join() ?? '') === this.gearKey[2]) return;
    this.gearKey = [weapon, offhand, tint?.join() ?? ''];
    for (const m of this.gearMeshes) { this.meshes.splice(this.meshes.indexOf(m), 1); m.dispose(); }
    this.gearMeshes = [];
    const P = () => new PropBuilder(this.scene);
    const L = this.look;
    const wood: RGB = this.c([0.5, 0.36, 0.22]);
    const bronze: RGB = this.c([0.78, 0.56, 0.28]);
    const steel: RGB = this.c([0.82, 0.84, 0.86]);
    const glow: RGB = tint ? this.c(tint) : bronze;
    const w = P();
    const wl = P();
    let len = 0;
    this.joints.weapon.rotation.set(Math.PI / 2, 0, 0);
    switch (weapon) {
      case 'oar':
        w.cyl(wood, 1.15, 0.045, 0.05, 8, { pos: [0, 0.35, 0], colorVar: 0.12 });
        w.box(this.c([0.56, 0.42, 0.27]), 0.16, 0.42, 0.03, { pos: [0, 1.05, 0], rot: [0, 0, 0.05], jitter: 0.015 });
        len = 1.2; break;
      case 'spear':
        w.cyl(wood, 2.2, 0.04, 0.045, 8, { pos: [0, 0.6, 0] });
        w.cyl(glow, 0.32, 0.0, 0.09, 4, { pos: [0, 1.86, 0] });
        w.cyl(bronze, 0.06, 0.05, 0.05, 8, { pos: [0, 1.68, 0] });
        len = 1.95; break;
      case 'sword':
        w.cyl(this.c([0.3, 0.2, 0.12]), 0.18, 0.038, 0.038, 8, { pos: [0, 0.0, 0] });
        w.sphere(bronze, 0.06, 8, { pos: [0, -0.1, 0] });
        w.box(bronze, 0.24, 0.04, 0.06, { pos: [0, 0.1, 0] });
        w.box(steel, 0.08, 0.74, 0.018, { pos: [0, 0.48, 0] });
        w.box(glow, 0.03, 0.6, 0.022, { pos: [0, 0.46, 0] });
        len = 0.85; break;
      case 'greatsword':
        w.cyl(this.c([0.3, 0.2, 0.12]), 0.34, 0.04, 0.04, 8, { pos: [0, 0.0, 0] });
        w.sphere(bronze, 0.07, 8, { pos: [0, -0.18, 0] });
        w.box(bronze, 0.38, 0.06, 0.08, { pos: [0, 0.18, 0] });
        w.box(steel, 0.16, 1.25, 0.03, { pos: [0, 0.82, 0] });
        w.box(glow, 0.05, 1.05, 0.034, { pos: [0, 0.78, 0] });
        len = 1.45; break;
      case 'daggers':
        for (const b of [w, wl]) {
          b.cyl(this.c([0.3, 0.2, 0.12]), 0.12, 0.03, 0.03, 8, { pos: [0, 0, 0] });
          b.box(bronze, 0.14, 0.03, 0.04, { pos: [0, 0.07, 0] });
          b.cyl(steel, 0.34, 0.0, 0.045, 4, { pos: [0, 0.25, 0], scale: [1, 1, 0.35] });
        }
        len = 0.42; break;
      case 'staff':
        w.cyl(wood, 1.9, 0.04, 0.05, 8, { pos: [0, 0.38, 0], colorVar: 0.08 });
        w.torus(bronze, 0.14, 0.02, 12, { pos: [0, 1.36, 0], rot: [Math.PI / 2, 0, 0] });
        w.ico(tint ? glow : this.c([0.66, 0.42, 1.0]), 0.09, 1, { pos: [0, 1.38, 0] });
        len = 1.38; break;
      case 'orb':
        w.cyl(this.c([0.35, 0.25, 0.16]), 0.36, 0.03, 0.035, 8, { pos: [0, 0.05, 0] });
        w.torus(bronze, 0.12, 0.018, 12, { pos: [0, 0.27, 0] });
        w.sphere(tint ? glow : this.c([0.5, 0.75, 1.0]), 0.18, 12, { pos: [0, 0.32, 0] });
        len = 0.34; break;
      case 'bow':
      case 'starbow': {
        const c = weapon === 'bow' ? (tint ? glow : wood) : this.c(tint ?? [0.95, 0.78, 0.36]);
        const arc = MeshBuilder.CreateTorus('bow', { diameter: 1.2, thickness: 0.045, tessellation: 24 }, this.scene);
        w.add(arc, c, { rot: [0, 0, Math.PI / 2], scale: [1, 1, 0.35], pos: [0, 0, -0.02] });
        w.box(this.c([0.95, 0.92, 0.85]), 0.006, 1.1, 0.006, { pos: [0, 0, 0.15] });
        len = 0.6; break;
      }
      default:
        break;
    }
    this.weaponTip.position.y = len;
    if (weapon === 'bow' || weapon === 'starbow') this.joints.weapon.rotation.set(0, 0, 0);
    const pushGear = (b: PropBuilder, parent: TransformNode, name: string): Mesh | null => {
      if (b.count === 0) return null;
      const mesh = b.build(`${this.root.name}_${name}`, this.material, false);
      mesh.parent = parent;
      mesh.isPickable = false;
      mesh.renderOutline = this.look.material !== 'marble';
      mesh.outlineWidth = 0.012;
      mesh.outlineColor = new Color3(0.12, 0.07, 0.04);
      this.meshes.push(mesh);
      this.gearMeshes.push(mesh);
      return mesh;
    };
    pushGear(w, this.joints.weapon, 'weapon');
    const lh = pushGear(wl, this.joints.handL, 'weaponL');
    if (lh) { lh.position.set(0, -0.03, 0.02); lh.rotation.x = Math.PI / 2; }

    // offhand
    const o = P();
    let parent: TransformNode = this.joints.handL;
    const armor = L.armor ? this.c(L.armor) : null;
    switch (offhand) {
      case 'shield': {
        const sh = tint ? glow : armor ?? bronze;
        o.cyl(sh, 0.06, 0.82, 0.82, 22, { pos: [0.08, -0.14, 0.02], rot: [0, 0, Math.PI / 2] });
        o.torus([sh[0] * 0.8, sh[1] * 0.8, sh[2] * 0.8], 0.8, 0.04, 24, { pos: [0.11, -0.14, 0.02], rot: [0, 0, Math.PI / 2] });
        o.sphere(L.crest ?? [0.7, 0.15, 0.1], 0.18, 10, { pos: [0.12, -0.14, 0.02], scale: [0.4, 1, 1] });
        parent = this.joints.elbowL;
        break;
      }
      case 'quiver':
        o.cyl(tint ? glow : this.c([0.45, 0.3, 0.18]), 0.55, 0.13, 0.1, 10, { pos: [0.08, 0.15, -0.17], rot: [0.15, 0, -0.35] });
        for (let i = 0; i < 4; i++) o.cyl(this.c([0.9, 0.88, 0.82]), 0.14, 0.02, 0.005, 4, { pos: [0.16 + i * 0.02, 0.48, -0.15 - (i % 2) * 0.03], rot: [0.15, 0, -0.35] });
        parent = this.joints.chest;
        break;
      case 'tome':
        o.box(tint ? glow : this.c([0.36, 0.16, 0.4]), 0.2, 0.26, 0.06, { pos: [-0.04, -0.08, 0.08], rot: [0.2, 0.3, 0] });
        o.box(this.c([0.95, 0.9, 0.8]), 0.18, 0.24, 0.045, { pos: [-0.035, -0.08, 0.085], rot: [0.2, 0.3, 0] });
        break;
      case 'runestone':
        o.ico(tint ? glow : this.c([0.2, 0.75, 0.7]), 0.08, 0, { pos: [0, -0.14, 0.12], scale: [1, 1.6, 1] });
        break;
      case 'astrolabe':
        o.torus(tint ? glow : this.c([0.9, 0.72, 0.3]), 0.26, 0.015, 20, { pos: [0, -0.12, 0.14] });
        o.torus(this.c([0.9, 0.72, 0.3]), 0.2, 0.012, 20, { pos: [0, -0.12, 0.14], rot: [Math.PI / 2, 0, 0.6] });
        o.sphere(this.c([1, 0.95, 0.7]), 0.05, 8, { pos: [0, -0.12, 0.14] });
        break;
      default:
        break;
    }
    pushGear(o, parent, 'offhand');
  }
  private gearKey: [string, string, string] = ['', '', ''];
  private gearMeshes: Mesh[] = [];

  /** Brief white hit flash. */
  flash(): void { this.flashT = 0.12; }

  update(dt: number): void {
    if (this.flashT > 0) {
      this.flashT -= dt;
      const k = Math.max(0, this.flashT / 0.12);
      this.material.emissiveColor.set(k * 0.9, k * 0.85, k * 0.75);
    }
  }

  setEnabled(on: boolean): void { this.root.setEnabled(on); }

  dispose(): void {
    this.root.dispose(false, true);
  }
}
