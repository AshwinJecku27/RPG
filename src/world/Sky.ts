import { Effect, MeshBuilder, ShaderMaterial, Vector3, Color3, Mesh, type Scene } from '@babylonjs/core';

/**
 * Stylized gradient sky dome: painted gradient, sun disc + halo, moon, twinkling stars,
 * and drifting fbm clouds lit by the sun colour. Driven by TimeOfDay.
 */
Effect.ShadersStore['itheraSkyVertexShader'] = /* glsl */ `
precision highp float;
attribute vec3 position;
uniform mat4 worldViewProjection;
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = worldViewProjection * vec4(position, 1.0);
  gl_Position = p;
}`;

Effect.ShadersStore['itheraSkyFragmentShader'] = /* glsl */ `
precision highp float;
varying vec3 vDir;
uniform vec3 sunDir;
uniform vec3 zenith;
uniform vec3 horizon;
uniform vec3 sunColor;
uniform vec3 groundColor;
uniform float night;
uniform float time;
uniform float cloudCover;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float hash3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float s = 0.0; float a = 0.5;
  for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; }
  return s;
}

void main() {
  vec3 dir = normalize(vDir);
  float y = dir.y;
  // gradient: horizon band -> zenith
  float t = pow(clamp(y, 0.0, 1.0), 0.45);
  vec3 col = mix(horizon, zenith, t);
  // warm glow around the sun near the horizon
  float sd = max(dot(dir, normalize(sunDir)), 0.0);
  float sunUp = smoothstep(-0.15, 0.1, sunDir.y);
  col += sunColor * pow(sd, 6.0) * 0.35 * sunUp * (1.0 - t * 0.6);
  col += sunColor * pow(sd, 64.0) * 0.6 * sunUp;
  // sun disc
  float disc = smoothstep(0.9993, 0.9997, sd);
  col = mix(col, vec3(1.0, 0.96, 0.86) * 1.35, disc * sunUp);
  // moon (opposite the sun)
  vec3 moonDir = normalize(-sunDir + vec3(0.15, 0.0, 0.1));
  float md = max(dot(dir, moonDir), 0.0);
  float moon = smoothstep(0.99935, 0.9996, md);
  float moonShade = 0.75 + 0.25 * vnoise(dir.xy * 400.0);
  col += vec3(0.85, 0.9, 1.0) * (moon * 1.6 * moonShade + pow(md, 300.0) * 0.25) * night;
  // stars
  vec3 sp = dir * 300.0;
  vec3 cell = floor(sp);
  float h = hash3(cell);
  float star = step(0.9965, h) * smoothstep(0.5, 0.0, length(fract(sp) - 0.5));
  float twinkle = 0.6 + 0.4 * sin(time * 2.0 + h * 80.0);
  col += vec3(0.9, 0.93, 1.0) * star * twinkle * night * smoothstep(0.0, 0.25, y) * 1.5;
  // clouds on a virtual plane
  if (y > 0.0) {
    vec2 uv = dir.xz / (y + 0.12) * 1.2;
    float n = fbm(uv * 0.9 + vec2(time * 0.006, time * 0.002));
    // cartoon clouds: puffy, hard-edged, two-tone (bright top, cool flat underside)
    float c = smoothstep(1.0 - cloudCover + 0.1, 1.0 - cloudCover + 0.14, n);
    float lit = fbm(uv * 0.9 + vec2(time * 0.006, time * 0.002) + normalize(sunDir.xz + 0.0001) * 0.08);
    vec3 cloudLit = mix(vec3(1.0, 0.99, 0.96), sunColor, 0.25) * 1.08;
    vec3 cloudShade = mix(vec3(0.72, 0.78, 0.95), zenith, 0.25);
    vec3 cc = mix(cloudLit, cloudShade, step(0.04, n - lit));
    cc = mix(cc, vec3(0.12, 0.14, 0.22), night * 0.85);
    col = mix(col, cc, c * smoothstep(0.0, 0.18, y) * 0.92);
  }
  // below the horizon fade into the fog/ground colour
  col = mix(col, groundColor, smoothstep(0.02, -0.12, y));
  gl_FragColor = vec4(col, 1.0);
}`;

export class Sky {
  readonly mesh: Mesh;
  readonly material: ShaderMaterial;
  cloudCover = 0.48;

  constructor(scene: Scene) {
    this.mesh = MeshBuilder.CreateSphere('sky', { diameter: 4000, segments: 24, sideOrientation: Mesh.BACKSIDE }, scene);
    this.mesh.infiniteDistance = true;
    this.mesh.isPickable = false;
    this.mesh.applyFog = false;
    this.material = new ShaderMaterial('skyMat', scene, { vertex: 'itheraSky', fragment: 'itheraSky' }, {
      attributes: ['position'],
      uniforms: ['worldViewProjection', 'sunDir', 'zenith', 'horizon', 'sunColor', 'groundColor', 'night', 'time', 'cloudCover'],
    });
    this.material.backFaceCulling = false;
    this.material.disableDepthWrite = true;
    this.mesh.material = this.material;
    this.mesh.renderingGroupId = 0;
  }

  update(sunDir: Vector3, zenith: Color3, horizon: Color3, sun: Color3, ground: Color3, night: number, time: number): void {
    const m = this.material;
    m.setVector3('sunDir', sunDir);
    m.setColor3('zenith', zenith);
    m.setColor3('horizon', horizon);
    m.setColor3('sunColor', sun);
    m.setColor3('groundColor', ground);
    m.setFloat('night', night);
    m.setFloat('time', time);
    m.setFloat('cloudCover', this.cloudCover);
  }
}
