import { Color3, StandardMaterial, TransformNode, type Mesh, type Scene } from '@babylonjs/core';
import { PropBuilder } from '../world/meshKit';
import { toonify } from '../core/ToonPlugin';
import type { BeastKind } from '../data/enemies';
import type { RGB } from '../data/zones';
import type { ActionKind } from './CharacterAnimator';

type Part = 'body' | 'head' | 'tail' | 'legFL' | 'legFR' | 'legBL' | 'legBR' | 'legML' | 'legMR' | 'wingL' | 'wingR' | 'jaw' | 'armL' | 'armR';

interface Shape {
  legs: 0 | 2 | 4 | 6 | 8;
  legH: number; bodyLen: number; bodyW: number; bodyH: number; head: number; neck: number;
  tail?: number; wings?: number; fly?: boolean; upright?: boolean; float?: boolean;
}

const SHAPES: Record<BeastKind, Shape> = {
  wolf: { legs: 4, legH: 0.55, bodyLen: 1.1, bodyW: 0.45, bodyH: 0.5, head: 0.42, neck: 0.35, tail: 0.6 },
  fox: { legs: 4, legH: 0.35, bodyLen: 0.75, bodyW: 0.3, bodyH: 0.32, head: 0.34, neck: 0.25, tail: 0.6 },
  boar: { legs: 4, legH: 0.4, bodyLen: 1.1, bodyW: 0.6, bodyH: 0.65, head: 0.5, neck: 0.2, tail: 0.2 },
  goat: { legs: 4, legH: 0.55, bodyLen: 0.85, bodyW: 0.42, bodyH: 0.45, head: 0.36, neck: 0.4, tail: 0.15 },
  stag: { legs: 4, legH: 0.85, bodyLen: 1.2, bodyW: 0.45, bodyH: 0.55, head: 0.36, neck: 0.6, tail: 0.15 },
  lion: { legs: 4, legH: 0.6, bodyLen: 1.35, bodyW: 0.55, bodyH: 0.6, head: 0.55, neck: 0.3, tail: 0.8 },
  bull: { legs: 4, legH: 0.7, bodyLen: 1.4, bodyW: 0.75, bodyH: 0.85, head: 0.6, neck: 0.25, tail: 0.4 },
  pegasus: { legs: 4, legH: 0.9, bodyLen: 1.3, bodyW: 0.5, bodyH: 0.6, head: 0.4, neck: 0.65, tail: 0.6, wings: 1.6 },
  salamander: { legs: 4, legH: 0.2, bodyLen: 1.3, bodyW: 0.42, bodyH: 0.32, head: 0.4, neck: 0.15, tail: 1.1 },
  owl: { legs: 2, legH: 0.2, bodyLen: 0.4, bodyW: 0.45, bodyH: 0.6, head: 0.45, neck: 0.1, wings: 0.8, fly: true, upright: true },
  eagle: { legs: 2, legH: 0.2, bodyLen: 0.6, bodyW: 0.4, bodyH: 0.45, head: 0.32, neck: 0.2, tail: 0.35, wings: 1.4, fly: true },
  serpent: { legs: 0, legH: 0.0, bodyLen: 2.6, bodyW: 0.35, bodyH: 0.35, head: 0.45, neck: 0.6, tail: 1.4 },
  crab: { legs: 6, legH: 0.3, bodyLen: 0.7, bodyW: 0.9, bodyH: 0.35, head: 0.0, neck: 0 },
  spider: { legs: 8, legH: 0.45, bodyLen: 0.9, bodyW: 0.7, bodyH: 0.5, head: 0.4, neck: 0 },
  golem: { legs: 2, legH: 0.8, bodyLen: 0.8, bodyW: 1.1, bodyH: 1.1, head: 0.5, neck: 0.1, upright: true },
  imp: { legs: 2, legH: 0.4, bodyLen: 0.35, bodyW: 0.4, bodyH: 0.45, head: 0.5, neck: 0.05, tail: 0.5, wings: 0.6, upright: true, fly: true },
  sapling: { legs: 2, legH: 0.45, bodyLen: 0.4, bodyW: 0.5, bodyH: 0.7, head: 0.6, neck: 0.05, upright: true },
  elemental: { legs: 0, legH: 0.9, bodyLen: 0.8, bodyW: 0.9, bodyH: 1.0, head: 0.55, neck: 0.1, upright: true, float: true },
};

/**
 * Procedural cartoon beasts: chunky bodies, big heads and googly eyes, built from primitives on a small joint rig
 * and animated procedurally (gallop, flap, slither, scuttle, float). One rig covers all 18 creature kinds.
 */
export class BeastModel {
  readonly root: TransformNode;
  readonly meshes: Mesh[] = [];
  readonly material: StandardMaterial;
  private parts = {} as Record<Part, TransformNode>;
  private shape: Shape;
  private phase = Math.random() * 10;
  private time = Math.random() * 10;
  private flashT = 0;
  private segs: TransformNode[] = [];

  constructor(scene: Scene, readonly kind: BeastKind, color: RGB, accent: RGB = [color[0] * 0.6, color[1] * 0.6, color[2] * 0.6], glow?: RGB, scale = 1, name = 'beast') {
    this.shape = SHAPES[kind];
    this.root = new TransformNode(name, scene);
    this.material = new StandardMaterial(`${name}_mat`, scene);
    this.material.diffuseColor = Color3.White();
    this.material.specularColor = new Color3(0.05, 0.05, 0.05);
    toonify(this.material, 1.25);
    const S = this.shape;
    const P = (n: Part, parent: TransformNode, x: number, y: number, z: number): TransformNode => {
      const t = new TransformNode(`${name}_${n}`, scene);
      t.parent = parent;
      t.position.set(x, y, z);
      this.parts[n] = t;
      return t;
    };
    const body = P('body', this.root, 0, S.legH + S.bodyH * 0.5, 0);
    const head = P('head', body, 0, S.upright ? S.bodyH * 0.55 + S.head * 0.35 : S.bodyH * 0.25 + S.neck * 0.5, S.upright ? 0.05 : S.bodyLen * 0.5 + S.neck * 0.4);
    P('jaw', head, 0, -S.head * 0.2, S.head * 0.25);
    if (S.tail) P('tail', body, 0, S.upright ? -S.bodyH * 0.3 : S.bodyH * 0.1, S.upright ? -S.bodyLen * 0.4 : -S.bodyLen * 0.5);
    const legX = S.bodyW * 0.36, legZ = S.bodyLen * 0.34;
    if (S.legs === 2) { P('legBL', body, -legX, -S.bodyH * 0.4, 0); P('legBR', body, legX, -S.bodyH * 0.4, 0); }
    if (S.legs >= 4) {
      P('legFL', body, -legX, -S.bodyH * 0.35, legZ); P('legFR', body, legX, -S.bodyH * 0.35, legZ);
      P('legBL', body, -legX, -S.bodyH * 0.35, -legZ); P('legBR', body, legX, -S.bodyH * 0.35, -legZ);
    }
    if (S.legs >= 6) { P('legML', body, -legX * 1.05, -S.bodyH * 0.3, 0); P('legMR', body, legX * 1.05, -S.bodyH * 0.3, 0); }
    if (S.wings) { P('wingL', body, -S.bodyW * 0.45, S.bodyH * 0.25, 0.05); P('wingR', body, S.bodyW * 0.45, S.bodyH * 0.25, 0.05); }
    if (kind === 'golem' || kind === 'sapling' || kind === 'elemental' || kind === 'imp') {
      P('armL', body, -S.bodyW * 0.6, S.bodyH * 0.25, 0); P('armR', body, S.bodyW * 0.6, S.bodyH * 0.25, 0);
    }
    this.build(scene, color, accent, glow);
    for (const m of this.meshes) {
      m.renderOutline = true;
      m.outlineWidth = 0.02;
      m.outlineColor = new Color3(0.1, 0.06, 0.04);
      m.isPickable = false;
      m.receiveShadows = true;
    }
    this.root.scaling.setAll(scale);
  }

  private add(part: Part | TransformNode, pb: PropBuilder): void {
    if (pb.count === 0) return;
    const parent = part instanceof TransformNode ? part : this.parts[part];
    if (!parent) return;
    const m = pb.build(`${this.root.name}_p`, this.material, false);
    m.parent = parent;
    this.meshes.push(m);
  }

  private eyes(pb: PropBuilder, x: number, y: number, z: number, size: number, glow?: RGB): void {
    const white: RGB = glow ?? [1, 1, 0.97];
    pb.sphere(white, size, 8, { pos: [x, y, z] });
    pb.sphere(white, size, 8, { pos: [-x, y, z] });
    if (!glow) {
      pb.sphere([0.05, 0.04, 0.04], size * 0.55, 6, { pos: [x * 1.02, y, z + size * 0.32] });
      pb.sphere([0.05, 0.04, 0.04], size * 0.55, 6, { pos: [-x * 1.02, y, z + size * 0.32] });
    }
  }

  private build(scene: Scene, c: RGB, a: RGB, glow?: RGB): void {
    const S = this.shape;
    const k = this.kind;
    const pb = (): PropBuilder => new PropBuilder(scene);
    const light: RGB = [Math.min(1, c[0] * 1.25 + 0.1), Math.min(1, c[1] * 1.25 + 0.1), Math.min(1, c[2] * 1.2 + 0.1)];
    const dark: RGB = [a[0] * 0.7, a[1] * 0.7, a[2] * 0.7];
    // ---------------- body
    const b = pb();
    if (k === 'serpent') {
      // segmented body: each segment its own node so it can slither
      const n = 7;
      let parent: TransformNode = this.parts.body;
      for (let i = 0; i < n; i++) {
        const t = new TransformNode('seg', scene);
        t.parent = parent;
        t.position.set(0, 0, i === 0 ? 0 : -S.bodyLen / n);
        const s = pb();
        const r = S.bodyW * (1 - i * 0.09);
        s.sphere(i % 2 ? c : a, r * 2, 10, { scale: [1, 0.9, 1.35] });
        this.add(t, s);
        this.segs.push(t);
        parent = t;
      }
      this.parts.body.position.y = S.bodyW * 0.8;
      this.parts.head.position.set(0, S.neck * 0.8, S.bodyW);
    } else if (k === 'crab') {
      b.sphere(c, 1, 12, { scale: [S.bodyW, S.bodyH, S.bodyLen] });
      b.sphere(a, 0.2, 8, { pos: [0.16, S.bodyH * 0.6, S.bodyLen * 0.35] });
      b.sphere(a, 0.2, 8, { pos: [-0.16, S.bodyH * 0.6, S.bodyLen * 0.35] });
      this.eyes(b, 0.16, S.bodyH * 0.72, S.bodyLen * 0.38, 0.14);
      // claws
      for (const sx of [-1, 1]) {
        b.sphere(a, 0.34, 8, { pos: [sx * S.bodyW * 0.62, 0, S.bodyLen * 0.55], scale: [1, 0.7, 1.4] });
        b.prism(light, 0.12, 0.08, 0.3, { pos: [sx * S.bodyW * 0.62, 0.06, S.bodyLen * 0.8] });
      }
    } else if (k === 'golem' || k === 'elemental') {
      const rock = k === 'golem';
      b.ico(c, S.bodyW * 0.55, 1, { scale: [1, S.bodyH / S.bodyW, 0.8], jitter: rock ? 0.08 : 0, colorVar: 0.15 });
      if (glow) b.ico(glow, S.bodyW * 0.22, 1, { pos: [0, 0.05, S.bodyLen * 0.32] });
      if (rock) { b.ico(a, 0.28, 0, { pos: [0.35, S.bodyH * 0.45, -0.1] }); b.ico(a, 0.24, 0, { pos: [-0.3, S.bodyH * 0.5, 0.05] }); }
      else for (let i = 0; i < 4; i++) b.ico(a, 0.16, 0, { pos: [Math.cos(i * 1.57) * 0.75, (i % 2) * 0.3, Math.sin(i * 1.57) * 0.75] });
    } else if (k === 'sapling') {
      b.cyl(c, S.bodyH, S.bodyW * 0.7, S.bodyW, 7, { jitter: 0.04, colorVar: 0.2 });
    } else if (S.upright) {
      b.sphere(c, 1, 12, { scale: [S.bodyW, S.bodyH, S.bodyLen + 0.1] });
      b.sphere(light, 1, 10, { pos: [0, -0.02, S.bodyLen * 0.22], scale: [S.bodyW * 0.7, S.bodyH * 0.75, 0.2] });
    } else {
      b.sphere(c, 1, 14, { scale: [S.bodyW, S.bodyH, S.bodyLen] });
      b.sphere(light, 1, 10, { pos: [0, -S.bodyH * 0.18, 0.05], scale: [S.bodyW * 0.8, S.bodyH * 0.6, S.bodyLen * 0.8] });
      if (k === 'lion') b.sphere(a, 1, 12, { pos: [0, S.bodyH * 0.15, S.bodyLen * 0.42], scale: [S.bodyW * 1.35, S.bodyH * 1.35, S.bodyLen * 0.45], jitter: 0.06 });
      if (k === 'boar') b.prism(dark, 0.12, 0.18, S.bodyLen * 0.7, { pos: [0, S.bodyH * 0.5, 0] });
      if (k === 'bull') b.sphere(c, 1, 12, { pos: [0, S.bodyH * 0.2, S.bodyLen * 0.25], scale: [S.bodyW * 1.15, S.bodyH * 1.15, S.bodyLen * 0.6] });
      if (k === 'salamander') for (let i = 0; i < 4; i++) b.prism(glow ?? a, 0.08, 0.14, 0.14, { pos: [0, S.bodyH * 0.5, S.bodyLen * (0.3 - i * 0.2)] });
    }
    this.add('body', b);

    // ---------------- head
    if (S.head > 0) {
      const h = pb();
      const hs = S.head;
      if (k === 'sapling') {
        h.ico([0.32, 0.55, 0.22], hs * 0.95, 1, { scale: [1.2, 1, 1.2], jitter: 0.06, colorVar: 0.2 });
        h.ico([0.4, 0.62, 0.26], hs * 0.6, 1, { pos: [hs * 0.5, hs * 0.3, 0], jitter: 0.05 });
        h.ico([0.28, 0.5, 0.2], hs * 0.6, 1, { pos: [-hs * 0.45, hs * 0.35, -0.1], jitter: 0.05 });
        this.eyes(h, hs * 0.28, -hs * 0.2, hs * 0.7, hs * 0.26, glow ?? [1, 0.95, 0.5]);
      } else if (k === 'golem' || k === 'elemental') {
        h.ico(k === 'golem' ? a : c, hs * 0.55, 1, { jitter: k === 'golem' ? 0.05 : 0 });
        this.eyes(h, hs * 0.2, hs * 0.05, hs * 0.42, hs * 0.18, glow ?? [1, 0.7, 0.3]);
      } else {
        // skull and snout
        h.sphere(c, hs * 1.1, 12, { scale: [1, 0.95, 1.05] });
        const snoutLen = k === 'owl' || k === 'imp' ? 0 : k === 'eagle' ? hs * 0.5 : k === 'serpent' || k === 'salamander' ? hs * 0.75 : hs * 0.7;
        if (snoutLen > 0) {
          const snoutCol: RGB = k === 'eagle' ? [0.95, 0.75, 0.2] : light;
          if (k === 'eagle') h.cyl(snoutCol, snoutLen, 0, hs * 0.35, 6, { pos: [0, -hs * 0.08, hs * 0.55 + snoutLen * 0.3], rot: [Math.PI / 2 + 0.3, 0, 0] });
          else h.sphere(snoutCol, 1, 10, { pos: [0, -hs * 0.16, hs * 0.45], scale: [hs * 0.6, hs * 0.5, snoutLen * 1.2] });
          if (k !== 'eagle') h.sphere([0.08, 0.06, 0.06], hs * 0.18, 6, { pos: [0, -hs * 0.05, hs * 0.45 + snoutLen * 0.58] });
        }
        if (k === 'owl') h.cyl([0.95, 0.75, 0.2], hs * 0.25, 0, hs * 0.18, 5, { pos: [0, -hs * 0.12, hs * 0.55], rot: [Math.PI / 2 + 0.5, 0, 0] });
        this.eyes(h, hs * 0.26, hs * 0.12, hs * 0.38, hs * (k === 'owl' ? 0.42 : 0.3), glow);
        // ears / horns
        if (k === 'wolf' || k === 'fox' || k === 'lion' || k === 'imp') {
          for (const sx of [-1, 1]) h.cyl(k === 'imp' ? dark : c, hs * 0.45, 0, hs * 0.3, 4, { pos: [sx * hs * 0.32, hs * 0.5, -hs * 0.05], rot: [0, 0, -sx * 0.35] });
        }
        if (k === 'goat' || k === 'bull' || k === 'imp') {
          for (const sx of [-1, 1]) h.torus([0.9, 0.85, 0.7], hs * 0.55, hs * 0.1, 10, { pos: [sx * hs * 0.4, hs * 0.38, -hs * 0.05], rot: [0, Math.PI / 2, sx * 0.9], scale: [1, 1, 0.6] });
        }
        if (k === 'stag') {
          for (const sx of [-1, 1]) {
            h.cyl([0.85, 0.75, 0.55], hs * 1.4, 0.03, 0.06, 5, { pos: [sx * hs * 0.4, hs * 0.95, -hs * 0.05], rot: [0, 0, -sx * 0.4] });
            h.cyl([0.85, 0.75, 0.55], hs * 0.7, 0.02, 0.05, 5, { pos: [sx * hs * 0.65, hs * 1.15, hs * 0.1], rot: [0.4, 0, -sx * 1.0] });
          }
        }
        if (k === 'boar') for (const sx of [-1, 1]) h.cyl([0.98, 0.95, 0.85], hs * 0.45, 0.02, 0.07, 5, { pos: [sx * hs * 0.25, -hs * 0.15, hs * 0.85], rot: [-0.8, 0, sx * 0.3] });
        if (k === 'pegasus' || k === 'stag' || k === 'goat') h.sphere(a, 1, 8, { pos: [0, hs * 0.45, -hs * 0.35], scale: [hs * 0.25, hs * 0.5, hs * 0.6] });
        if (k === 'spider') for (let i = 0; i < 2; i++) for (const sx of [-1, 1]) h.sphere(glow ?? [0.9, 0.15, 0.1], hs * 0.15, 6, { pos: [sx * hs * (0.12 + i * 0.18), hs * (0.3 - i * 0.05), hs * 0.42] });
      }
      this.add('head', h);
    }

    // ---------------- tail
    if (S.tail && this.parts.tail) {
      const t = pb();
      if (k === 'fox' || k === 'wolf') t.sphere(k === 'fox' ? c : a, 1, 10, { pos: [0, 0.1, -S.tail * 0.45], rot: [-0.5, 0, 0], scale: [0.26, 0.26, S.tail] });
      else if (k === 'lion' || k === 'bull') { t.cyl(c, S.tail, 0.04, 0.06, 5, { pos: [0, -S.tail * 0.3, -S.tail * 0.35], rot: [-0.9, 0, 0] }); t.sphere(a, 0.18, 6, { pos: [0, -S.tail * 0.6, -S.tail * 0.72] }); }
      else if (k === 'pegasus') t.sphere([0.98, 0.98, 1], 1, 8, { pos: [0, -0.1, -S.tail * 0.4], rot: [-0.7, 0, 0], scale: [0.2, 0.2, S.tail] });
      else if (k === 'eagle') t.box(a, 0.4, 0.05, S.tail, { pos: [0, 0, -S.tail * 0.4] });
      else t.cyl(k === 'serpent' ? a : c, S.tail, 0.02, S.bodyW * 0.8, 6, { pos: [0, 0, -S.tail * 0.45], rot: [Math.PI / 2, 0, 0] });
      this.add(k === 'serpent' ? this.segs[this.segs.length - 1] : 'tail', t);
    }

    // ---------------- legs
    const legParts: Part[] = ['legFL', 'legFR', 'legBL', 'legBR', 'legML', 'legMR'];
    for (const lp of legParts) {
      if (!this.parts[lp]) continue;
      const l = pb();
      if (k === 'crab' || k === 'spider') {
        const side = lp.endsWith('L') ? -1 : 1;
        l.cyl(dark, S.legH * 1.6, 0.04, 0.07, 5, { pos: [side * S.legH * 0.55, S.legH * 0.15, 0], rot: [0, 0, side * 1.1] });
        l.cyl(dark, S.legH * 1.2, 0.03, 0.05, 5, { pos: [side * S.legH * 1.15, -S.legH * 0.3, 0], rot: [0, 0, side * -0.35] });
      } else if (S.upright) {
        l.cyl(k === 'sapling' ? [0.4, 0.28, 0.16] : a, S.legH, S.bodyW * 0.28, S.bodyW * 0.32, 7, { pos: [0, -S.legH * 0.5, 0] });
        l.sphere(dark, 1, 8, { pos: [0, -S.legH, 0.06], scale: [S.bodyW * 0.36, S.bodyW * 0.2, S.bodyW * 0.48] });
      } else {
        const th = Math.max(0.09, S.bodyW * 0.24);
        l.cyl(c, S.legH, th * 0.8, th, 7, { pos: [0, -S.legH * 0.5, 0] });
        l.sphere(k === 'pegasus' || k === 'goat' || k === 'stag' || k === 'bull' || k === 'boar' ? [0.22, 0.17, 0.14] : light, 1, 7, { pos: [0, -S.legH, 0.03], scale: [th * 1.1, th * 0.6, th * 1.4] });
      }
      this.add(lp, l);
    }
    // ---------------- wings
    if (S.wings) {
      for (const w of ['wingL', 'wingR'] as Part[]) {
        const side = w === 'wingL' ? -1 : 1;
        const wb = pb();
        const col: RGB = k === 'pegasus' ? [0.98, 0.98, 1] : k === 'imp' ? dark : a;
        wb.box(col, S.wings, 0.05, S.wings * 0.45, { pos: [side * S.wings * 0.5, 0, -0.05] });
        wb.box(light, S.wings * 0.6, 0.06, S.wings * 0.3, { pos: [side * S.wings * 0.75, 0, -S.wings * 0.25] });
        this.add(w, wb);
      }
    }
    // ---------------- arms
    for (const ar of ['armL', 'armR'] as Part[]) {
      if (!this.parts[ar]) continue;
      const side = ar === 'armL' ? -1 : 1;
      const abld = pb();
      if (k === 'golem') { abld.ico(a, 0.32, 1, { pos: [side * 0.12, -0.35, 0], jitter: 0.05 }); abld.ico(c, 0.4, 1, { pos: [side * 0.15, -0.85, 0.05], jitter: 0.06 }); }
      else if (k === 'sapling') abld.cyl([0.42, 0.3, 0.18], 0.7, 0.04, 0.09, 5, { pos: [side * 0.2, -0.25, 0], rot: [0, 0, side * 0.8] });
      else if (k === 'elemental') abld.ico(a, 0.28, 1, { pos: [side * 0.25, -0.2, 0.1] });
      else abld.cyl(c, 0.4, 0.06, 0.08, 6, { pos: [0, -0.2, 0] });
      this.add(ar, abld);
    }
  }

  flash(): void { this.flashT = 0.12; }
  setEnabled(on: boolean): void { this.root.setEnabled(on); }
  dispose(): void { this.root.dispose(false, true); }

  get flies(): boolean { return !!this.shape.fly; }
  /** height of the hit centre (for nameplates and aim) */
  get height(): number { return (this.shape.legH + this.shape.bodyH + (this.shape.upright ? this.shape.head : 0)) * this.root.scaling.y; }

  /** Procedural animation. `speed` m/s, action and its 0..1 progress, `air` for fliers. */
  animate(dt: number, speed: number, action: ActionKind, t: number, air = 0): void {
    this.time += dt;
    const S = this.shape;
    const p = this.parts;
    const sc = this.root.scaling.y;
    this.phase += dt * (2 + speed * (S.legs === 2 ? 3.2 : 2.4) / Math.max(0.5, sc));
    const gait = Math.min(1, speed / 3);
    const sw = Math.sin(this.phase);
    const cw = Math.cos(this.phase);
    const swing = 0.6 * gait;
    // legs
    if (p.legFL) p.legFL.rotation.x = sw * swing;
    if (p.legBR) p.legBR.rotation.x = sw * swing;
    if (p.legFR) p.legFR.rotation.x = -sw * swing;
    if (p.legBL) p.legBL.rotation.x = (S.legs === 2 ? sw : -sw) * swing * (S.legs === 2 ? 1 : 1);
    if (S.legs === 2 && p.legBR) p.legBR.rotation.x = -sw * swing;
    if (p.legML) p.legML.rotation.x = -sw * swing;
    if (p.legMR) p.legMR.rotation.x = sw * swing;
    if (S.legs >= 6) for (const lp of ['legFL', 'legFR', 'legBL', 'legBR', 'legML', 'legMR'] as Part[]) if (p[lp]) p[lp].rotation.y = p[lp].rotation.x * 0.8;
    // body bob
    const baseY = S.legH + S.bodyH * 0.5 + (S.float ? 0.25 + Math.sin(this.time * 2) * 0.15 : 0) + air;
    p.body.position.y = baseY + Math.abs(sw) * 0.06 * gait * (S.legs === 2 ? 1.4 : 1) + Math.sin(this.time * 2.2) * 0.015;
    p.body.rotation.x = 0;
    p.body.rotation.z = S.legs === 2 ? sw * 0.06 * gait : 0;
    if (p.head) { p.head.rotation.x = Math.sin(this.phase * 2) * 0.05 * gait + Math.sin(this.time * 1.3) * 0.04; p.head.rotation.y = Math.sin(this.time * 0.7) * 0.12 * (1 - gait); }
    if (p.jaw) p.jaw.rotation.x = 0;
    if (p.tail) { p.tail.rotation.y = Math.sin(this.time * 4) * 0.25; p.tail.rotation.x = -0.1; }
    if (p.wingL) {
      const flap = S.fly || air > 0.2 ? Math.sin(this.time * (S.fly ? 9 : 7)) * 0.7 : 0.15 + Math.sin(this.time * 1.5) * 0.05;
      p.wingL.rotation.z = flap; p.wingR.rotation.z = -flap;
    }
    if (p.armL) { p.armL.rotation.x = -sw * swing * 0.8; p.armR.rotation.x = sw * swing * 0.8; }
    // serpent slither
    if (this.segs.length) {
      for (let i = 1; i < this.segs.length; i++) this.segs[i].rotation.y = Math.sin(this.time * 4 - i * 0.8) * (0.2 + gait * 0.25);
      p.head.rotation.y = Math.sin(this.time * 4 + 0.8) * 0.2;
    }
    // actions
    const atk = action === 'attack1' || action === 'attack2' || action === 'attack3' || action === 'thrust' || action === 'heavy' || action === 'slam' || action === 'throw';
    if (atk) {
      const wind = t < 0.45 ? t / 0.45 : 0;
      const strike = t >= 0.45 ? Math.max(0, 1 - (t - 0.45) / 0.4) : 0;
      if (S.upright) {
        p.body.rotation.x = -wind * 0.3 + strike * 0.45;
        if (p.armR) { p.armR.rotation.x = -wind * 2.2 + strike * 1.2; p.armL.rotation.x = (action === 'slam' || action === 'heavy') ? -wind * 2.2 + strike * 1.2 : 0; }
      } else {
        p.body.rotation.x = wind * -0.25 + strike * 0.2;
        p.body.position.z = strike * 0.35 - wind * 0.15;
        if (p.head) p.head.rotation.x = -wind * 0.4 + strike * 0.5;
        if (p.jaw) p.jaw.rotation.x = strike * 0.6;
        if (p.legFL) { p.legFL.rotation.x = -wind * 0.6 - strike * 0.6; p.legFR.rotation.x = -wind * 0.6 - strike * 0.6; }
      }
      if (this.segs.length) { p.body.position.y += strike * 0.6 + wind * 0.4; p.head.rotation.x = -wind * 0.6 + strike * 0.7; }
    } else p.body.position.z = 0;
    if (action === 'cast' || action === 'channel' || action === 'shoot') {
      p.body.rotation.x = -0.2 * Math.sin(t * Math.PI);
      if (p.head) p.head.rotation.x = -0.3 * Math.sin(t * Math.PI);
      if (p.armL) { p.armL.rotation.x = -1.6 * Math.sin(t * Math.PI); p.armR.rotation.x = -1.6 * Math.sin(t * Math.PI); }
      if (p.wingL) { p.wingL.rotation.z = 1.0 * Math.sin(t * Math.PI * 3); p.wingR.rotation.z = -p.wingL.rotation.z; }
    }
    if (action === 'hit' || action === 'stagger') {
      p.body.rotation.x = -0.3 * Math.sin(Math.min(1, t) * Math.PI);
      if (action === 'stagger') p.body.rotation.z = Math.sin(this.time * 8) * 0.12;
    }
    if (action === 'dead') {
      const k = Math.min(1, t);
      p.body.rotation.z = k * 1.45;
      p.body.position.y = baseY * (1 - k * 0.55);
      if (p.wingL) { p.wingL.rotation.z = 0.2; p.wingR.rotation.z = -0.2; }
    }
    void cw;
    if (this.flashT > 0) {
      this.flashT -= dt;
      const f = Math.max(0, this.flashT / 0.12);
      this.material.emissiveColor.set(f * 0.9, f * 0.85, f * 0.75);
    }
  }
}
