import {
  Effect, MeshBuilder, ShaderMaterial, RawTexture, Texture, Engine, Vector4, type Vector3, Color3, type Mesh, type Scene,
} from '@babylonjs/core';
import type { Heightmap } from './Heightmap';
import { clamp } from './noise';

/**
 * Stylized toon ocean: depth-tinted (turquoise shallows -> Aegean deep), animated ripples,
 * sun glints, fresnel sky reflection and soft foam bands lapping at the shore.
 * Shore depth comes from a baked copy of the heightmap, so no depth pre-pass is needed.
 */
Effect.ShadersStore['itheraOceanVertexShader'] = /* glsl */ `
precision highp float;
attribute vec3 position;
uniform mat4 world;
uniform mat4 viewProjection;
uniform float time;
varying vec3 vWorld;
void main() {
  vec4 w = world * vec4(position, 1.0);
  float wave = sin(w.x * 0.045 + time * 0.8) * 0.18 + sin(w.z * 0.06 - time * 0.65) * 0.14;
  w.y += wave;
  vWorld = w.xyz;
  gl_Position = viewProjection * w;
}`;

Effect.ShadersStore['itheraOceanFragmentShader'] = /* glsl */ `
precision highp float;
varying vec3 vWorld;
uniform sampler2D heightTex;
uniform vec4 heightInfo; // half, size, minH, rangeH
uniform vec3 cameraPos;
uniform vec3 sunDir;
uniform vec3 sunColor;
uniform vec3 skyColor;
uniform vec3 shallowColor;
uniform vec3 deepColor;
uniform vec3 fogColor;
uniform float fogDensity;
uniform float time;
uniform float night;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

void main() {
  vec2 uv = (vWorld.xz + heightInfo.x) / heightInfo.y;
  float terrainH = heightInfo.z + texture2D(heightTex, uv).r * heightInfo.w;
  bool inside = uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0;
  float depth = inside ? max(0.0 - terrainH, 0.0) : 60.0;

  // ripple normal from two scrolling noise layers
  vec2 p = vWorld.xz;
  float e = 0.6;
  float n0 = vnoise(p * 0.18 + time * vec2(0.08, 0.05)) + 0.5 * vnoise(p * 0.5 - time * vec2(0.12, 0.02));
  float nx = vnoise((p + vec2(e, 0.0)) * 0.18 + time * vec2(0.08, 0.05)) + 0.5 * vnoise((p + vec2(e, 0.0)) * 0.5 - time * vec2(0.12, 0.02));
  float nz = vnoise((p + vec2(0.0, e)) * 0.18 + time * vec2(0.08, 0.05)) + 0.5 * vnoise((p + vec2(0.0, e)) * 0.5 - time * vec2(0.12, 0.02));
  vec3 N = normalize(vec3((n0 - nx) * 1.4, 1.0, (n0 - nz) * 1.4));

  vec3 V = normalize(cameraPos - vWorld);
  float dist = length(cameraPos - vWorld);
  float fres = pow(1.0 - max(dot(N, V), 0.0), 4.0);

  float dt = smoothstep(0.0, 14.0, depth);
  vec3 col = mix(shallowColor, deepColor, dt);
  // painted caustic shimmer in the shallows
  float caustic = smoothstep(0.55, 0.9, vnoise(p * 0.7 + time * 0.3) * vnoise(p * 0.9 - time * 0.25) * 2.0);
  col += vec3(0.12, 0.18, 0.16) * caustic * (1.0 - dt) * (1.0 - night);
  col = mix(col, skyColor, clamp(fres * 0.65, 0.0, 0.65));

  // sun glint (stylised: stepped highlight)
  vec3 H = normalize(normalize(sunDir) + V);
  float spec = pow(max(dot(N, H), 0.0), 220.0);
  col += sunColor * smoothstep(0.25, 0.6, spec) * 1.4 * smoothstep(-0.05, 0.1, sunDir.y);
  col += vec3(0.7, 0.8, 1.0) * smoothstep(0.3, 0.7, pow(max(dot(N, normalize(-sunDir + V)), 0.0), 300.0)) * night * 0.5;

  // shoreline foam: a solid lip plus bands that roll in
  float lip = 1.0 - smoothstep(0.0, 0.55, depth);
  float band = smoothstep(0.75, 0.95, sin(depth * 3.2 - time * 1.6 + vnoise(p * 0.25) * 4.0));
  float foam = max(lip, band * (1.0 - smoothstep(0.4, 2.6, depth)));
  foam *= smoothstep(0.25, 0.6, vnoise(p * 0.9 + time * 0.2) + lip * 0.6);
  vec3 foamCol = mix(vec3(0.97, 0.97, 0.93), vec3(0.45, 0.5, 0.6), night * 0.7);
  col = mix(col, foamCol, clamp(foam, 0.0, 1.0));

  // lighting falloff at night
  col *= mix(1.0, 0.35, night);

  float fog = 1.0 - exp(-pow(fogDensity * dist, 2.0));
  col = mix(col, fogColor, clamp(fog, 0.0, 1.0));
  float alpha = mix(0.55, 1.0, smoothstep(0.0, 2.5, depth));
  alpha = max(alpha, foam);
  gl_FragColor = vec4(col, alpha);
}`;

export class Ocean {
  readonly mesh: Mesh;
  readonly material: ShaderMaterial;
  shallow = new Color3(0.16, 0.86, 0.82);
  deep = new Color3(0.02, 0.3, 0.62);

  constructor(scene: Scene, hm: Heightmap) {
    this.mesh = MeshBuilder.CreateGround('ocean', { width: 9000, height: 9000, subdivisions: 180 }, scene);
    this.mesh.position.y = 0;
    this.mesh.isPickable = false;
    this.mesh.alphaIndex = 10;

    // bake heightfield into a texture (R8), range [-24, 6] m
    const T = 512;
    const data = new Uint8Array(T * T * 4);
    const minH = -24, rangeH = 30;
    for (let j = 0; j < T; j++) {
      for (let i = 0; i < T; i++) {
        const x = -hm.half + (i + 0.5) / T * hm.size;
        const z = -hm.half + (j + 0.5) / T * hm.size;
        const h = hm.getHeight(x, z);
        const v = clamp((h - minH) / rangeH, 0, 1) * 255;
        const k = (j * T + i) * 4;
        data[k] = v; data[k + 1] = v; data[k + 2] = v; data[k + 3] = 255;
      }
    }
    const tex = new RawTexture(data, T, T, Engine.TEXTUREFORMAT_RGBA, scene, false, false, Texture.BILINEAR_SAMPLINGMODE);
    tex.wrapU = Texture.CLAMP_ADDRESSMODE;
    tex.wrapV = Texture.CLAMP_ADDRESSMODE;

    this.material = new ShaderMaterial('oceanMat', scene, { vertex: 'itheraOcean', fragment: 'itheraOcean' }, {
      attributes: ['position'],
      uniforms: ['world', 'viewProjection', 'time', 'heightInfo', 'cameraPos', 'sunDir', 'sunColor', 'skyColor',
        'shallowColor', 'deepColor', 'fogColor', 'fogDensity', 'night'],
      samplers: ['heightTex'],
      needAlphaBlending: true,
    });
    this.material.setTexture('heightTex', tex);
    this.material.backFaceCulling = false;
    this.mesh.material = this.material;
    this.material.setFloat('time', 0);
    this.heightInfo = new Vector4(hm.half, hm.size, minH, rangeH);
    this.material.setVector4('heightInfo', this.heightInfo);
  }

  private heightInfo: Vector4;

  update(time: number, cameraPos: Vector3, sunDir: Vector3, sunColor: Color3, sky: Color3, fog: Color3, fogDensity: number, night: number): void {
    const m = this.material;
    m.setFloat('time', time);
    m.setVector4('heightInfo', this.heightInfo);
    m.setVector3('cameraPos', cameraPos);
    m.setVector3('sunDir', sunDir);
    m.setColor3('sunColor', sunColor);
    m.setColor3('skyColor', sky);
    m.setColor3('shallowColor', this.shallow);
    m.setColor3('deepColor', this.deep);
    m.setColor3('fogColor', fog);
    m.setFloat('fogDensity', fogDensity);
    m.setFloat('night', night);
  }
}
