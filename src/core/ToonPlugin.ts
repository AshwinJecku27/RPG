import { MaterialPluginBase, type Material, type UniformBuffer } from '@babylonjs/core';

/**
 * Cartoon lighting for StandardMaterial ("Deepwoken on Roblox" feel):
 * the summed diffuse light is snapped into three soft-edged bands, and a warm rim light
 * picks out silhouettes. Applied per material with `toonify(mat)`.
 */
export class ToonPlugin extends MaterialPluginBase {
  /** brightest expected diffuse sum (sun + fill); updated each frame by the renderer */
  static lightMax = 3;
  static rimColor = [1.0, 0.86, 0.62];
  static rimStrength = 0.35;
  private _enabled = true;

  constructor(material: Material, private rim = 1, private strength = 1) {
    super(material, 'Toon', 200, { TOON: false });
    this._enable(true);
  }

  get isEnabled(): boolean { return this._enabled; }
  set isEnabled(v: boolean) {
    if (this._enabled === v) return;
    this._enabled = v;
    this.markAllDefinesAsDirty();
    this._enable(v);
  }

  prepareDefines(defines: Record<string, unknown>): void { defines.TOON = this._enabled; }

  getClassName(): string { return 'ToonPlugin'; }

  getUniforms(): { ubo: { name: string; size: number; type: string }[]; fragment: string } {
    return {
      ubo: [{ name: 'toonMax', size: 1, type: 'float' }, { name: 'toonMix', size: 1, type: 'float' }, { name: 'toonRim', size: 4, type: 'vec4' }],
      fragment: `#ifdef TOON
uniform float toonMax;
uniform float toonMix;
uniform vec4 toonRim;
#endif`,
    };
  }

  bindForSubMesh(ubo: UniformBuffer): void {
    if (!this._enabled) return;
    ubo.updateFloat('toonMax', ToonPlugin.lightMax);
    ubo.updateFloat('toonMix', this.strength);
    const c = ToonPlugin.rimColor;
    ubo.updateFloat4('toonRim', c[0], c[1], c[2], ToonPlugin.rimStrength * this.rim);
  }

  getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `#ifdef TOON
vec3 toonRamp(vec3 d) {
  float l = max(max(d.r, d.g), d.b);
  if (l <= 0.0001) return d;
  float x = l / max(toonMax, 0.001);
  float r = 0.34 + 0.24 * smoothstep(0.30, 0.34, x) + 0.42 * smoothstep(0.6, 0.64, x) + 0.12 * smoothstep(0.9, 1.1, x);
  return mix(d, d * (r * toonMax / l), toonMix);
}
#endif`,
      '!vec3 finalDiffuse=': `#ifdef TOON
diffuseBase=toonRamp(diffuseBase);
#endif
vec3 finalDiffuse=`,
      CUSTOM_FRAGMENT_BEFORE_FOG: `#ifdef TOON
{
  float ndv = max(dot(normalW, viewDirectionW), 0.0);
  float rim = smoothstep(0.62, 0.78, 1.0 - ndv);
  color.rgb += toonRim.rgb * rim * toonRim.a * clamp(max(max(diffuseBase.r, diffuseBase.g), diffuseBase.b) / max(toonMax, 0.001) + 0.25, 0.0, 1.0);
}
#endif`,
    };
  }
}

const applied = new WeakSet<Material>();
export function toonify(mat: Material, rim = 1, strength = 1): Material {
  if (applied.has(mat)) return mat;
  applied.add(mat);
  new ToonPlugin(mat, rim, strength);
  return mat;
}
