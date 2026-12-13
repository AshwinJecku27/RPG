import {
  CascadedShadowGenerator, Color3, Color4, ColorCurves, DefaultRenderingPipeline, DirectionalLight, HemisphericLight,
  ImageProcessingConfiguration, SSAO2RenderingPipeline, ShadowGenerator, Vector3, type AbstractMesh, type Camera,
  type Engine, type Scene,
} from '@babylonjs/core';
import { GRAPHICS_PRESETS, type GraphicsLevel, type GraphicsPreset } from '../data/graphicsPresets';

/**
 * Lighting, shadows and post-processing. Owns the sun/moon key light, the hemispheric fill,
 * the cascaded shadow generator and the DefaultRenderingPipeline (ACES, bloom, FXAA, vignette,
 * per-zone colour grading) plus optional SSAO.
 */
export class Renderer {
  readonly sun: DirectionalLight;
  readonly hemi: HemisphericLight;
  readonly pipeline: DefaultRenderingPipeline;
  private ssao: SSAO2RenderingPipeline | null = null;
  private csm: CascadedShadowGenerator | null = null;
  private casters = new Set<AbstractMesh>();
  preset: GraphicsPreset = GRAPHICS_PRESETS.medium;
  level: GraphicsLevel = 'medium';

  constructor(private engine: Engine, private scene: Scene, private camera: Camera) {
    scene.clearColor = new Color4(0.6, 0.7, 0.8, 1);
    scene.ambientColor = new Color3(0.0, 0.0, 0.0);
    this.sun = new DirectionalLight('sun', new Vector3(-0.4, -1, 0.3), scene);
    this.sun.intensity = 2.4;
    this.sun.position = new Vector3(0, 300, 0);
    this.hemi = new HemisphericLight('hemi', new Vector3(0, 1, 0), scene);
    this.hemi.intensity = 0.7;
    this.hemi.specular = Color3.Black();

    this.pipeline = new DefaultRenderingPipeline('pipeline', true, scene, [camera]);
    const ip = this.pipeline.imageProcessing;
    this.pipeline.imageProcessingEnabled = true;
    ip.toneMappingEnabled = true;
    // Khronos neutral keeps hues saturated (ACES washes a cartoon palette out to pastel)
    ip.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_KHR_PBR_NEUTRAL;
    ip.exposure = 1.05;
    ip.contrast = 1.12;
    ip.vignetteEnabled = true;
    ip.vignetteWeight = 0.7;
    ip.vignetteStretch = 0.4;
    ip.vignetteColor = new Color4(0.1, 0.08, 0.2, 0);
    ip.vignetteBlendMode = ImageProcessingConfiguration.VIGNETTEMODE_MULTIPLY;
    ip.colorCurvesEnabled = true;
    ip.colorCurves = new ColorCurves();
    this.pipeline.bloomThreshold = 0.9;
    this.pipeline.bloomWeight = 0.22;
    this.pipeline.bloomKernel = 48;
    this.pipeline.bloomScale = 0.5;
  }

  addShadowCasters(meshes: AbstractMesh[]): void {
    for (const m of meshes) {
      this.casters.add(m);
      this.csm?.addShadowCaster(m, false);
    }
  }

  removeShadowCasters(meshes: AbstractMesh[]): void {
    for (const m of meshes) {
      this.casters.delete(m);
      this.csm?.removeShadowCaster(m, false);
    }
  }

  applyPreset(level: GraphicsLevel): void {
    const p = GRAPHICS_PRESETS[level];
    this.level = level;
    this.preset = p;
    const dpr = window.devicePixelRatio || 1;
    const scale = Math.min(p.renderScale, Math.max(1, dpr));
    this.engine.setHardwareScalingLevel(1 / scale);

    this.csm?.dispose();
    this.csm = null;
    if (p.shadows) {
      const csm = new CascadedShadowGenerator(p.shadowMapSize, this.sun);
      csm.numCascades = p.cascades;
      csm.lambda = 0.82;
      csm.shadowMaxZ = p.shadowDistance;
      csm.stabilizeCascades = true;
      csm.usePercentageCloserFiltering = true;
      csm.filteringQuality = level === 'high' ? ShadowGenerator.QUALITY_HIGH : ShadowGenerator.QUALITY_MEDIUM;
      csm.depthClamp = true;
      csm.cascadeBlendPercentage = 0.08;
      csm.bias = 0.004;
      csm.normalBias = 0.02;
      csm.darkness = 0.32;
      csm.transparencyShadow = false;
      for (const m of this.casters) csm.addShadowCaster(m, false);
      this.csm = csm;
    }

    const pl = this.pipeline;
    pl.samples = p.msaa;
    pl.fxaaEnabled = p.fxaa;
    pl.bloomEnabled = p.bloom;

    if (p.ssao && !this.ssao) {
      this.ssao = new SSAO2RenderingPipeline('ssao', this.scene, { ssaoRatio: 0.5, blurRatio: 1 }, [this.camera]);
      this.ssao.radius = 1.2;
      this.ssao.totalStrength = 0.9;
      this.ssao.samples = 12;
      this.ssao.maxZ = 220;
      this.ssao.expensiveBlur = false;
    } else if (!p.ssao && this.ssao) {
      this.ssao.dispose();
      this.ssao = null;
    }
  }

  /** Apply blended grading values (from Atmosphere). */
  setGrading(exposure: number, contrast: number, saturation: number, tint: Color3): void {
    const ip = this.pipeline.imageProcessing;
    ip.exposure = exposure;
    ip.contrast = contrast;
    const cc = ip.colorCurves!;
    cc.globalSaturation = saturation + 24;
    // map an RGB multiplier onto curve hue/density for a gentle tint
    const r = tint.r, g = tint.g, b = tint.b;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const strength = (max - min) * 160;
    let hue = 0;
    if (max !== min) {
      if (max === r) hue = 60 * (((g - b) / (max - min)) % 6);
      else if (max === g) hue = 60 * ((b - r) / (max - min) + 2);
      else hue = 60 * ((r - g) / (max - min) + 4);
    }
    cc.globalHue = (hue + 360) % 360;
    cc.globalDensity = Math.min(60, strength);
  }

  get shadowGenerator(): CascadedShadowGenerator | null { return this.csm; }
}
