import { Color3, Color4, ParticleSystem, Vector3, type Scene } from '@babylonjs/core';
import { SURFACE_ZONES, type ParticleKind, type ZoneDef } from '../data/zones';
import type { Heightmap } from './Heightmap';
import type { TimeOfDay } from '../core/TimeOfDay';
import { softParticleTexture } from './fx';

interface ParticleLook {
  c1: [number, number, number, number];
  c2: [number, number, number, number];
  size: [number, number];
  life: [number, number];
  rate: number;
  gravity: [number, number, number];
  additive: boolean;
}

const LOOKS: Record<ParticleKind, ParticleLook> = {
  motes: { c1: [1, 0.92, 0.7, 0.7], c2: [1, 0.85, 0.55, 0.5], size: [0.05, 0.12], life: [4, 8], rate: 40, gravity: [0.1, 0.05, 0], additive: true },
  dust: { c1: [0.95, 0.82, 0.6, 0.35], c2: [0.85, 0.7, 0.5, 0.25], size: [0.08, 0.2], life: [4, 7], rate: 50, gravity: [0.6, 0.02, 0.2], additive: false },
  spray: { c1: [0.92, 0.97, 1, 0.45], c2: [0.85, 0.92, 1, 0.3], size: [0.06, 0.16], life: [3, 6], rate: 45, gravity: [0.4, 0.1, 0.3], additive: true },
  leaves: { c1: [0.6, 0.66, 0.3, 0.9], c2: [0.85, 0.7, 0.3, 0.9], size: [0.1, 0.18], life: [5, 9], rate: 25, gravity: [0.5, -0.25, 0.2], additive: false },
  wisps: { c1: [0.5, 1, 0.9, 0.6], c2: [0.35, 0.8, 1, 0.4], size: [0.1, 0.3], life: [4, 8], rate: 30, gravity: [0, 0.15, 0], additive: true },
  embers: { c1: [1, 0.6, 0.2, 1], c2: [1, 0.35, 0.1, 0.8], size: [0.05, 0.14], life: [2, 5], rate: 70, gravity: [0.2, 0.9, 0.1], additive: true },
  snow: { c1: [1, 1, 1, 0.9], c2: [0.9, 0.92, 1, 0.8], size: [0.06, 0.14], life: [5, 8], rate: 80, gravity: [0.4, -1.2, 0.2], additive: false },
  none: { c1: [0, 0, 0, 0], c2: [0, 0, 0, 0], size: [0, 0], life: [1, 1], rate: 0, gravity: [0, 0, 0], additive: false },
};

/**
 * Blends per-zone mood (fog, fill light, grading, particles) with the time of day.
 * The current zone fades in over ~2 s as the player crosses borders.
 */
export class Atmosphere {
  readonly fogColor = new Color3(0.8, 0.8, 0.8);
  fogDensity = 0.0012;
  readonly hemiSky = new Color3();
  readonly hemiGround = new Color3();
  exposure = 1;
  contrast = 1.1;
  saturation = 0;
  readonly tint = new Color3(1, 1, 1);
  currentZone: ZoneDef = SURFACE_ZONES[0];
  private weights: number[] = SURFACE_ZONES.map((_, i) => (i === 0 ? 1 : 0));
  private ps: ParticleSystem;
  private particleKind: ParticleKind = 'none';
  particleScale = 1;
  /** fog multiplier (menu shot uses a thinner fog) */
  fogScale = 1;

  constructor(private scene: Scene, private hm: Heightmap) {
    this.ps = new ParticleSystem('ambient', 600, scene);
    this.ps.particleTexture = softParticleTexture(scene);
    this.ps.minEmitBox = new Vector3(-25, -3, -25);
    this.ps.maxEmitBox = new Vector3(25, 10, 25);
    this.ps.direction1 = new Vector3(-0.3, -0.1, -0.3);
    this.ps.direction2 = new Vector3(0.3, 0.3, 0.3);
    this.ps.minEmitPower = 0.1;
    this.ps.maxEmitPower = 0.4;
    this.ps.emitter = Vector3.Zero();
    this.ps.updateSpeed = 0.016;
    this.ps.start();
    scene.fogMode = 2; // FOGMODE_EXP2
  }

  update(dt: number, focus: Vector3, tod: TimeOfDay, instant = false): void {
    // zone weighting from the focus point
    const target = this.hm.zoneWeights(focus.x, focus.z, []);
    // sharpen so zones read distinctly
    let sum = 0;
    for (let i = 0; i < target.length; i++) { target[i] = Math.pow(target[i], 2.5); sum += target[i]; }
    const k = instant ? 1 : 1 - Math.exp(-dt * 1.2);
    for (let i = 0; i < target.length; i++) this.weights[i] += (target[i] / sum - this.weights[i]) * k;
    this.currentZone = this.hm.zoneAt(focus.x, focus.z);

    let fr = 0, fg = 0, fb = 0, fd = 0, hr = 0, hg = 0, hb = 0, gr = 0, gg = 0, gb = 0, ex = 0, co = 0, sa = 0, tr = 0, tg = 0, tb = 0;
    SURFACE_ZONES.forEach((z, i) => {
      const w = this.weights[i];
      const a = z.atmosphere;
      fr += a.fog[0] * w; fg += a.fog[1] * w; fb += a.fog[2] * w; fd += a.fogDensity * w;
      hr += a.hemiSky[0] * w; hg += a.hemiSky[1] * w; hb += a.hemiSky[2] * w;
      gr += a.hemiGround[0] * w; gg += a.hemiGround[1] * w; gb += a.hemiGround[2] * w;
      ex += a.exposure * w; co += a.contrast * w; sa += a.saturation * w;
      tr += a.tint[0] * w; tg += a.tint[1] * w; tb += a.tint[2] * w;
    });
    // combine with time of day: the zone sets the hue, the sky sets the brightness
    const ft = tod.fogTint;
    const lum = 0.3 * ft.r + 0.59 * ft.g + 0.11 * ft.b;
    const zl = Math.max(0.05, 0.3 * fr + 0.59 * fg + 0.11 * fb);
    const s = lum / zl;
    this.fogColor.set(
      ft.r * 0.45 + fr * s * 0.55,
      ft.g * 0.45 + fg * s * 0.55,
      ft.b * 0.45 + fb * s * 0.55,
    );
    this.fogDensity = fd * this.fogScale * (1 + tod.night * 0.4);
    const n = tod.night;
    this.hemiSky.set(hr * (1 - n) + 0.32 * n, hg * (1 - n) + 0.4 * n, hb * (1 - n) + 0.7 * n);
    this.hemiGround.set(gr * (1 - n) + 0.08 * n, gg * (1 - n) + 0.08 * n, gb * (1 - n) + 0.14 * n);
    this.exposure = ex;
    this.contrast = co;
    this.saturation = sa - n * 15;
    this.tint.set(tr, tg, tb);

    this.scene.fogColor.copyFrom(this.fogColor);
    this.scene.fogDensity = this.fogDensity;

    // ambient particles follow the focus point
    const kind = this.currentZone.atmosphere.particles;
    if (kind !== this.particleKind) this.setParticles(kind);
    (this.ps.emitter as Vector3).copyFrom(focus);
  }

  private setParticles(kind: ParticleKind): void {
    this.particleKind = kind;
    const L = LOOKS[kind];
    const ps = this.ps;
    ps.color1 = new Color4(...L.c1);
    ps.color2 = new Color4(...L.c2);
    ps.colorDead = new Color4(L.c2[0], L.c2[1], L.c2[2], 0);
    ps.minSize = L.size[0];
    ps.maxSize = L.size[1];
    ps.minLifeTime = L.life[0];
    ps.maxLifeTime = L.life[1];
    ps.emitRate = L.rate * this.particleScale;
    ps.gravity = new Vector3(...L.gravity);
    ps.blendMode = L.additive ? ParticleSystem.BLENDMODE_ADD : ParticleSystem.BLENDMODE_STANDARD;
  }

  setParticleScale(s: number): void {
    this.particleScale = s;
    this.ps.emitRate = LOOKS[this.particleKind].rate * s;
  }

  setParticlesVisible(on: boolean): void {
    if (on) this.ps.start(); else this.ps.stop();
  }
}
