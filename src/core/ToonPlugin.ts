import { MaterialPluginBase, type Material, type UniformBuffer } from '@babylonjs/core';

/**
 * Cartoon lighting for StandardMaterial ("Deepwoken on Roblox" feel):
 * the summed diffuse light is snapped into crisp bands (shadow / lit / highlight), shadows lean cool
 * blue-violet instead of going grey, and a warm rim light picks out silhouettes.
 * `flat` swaps the interpolated normal for the true face normal, giving a chunky low-poly facet look.
 * Applied per material with `toonify(mat)`.
 */
export class ToonPlugin extends MaterialPluginBase {
  /** brightest expected diffuse sum (sun + fill); updated each frame by the renderer */
  static lightMax = 3;
  static rimColor = [1.0, 0.86, 0.62];
  static rimStrength = 0.35;
  /** colour multiplier for the shadow band (cool, saturated shadows read as "cartoon") */
  static shadowTint = [0.72, 0.78, 1.0];
  private _enabled = true;

  constructor(material: Material, private rim = 1, private strength = 1, private flat = false) {
    super(material, 'Toon', 200, { TOON: false, TOONFLAT: false });
    this._enable(true);
  }

  get isEnabled(): boolean { return this._enabled; }
  set isEnabled(v: boolean) {
    if (this._enabled === v) return;
    this._enabled = v;
    this.markAllDefinesAsDirty();
    this._enable(v);
  }

  prepareDefines(defines: Record<string, unknown>): void { defines.TOON = this._enabled; defines.TOONFLAT = this._enabled && this.flat; }

  getClassName(): string { return 'ToonPlugin'; }

  getUniforms(): { ubo: { name: string; size: number; type: string }[]; fragment: string } {
    return {
      ubo: [{ name: 'toonMax', size: 1, type: 'float' }, { name: 'toonMix', size: 1, type: 'float' }, { name: 'toonRim', size: 4, type: 'vec4' }, { name: 'toonShadow', size: 3, type: 'vec3' }],
      fragment: `#ifdef TOON
uniform float toonMax;
uniform float toonMix;
uniform vec4 toonRim;
uniform vec3 toonShadow;
#endif`,
    };
  }

  bindForSubMesh(ubo: UniformBuffer): void {
    if (!this._enabled) return;
    ubo.updateFloat('toonMax', ToonPlugin.lightMax);
    ubo.updateFloat('toonMix', this.strength);
    const c = ToonPlugin.rimColor;
    ubo.updateFloat4('toonRim', c[0], c[1], c[2], ToonPlugin.rimStrength * this.rim);
    const t = ToonPlugin.shadowTint;
    ubo.updateFloat3('toonShadow', t[0], t[1], t[2]);
  }

  getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `#ifdef TOON
vec3 toonRamp(vec3 d) {
  float l = max(max(d.r, d.g), d.b);
  if (l <= 0.0001) return d;
  float x = l / max(toonMax, 0.001);
  // crisp two-tone with a thin highlight band
  float lit = smoothstep(0.40, 0.43, x);
  float r = 0.52 + 0.44 * lit + 0.06 * smoothstep(0.86, 0.9, x);
  vec3 tint = mix(toonShadow, vec3(1.0), lit);
  return mix(d, d * (r * toonMax / l) * tint, toonMix);
}
#endif`,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `#ifdef TOONFLAT
{
  vec3 fn = normalize(cross(dFdx(vPositionW), dFdy(vPositionW)));
  normalW = dot(fn, normalW) < 0.0 ? -fn : fn;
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
export function toonify(mat: Material, rim = 1, strength = 1, flat = false): Material {
  if (applied.has(mat)) return mat;
  applied.add(mat);
  new ToonPlugin(mat, rim, strength, flat);
  return mat;
}
