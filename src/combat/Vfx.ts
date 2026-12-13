import {
  Color3, Color4, Constants, Mesh, MeshBuilder, ParticleSystem, StandardMaterial, TransformNode, Vector3, type Scene,
} from '@babylonjs/core';
import { softParticleTexture } from '../world/fx';
import type { FxVisual } from '../data/types';

type RGB = [number, number, number];

interface Timed { mesh: TransformNode; t: number; life: number; update?: (k: number, dt: number) => void; dispose?: () => void }
interface PoolPS { ps: ParticleSystem; busyUntil: number; pos: Vector3 }

/** Colours for every effect visual (cartoon-bright; values >1 bloom). */
export const VISUAL_COLOR: Record<FxVisual, RGB> = {
  slash: [1, 0.95, 0.85], arrow: [0.95, 0.9, 0.8], bolt: [0.8, 0.55, 1.3], knife: [0.9, 0.92, 1], star: [1.4, 1.15, 0.55], orb: [0.6, 0.85, 1.4],
  rune: [0.3, 1.4, 1.2], fire: [1.5, 0.6, 0.15], ice: [0.6, 1.1, 1.5], storm: [0.8, 1.0, 1.6], void: [0.75, 0.35, 1.3], holy: [1.5, 1.35, 0.8],
  poison: [0.6, 1.3, 0.3], water: [0.35, 0.9, 1.4], shadow: [0.45, 0.4, 0.7], earth: [0.9, 0.7, 0.45], wind: [0.85, 1, 0.95], blood: [1.3, 0.2, 0.2],
};

/** Visual effects: pooled particle bursts, swing arcs, telegraphs, projectile meshes, beams, domes. All procedural. */
export class Vfx {
  private pool: PoolPS[] = [];
  private timed: Timed[] = [];
  private mats = new Map<string, StandardMaterial>();
  private time = 0;
  /** global intensity (graphics preset particles scale) */
  particleScale = 1;

  constructor(private scene: Scene) {
    const tex = softParticleTexture(scene);
    for (let i = 0; i < 28; i++) {
      const pos = new Vector3(0, -999, 0);
      const ps = new ParticleSystem(`vfx${i}`, 140, scene);
      ps.particleTexture = tex;
      ps.emitter = pos;
      ps.blendMode = ParticleSystem.BLENDMODE_ADD;
      ps.emitRate = 0;
      ps.manualEmitCount = 0;
      ps.minEmitBox = new Vector3(-0.1, -0.1, -0.1);
      ps.maxEmitBox = new Vector3(0.1, 0.1, 0.1);
      ps.updateSpeed = 0.016;
      ps.addSizeGradient(0, 1);
      ps.addSizeGradient(1, 0.15);
      ps.start();
      this.pool.push({ ps, busyUntil: 0, pos });
    }
  }

  mat(color: RGB, alpha = 1, add = true): StandardMaterial {
    const key = `${color.map((c) => c.toFixed(2)).join(',')}|${alpha}|${add}`;
    let m = this.mats.get(key);
    if (!m) {
      m = new StandardMaterial(`vfxm_${this.mats.size}`, this.scene);
      m.disableLighting = true;
      m.emissiveColor = new Color3(color[0], color[1], color[2]);
      m.diffuseColor = Color3.Black();
      m.specularColor = Color3.Black();
      m.alpha = alpha;
      m.backFaceCulling = false;
      if (add) m.alphaMode = Constants.ALPHA_ADD;
      m.disableDepthWrite = alpha < 1 || add;
      this.mats.set(key, m);
    }
    return m;
  }

  /** Fading copy of a material (each timed mesh needs its own alpha). */
  private fadeMat(color: RGB, alpha: number, add = true): StandardMaterial {
    const m = this.mat(color, alpha, add).clone(`vfxf_${Math.random().toString(36).slice(2, 7)}`);
    return m;
  }

  burst(pos: Vector3, color: RGB, count = 20, o: { speed?: number; size?: number; life?: number; gravity?: number; up?: number; box?: number } = {}): void {
    const n = Math.round(count * this.particleScale);
    if (n <= 0) return;
    const now = this.time;
    let slot = this.pool.find((p) => p.busyUntil <= now);
    if (!slot) slot = this.pool.reduce((a, b) => (a.busyUntil < b.busyUntil ? a : b));
    const life = o.life ?? 0.5;
    slot.busyUntil = now + life + 0.15;
    const ps = slot.ps;
    slot.pos.copyFrom(pos);
    const s = o.speed ?? 4;
    const up = o.up ?? 0.5;
    ps.direction1.set(-1, -0.2 + up, -1);
    ps.direction2.set(1, 1 + up, 1);
    const b = o.box ?? 0.15;
    ps.minEmitBox.set(-b, -b * 0.5, -b);
    ps.maxEmitBox.set(b, b * 0.5, b);
    ps.minEmitPower = s * 0.5;
    ps.maxEmitPower = s;
    ps.minLifeTime = life * 0.6;
    ps.maxLifeTime = life;
    const sz = o.size ?? 0.35;
    ps.minSize = sz * 0.6;
    ps.maxSize = sz * 1.3;
    ps.gravity.set(0, o.gravity ?? -6, 0);
    ps.color1 = new Color4(Math.min(1, color[0]), Math.min(1, color[1]), Math.min(1, color[2]), 1);
    ps.color2 = new Color4(Math.min(1, color[0] * 0.8 + 0.2), Math.min(1, color[1] * 0.8 + 0.2), Math.min(1, color[2] * 0.8 + 0.2), 0.9);
    ps.colorDead = new Color4(color[0] * 0.3, color[1] * 0.3, color[2] * 0.3, 0);
    ps.manualEmitCount = n;
  }

  /** Bright cartoon swing arc in front of an actor. */
  slash(origin: Vector3, yaw: number, range: number, arcDeg: number, color: RGB, tilt = 0, life = 0.22): void {
    const arc = Math.min(Math.PI * 1.9, (arcDeg * Math.PI) / 180 * 1.15);
    const seg = 14;
    const inner: Vector3[] = [], outer: Vector3[] = [];
    for (let i = 0; i <= seg; i++) {
      const a = -arc / 2 + (arc * i) / seg;
      const r0 = range * 0.35, r1 = range * (0.95 + 0.1 * Math.sin((i / seg) * Math.PI));
      const h = tilt * (i / seg - 0.5);
      inner.push(new Vector3(Math.sin(a) * r0, h, Math.cos(a) * r0));
      outer.push(new Vector3(Math.sin(a) * r1, h * 1.4, Math.cos(a) * r1));
    }
    const m = MeshBuilder.CreateRibbon('slash', { pathArray: [inner, outer], sideOrientation: Mesh.DOUBLESIDE }, this.scene);
    m.position.copyFrom(origin);
    m.rotation.y = yaw;
    m.isPickable = false;
    const mat = this.fadeMat(color, 0.85);
    m.material = mat;
    this.timed.push({ mesh: m, t: 0, life, update: (k) => { mat.alpha = 0.85 * (1 - k); m.scaling.setAll(0.9 + 0.25 * k); }, dispose: () => mat.dispose() });
  }

  /** Expanding ring (impacts, AoE detonations). */
  ring(pos: Vector3, radius: number, color: RGB, life = 0.45, thick = 0.25): void {
    const m = MeshBuilder.CreateTorus('ring', { diameter: 2, thickness: thick, tessellation: 36 }, this.scene);
    m.position.copyFrom(pos);
    m.isPickable = false;
    const mat = this.fadeMat(color, 0.9);
    m.material = mat;
    this.timed.push({ mesh: m, t: 0, life, update: (k) => { const s = radius * (0.25 + 0.75 * Math.sqrt(k)); m.scaling.set(s, 1 + k, s); mat.alpha = 0.9 * (1 - k); }, dispose: () => mat.dispose() });
  }

  /** Ground warning: an outline plus a fill that grows until the hit lands. */
  telegraph(pos: Vector3, radius: number, delay: number, color: RGB = [1.2, 0.25, 0.12]): void {
    const root = new TransformNode('tele', this.scene);
    root.position.copyFrom(pos);
    root.position.y += 0.12;
    const edge = MeshBuilder.CreateTorus('teleEdge', { diameter: radius * 2, thickness: Math.max(0.12, radius * 0.04), tessellation: 40 }, this.scene);
    edge.parent = root;
    edge.scaling.y = 0.1;
    const fill = MeshBuilder.CreateDisc('teleFill', { radius, tessellation: 40 }, this.scene);
    fill.parent = root;
    fill.rotation.x = Math.PI / 2;
    const em = this.fadeMat(color, 0.9);
    const fm = this.fadeMat(color, 0.28);
    edge.material = em;
    fill.material = fm;
    edge.isPickable = fill.isPickable = false;
    this.timed.push({
      mesh: root, t: 0, life: Math.max(0.05, delay),
      update: (k) => { fill.scaling.setAll(Math.max(0.02, k)); fm.alpha = 0.18 + 0.25 * k; em.alpha = 0.5 + 0.5 * Math.abs(Math.sin(k * 20)); },
      dispose: () => { em.dispose(); fm.dispose(); },
    });
  }

  /** Line telegraph for charges. */
  lane(pos: Vector3, yaw: number, length: number, width: number, delay: number): void {
    const m = MeshBuilder.CreateGround('lane', { width, height: length }, this.scene);
    m.position.set(pos.x + Math.sin(yaw) * length / 2, pos.y + 0.15, pos.z + Math.cos(yaw) * length / 2);
    m.rotation.y = yaw;
    const mat = this.fadeMat([1.2, 0.25, 0.12], 0.3);
    m.material = mat;
    m.isPickable = false;
    this.timed.push({ mesh: m, t: 0, life: delay, update: (k) => { mat.alpha = 0.2 + 0.3 * k; }, dispose: () => mat.dispose() });
  }

  /** Jagged lightning / chain beam between two points. */
  beam(a: Vector3, b: Vector3, color: RGB, life = 0.25, jag = 0.6): void {
    const pts: Vector3[] = [];
    const n = Math.max(3, Math.round(Vector3.Distance(a, b) / 1.5));
    for (let i = 0; i <= n; i++) {
      const p = Vector3.Lerp(a, b, i / n);
      if (i > 0 && i < n) p.addInPlace(new Vector3((Math.random() - 0.5) * jag, (Math.random() - 0.5) * jag, (Math.random() - 0.5) * jag));
      pts.push(p);
    }
    const m = MeshBuilder.CreateTube('beam', { path: pts, radius: 0.08, tessellation: 5 }, this.scene);
    const mat = this.fadeMat(color, 1);
    m.material = mat;
    m.isPickable = false;
    this.timed.push({ mesh: m, t: 0, life, update: (k) => { mat.alpha = 1 - k; }, dispose: () => mat.dispose() });
  }

  /** Translucent dome (barriers, shields, sanctuaries). */
  dome(pos: Vector3, radius: number, color: RGB, duration: number): TransformNode {
    const m = MeshBuilder.CreateSphere('dome', { diameter: radius * 2, segments: 24, slice: 0.5 }, this.scene);
    m.position.copyFrom(pos);
    const mat = this.fadeMat(color, 0.22);
    m.material = mat;
    m.isPickable = false;
    this.timed.push({ mesh: m, t: 0, life: duration, update: (k) => { mat.alpha = 0.22 * (k < 0.1 ? k / 0.1 : k > 0.9 ? (1 - k) / 0.1 : 1) + 0.04 * Math.sin(this.time * 6); }, dispose: () => mat.dispose() });
    return m;
  }

  /** Bubble that follows a node (shield). */
  bubble(follow: () => Vector3, radius: number, color: RGB, duration: number): void {
    const m = MeshBuilder.CreateSphere('bubble', { diameter: radius * 2, segments: 16 }, this.scene);
    const mat = this.fadeMat(color, 0.25);
    m.material = mat;
    m.isPickable = false;
    this.timed.push({ mesh: m, t: 0, life: duration, update: (k) => { m.position.copyFrom(follow()); mat.alpha = 0.25 * (1 - k * k); }, dispose: () => mat.dispose() });
  }

  /** Glowing glyph on the ground (traps, zones). */
  glyph(pos: Vector3, radius: number, color: RGB, duration: number, spin = 1): TransformNode {
    const root = new TransformNode('glyph', this.scene);
    root.position.copyFrom(pos);
    root.position.y += 0.1;
    const o = MeshBuilder.CreateTorus('g1', { diameter: radius * 2, thickness: 0.1, tessellation: 32 }, this.scene);
    const i = MeshBuilder.CreateTorus('g2', { diameter: radius * 1.3, thickness: 0.08, tessellation: 6 }, this.scene);
    const mat = this.fadeMat(color, 0.8);
    for (const m of [o, i]) { m.parent = root; m.material = mat; m.isPickable = false; m.scaling.y = 0.2; }
    this.timed.push({ mesh: root, t: 0, life: duration, update: (k, dt) => { root.rotation.y += dt * spin; mat.alpha = 0.8 * (k > 0.85 ? (1 - k) / 0.15 : 1); }, dispose: () => mat.dispose() });
    return root;
  }

  /** Area effect with continuous particles for its duration (firestorm, blizzard, whirlpool). */
  zone(pos: Vector3, radius: number, color: RGB, duration: number): void {
    const g = this.glyph(pos, radius, color, duration, 0.4);
    const steps = Math.ceil(duration / 0.25);
    for (let i = 0; i < steps; i++) {
      setTimeout(() => {
        const p = pos.add(new Vector3((Math.random() - 0.5) * radius * 1.4, 0.3, (Math.random() - 0.5) * radius * 1.4));
        this.burst(p, color, 10, { speed: 2, up: 1.2, gravity: 2, life: 0.8, size: 0.6, box: radius * 0.3 });
      }, i * 250);
    }
    void g;
  }

  /** Mesh for a projectile; CombatWorld moves it and calls `impact` when done. */
  projectile(visual: FxVisual, color: RGB, size = 1): Mesh {
    let m: Mesh;
    switch (visual) {
      case 'arrow':
      case 'knife': {
        m = MeshBuilder.CreateCylinder('arrow', { height: visual === 'arrow' ? 0.9 : 0.45, diameterTop: 0, diameterBottom: 0.09, tessellation: 5 }, this.scene);
        m.rotation.x = Math.PI / 2;
        m.bakeCurrentTransformIntoVertices();
        m.material = this.mat(visual === 'arrow' ? [1.1, 1.0, 0.85] : [1.2, 1.2, 1.3], 1, false);
        break;
      }
      default: {
        m = MeshBuilder.CreateSphere('bolt', { diameter: 0.45, segments: 8 }, this.scene);
        m.material = this.mat(color, 1, false);
        const halo = MeshBuilder.CreateSphere('halo', { diameter: 0.9, segments: 8 }, this.scene);
        halo.parent = m;
        halo.material = this.mat(color, 0.35);
        halo.isPickable = false;
      }
    }
    m.scaling.setAll(size);
    m.isPickable = false;
    return m;
  }

  /** Short-lived trail puff behind projectiles. */
  trail(pos: Vector3, color: RGB, size = 0.25): void {
    if (Math.random() > 0.5 * this.particleScale) return;
    this.burst(pos, color, 2, { speed: 0.3, life: 0.35, size, gravity: 0, up: 0, box: 0.05 });
  }

  /** Big splash for heavy impacts / boss slams. */
  impact(pos: Vector3, radius: number, visual: FxVisual): void {
    const c = VISUAL_COLOR[visual];
    this.ring(pos.add(new Vector3(0, 0.2, 0)), radius, c, 0.5, Math.max(0.2, radius * 0.06));
    this.burst(pos.add(new Vector3(0, 0.4, 0)), c, Math.round(16 + radius * 5), { speed: 3 + radius * 1.2, life: 0.7, size: 0.5 + radius * 0.06, box: radius * 0.4, up: 0.8 });
    if (visual === 'earth') this.burst(pos, [0.55, 0.45, 0.32], 14, { speed: 5, life: 0.9, size: 0.6, gravity: -12, up: 1.2, box: radius * 0.3 });
  }

  update(dt: number): void {
    this.time += dt;
    for (let i = this.timed.length - 1; i >= 0; i--) {
      const t = this.timed[i];
      t.t += dt;
      const k = Math.min(1, t.t / t.life);
      t.update?.(k, dt);
      if (t.t >= t.life) {
        t.dispose?.();
        t.mesh.dispose(false, false);
        this.timed.splice(i, 1);
      }
    }
  }
}
