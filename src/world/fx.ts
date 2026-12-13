import {
  Color4, DynamicTexture, ParticleSystem, Vector3, type Scene, type Texture, type AbstractMesh,
} from '@babylonjs/core';

let softTex: Texture | null = null;
/** Procedural soft round particle sprite (no external files). */
export function softParticleTexture(scene: Scene): Texture {
  if (softTex && softTex.getScene() === scene) return softTex;
  const size = 64;
  const dt = new DynamicTexture('softParticle', { width: size, height: size }, scene, false);
  const ctx = dt.getContext() as CanvasRenderingContext2D;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.65)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  dt.update();
  dt.hasAlpha = true;
  softTex = dt;
  return dt;
}

/** Stylised brazier / altar flame. */
export function createFlame(scene: Scene, emitter: Vector3 | AbstractMesh, color: [number, number, number], scale = 1, rate = 60): ParticleSystem {
  const ps = new ParticleSystem('flame', 160, scene);
  ps.particleTexture = softParticleTexture(scene);
  ps.emitter = emitter;
  ps.minEmitBox = new Vector3(-0.18 * scale, 0, -0.18 * scale);
  ps.maxEmitBox = new Vector3(0.18 * scale, 0.1, 0.18 * scale);
  ps.color1 = new Color4(Math.min(1, color[0] * 1.3), Math.min(1, color[1] * 1.3), Math.min(1, color[2] * 1.3), 1);
  ps.color2 = new Color4(color[0], color[1], color[2], 0.9);
  ps.colorDead = new Color4(color[0] * 0.3, color[1] * 0.2, color[2] * 0.2, 0);
  ps.minSize = 0.25 * scale;
  ps.maxSize = 0.6 * scale;
  ps.minLifeTime = 0.35;
  ps.maxLifeTime = 0.8;
  ps.emitRate = rate;
  ps.blendMode = ParticleSystem.BLENDMODE_ADD;
  ps.gravity = new Vector3(0, 2.2 * scale, 0);
  ps.direction1 = new Vector3(-0.2, 1, -0.2);
  ps.direction2 = new Vector3(0.2, 1.4, 0.2);
  ps.minEmitPower = 0.4 * scale;
  ps.maxEmitPower = 1.0 * scale;
  ps.updateSpeed = 0.016;
  ps.addSizeGradient(0, 0.6);
  ps.addSizeGradient(0.4, 1);
  ps.addSizeGradient(1, 0.1);
  ps.start();
  return ps;
}

/** Thick slow smoke plume (volcano). */
export function createSmoke(scene: Scene, pos: Vector3, scale = 1): ParticleSystem {
  const ps = new ParticleSystem('smoke', 220, scene);
  ps.particleTexture = softParticleTexture(scene);
  ps.emitter = pos;
  ps.minEmitBox = new Vector3(-20 * scale, 0, -20 * scale);
  ps.maxEmitBox = new Vector3(20 * scale, 5, 20 * scale);
  ps.color1 = new Color4(0.35, 0.3, 0.3, 0.45);
  ps.color2 = new Color4(0.25, 0.22, 0.22, 0.35);
  ps.colorDead = new Color4(0.3, 0.3, 0.32, 0);
  ps.minSize = 25 * scale;
  ps.maxSize = 60 * scale;
  ps.minLifeTime = 14;
  ps.maxLifeTime = 24;
  ps.emitRate = 9;
  ps.blendMode = ParticleSystem.BLENDMODE_STANDARD;
  ps.gravity = new Vector3(1.0, 2.4, 0.4);
  ps.direction1 = new Vector3(-0.3, 1, -0.3);
  ps.direction2 = new Vector3(0.3, 1, 0.3);
  ps.minEmitPower = 2;
  ps.maxEmitPower = 5;
  ps.addSizeGradient(0, 0.4);
  ps.addSizeGradient(1, 1.6);
  ps.preWarmCycles = 300;
  ps.preWarmStepOffset = 5;
  ps.start();
  return ps;
}
