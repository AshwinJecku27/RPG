import { Color3, Vector3, type Scene, type Mesh, type ParticleSystem } from '@babylonjs/core';
import { Heightmap } from './Heightmap';
import { buildTerrain } from './Terrain';
import { Sky } from './Sky';
import { Ocean } from './Ocean';
import { Vegetation } from './Vegetation';
import { Atmosphere } from './Atmosphere';
import { buildAgora, type BuiltSet } from './Agora';
import { buildShore, buildShrine, buildLandmarks } from './Sets';
import { vertexColorMaterial } from './meshKit';
import type { TimeOfDay } from '../core/TimeOfDay';
import type { Renderer } from '../core/Renderer';
import type { Targetable } from '../entities/Targets';
import { ToonPlugin } from '../core/ToonPlugin';

const nextFrame = (): Promise<void> => new Promise((r) => requestAnimationFrame(() => r()));

/** Builds and updates the whole island. */
export class World {
  hm!: Heightmap;
  terrain!: Mesh;
  sky!: Sky;
  ocean!: Ocean;
  vegetation!: Vegetation;
  atmosphere!: Atmosphere;
  sets: BuiltSet[] = [];
  targets: Targetable[] = [];
  flames: ParticleSystem[] = [];
  spawn = new Vector3(0, 30, 0);
  spawnYaw = 0;
  private time = 0;
  private skyHorizon = new Color3();

  constructor(private scene: Scene) {}

  async build(renderer: Renderer, progress0: (p: number, label: string) => void): Promise<void> {
    const s = this.scene;
    let last = performance.now();
    let lastLabel = 'start';
    const progress = (p: number, label: string): void => {
      const now = performance.now();
      if (import.meta.env.DEV) console.info(`[world] ${lastLabel}: ${(now - last).toFixed(0)} ms`);
      last = now; lastLabel = label;
      progress0(p, label);
    };
    progress(0.05, 'Raising the island from the sea');
    await nextFrame();
    this.hm = new Heightmap();
    progress(0.25, 'Shaping cliffs and shores');
    await nextFrame();
    this.terrain = buildTerrain(s, this.hm);
    this.sky = new Sky(s);
    progress(0.4, 'Filling the Aegean');
    await nextFrame();
    this.ocean = new Ocean(s, this.hm);
    this.atmosphere = new Atmosphere(s, this.hm);
    progress(0.5, 'Planting olive groves');
    await nextFrame();
    const mat = vertexColorMaterial(s);
    this.vegetation = new Vegetation(s, this.hm, mat);
    renderer.addShadowCasters(this.vegetation.shadowCasters);
    progress(0.7, 'Raising the Agora');
    await nextFrame();
    const agora = buildAgora(s, this.hm, mat);
    progress(0.82, 'Wrecking a perfectly good ship');
    await nextFrame();
    const shore = buildShore(s, this.hm, mat);
    this.spawn = shore.spawn;
    this.spawnYaw = shore.spawnYaw;
    const shrine = buildShrine(s, this.hm, mat);
    progress(0.9, 'Kindling the five flames');
    await nextFrame();
    const landmarks = buildLandmarks(s, this.hm, mat);
    this.sets = [agora, shore, shrine, landmarks];
    for (const set of this.sets) {
      renderer.addShadowCasters(set.meshes);
      for (const st of set.statues) renderer.addShadowCasters(st.meshes);
      for (const m of set.meshes) m.receiveShadows = true;
      for (const st of set.statues) for (const m of st.meshes) m.receiveShadows = true;
      this.targets.push(...set.targets);
      this.flames.push(...set.flames);
      for (const m of set.meshes) if (!m.parent) m.freezeWorldMatrix();
    }
    progress(1, 'The island awaits');
  }

  update(dt: number, cameraPos: Vector3, focus: Vector3, tod: TimeOfDay, renderer: Renderer, instantAtmosphere = false): void {
    this.time += dt;
    const atm = this.atmosphere;
    atm.update(dt, focus, tod, instantAtmosphere);

    // lights
    renderer.sun.direction.copyFrom(tod.lightDir);
    renderer.sun.position.copyFrom(focus).subtractInPlace(tod.lightDir.scale(250));
    const moon = tod.moonLit;
    renderer.sun.diffuse.copyFrom(moon ? new Color3(0.55, 0.65, 0.95) : tod.sunColor);
    renderer.sun.intensity = moon ? 0.45 : tod.sunIntensity;
    renderer.hemi.diffuse.copyFrom(atm.hemiSky);
    renderer.hemi.groundColor.copyFrom(atm.hemiGround);
    renderer.hemi.intensity = tod.hemiIntensity;
    ToonPlugin.lightMax = renderer.sun.intensity + renderer.hemi.intensity * 0.9;
    ToonPlugin.rimColor = [Math.min(1, tod.sunColor.r * 1.05), Math.min(1, tod.sunColor.g), Math.min(1, tod.sunColor.b * 0.9)];
    renderer.setGrading(atm.exposure, atm.contrast, atm.saturation, atm.tint);

    // sky blends into the fog at the horizon
    Color3.LerpToRef(tod.horizon, atm.fogColor, 0.4, this.skyHorizon);
    this.sky.update(tod.sunDir, tod.zenith, this.skyHorizon, tod.sunColor, atm.fogColor, tod.night, this.time);
    const skyCol = Color3.Lerp(tod.zenith, this.skyHorizon, 0.6);
    this.ocean.update(this.time, cameraPos, tod.sunDir, tod.sunColor, skyCol, atm.fogColor, atm.fogDensity, tod.night);
    this.scene.clearColor.set(atm.fogColor.r, atm.fogColor.g, atm.fogColor.b, 1);

    this.vegetation.update(cameraPos);
    for (const set of this.sets) set.update?.(dt);
  }

  groundHeight(x: number, z: number): number { return this.hm.getHeight(x, z); }
}
