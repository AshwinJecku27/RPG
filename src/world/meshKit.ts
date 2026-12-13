import {
  Mesh, MeshBuilder, VertexBuffer, VertexData, Vector3, Quaternion, Matrix, StandardMaterial, Color3, type Scene,
} from '@babylonjs/core';
import type { RGB } from '../data/zones';
import { mulberry32 } from './noise';
import { toonify } from '../core/ToonPlugin';

/**
 * Tiny toolkit for building stylized low-poly props out of primitives.
 * Each part gets a flat vertex colour; parts are merged into a single mesh (one draw call).
 */
export interface PartOpts {
  pos?: [number, number, number];
  rot?: [number, number, number];
  scale?: [number, number, number];
  /** jitter vertices for an organic look (metres) */
  jitter?: number;
  /** per-vertex colour variation 0..1 */
  colorVar?: number;
}

const rnd = mulberry32(42);

export function colorize(mesh: Mesh, c: RGB, variation = 0): Mesh {
  const count = mesh.getTotalVertices();
  const colors = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const v = variation > 0 ? 1 + (rnd() - 0.5) * variation : 1;
    colors[i * 4] = Math.min(1, c[0] * v);
    colors[i * 4 + 1] = Math.min(1, c[1] * v);
    colors[i * 4 + 2] = Math.min(1, c[2] * v);
    colors[i * 4 + 3] = 1;
  }
  mesh.setVerticesData(VertexBuffer.ColorKind, colors);
  return mesh;
}

export function place(mesh: Mesh, o: PartOpts): Mesh {
  if (o.scale) mesh.scaling.set(...o.scale);
  if (o.rot) mesh.rotation.set(...o.rot);
  if (o.pos) mesh.position.set(...o.pos);
  mesh.bakeCurrentTransformIntoVertices();
  if (o.jitter) {
    const pos = mesh.getVerticesData(VertexBuffer.PositionKind)!;
    // jitter coherently: identical positions get identical offsets so seams stay closed
    const cache = new Map<string, [number, number, number]>();
    for (let i = 0; i < pos.length; i += 3) {
      const key = `${pos[i].toFixed(3)},${pos[i + 1].toFixed(3)},${pos[i + 2].toFixed(3)}`;
      let off = cache.get(key);
      if (!off) {
        off = [(rnd() - 0.5) * o.jitter, (rnd() - 0.5) * o.jitter, (rnd() - 0.5) * o.jitter];
        cache.set(key, off);
      }
      pos[i] += off[0]; pos[i + 1] += off[1]; pos[i + 2] += off[2];
    }
    mesh.updateVerticesData(VertexBuffer.PositionKind, pos);
  }
  return mesh;
}

export class PropBuilder {
  private parts: Mesh[] = [];
  constructor(private scene: Scene) {}

  add(mesh: Mesh, color: RGB, o: PartOpts = {}): this {
    place(mesh, o);
    colorize(mesh, color, o.colorVar ?? 0.06);
    this.parts.push(mesh);
    return this;
  }

  /** add an already-coloured mesh (e.g. a pre-built sub-prop) without recolouring it */
  addRaw(mesh: Mesh): this {
    this.parts.push(mesh);
    return this;
  }

  box(color: RGB, w: number, h: number, d: number, o: PartOpts = {}): this {
    return this.add(MeshBuilder.CreateBox('p', { width: w, height: h, depth: d }, this.scene), color, o);
  }
  cyl(color: RGB, h: number, dTop: number, dBot: number, tess: number, o: PartOpts = {}): this {
    return this.add(MeshBuilder.CreateCylinder('p', { height: h, diameterTop: dTop, diameterBottom: dBot, tessellation: tess }, this.scene), color, o);
  }
  sphere(color: RGB, d: number, seg: number, o: PartOpts = {}): this {
    return this.add(MeshBuilder.CreateSphere('p', { diameter: d, segments: seg }, this.scene), color, o);
  }
  ico(color: RGB, r: number, sub: number, o: PartOpts = {}): this {
    return this.add(MeshBuilder.CreateIcoSphere('p', { radius: r, subdivisions: sub, flat: false }, this.scene), color, o);
  }
  torus(color: RGB, d: number, thick: number, tess: number, o: PartOpts = {}): this {
    return this.add(MeshBuilder.CreateTorus('p', { diameter: d, thickness: thick, tessellation: tess }, this.scene), color, o);
  }
  lathe(color: RGB, profile: [number, number][], tess: number, o: PartOpts = {}): this {
    const shape = profile.map(([r, y]) => new Vector3(r, y, 0));
    return this.add(MeshBuilder.CreateLathe('p', { shape, tessellation: tess, closed: true }, this.scene), color, o);
  }
  /** triangular prism, e.g. a gable roof or pediment. Width along x, depth along z, apex height h. */
  prism(color: RGB, w: number, h: number, d: number, o: PartOpts = {}): this {
    const vd = new VertexData();
    const hw = w / 2, hd = d / 2;
    const p = [
      -hw, 0, -hd, hw, 0, -hd, 0, h, -hd, // front
      -hw, 0, hd, 0, h, hd, hw, 0, hd, // back
      -hw, 0, -hd, 0, h, -hd, 0, h, hd, -hw, 0, hd, // left slope
      hw, 0, -hd, hw, 0, hd, 0, h, hd, 0, h, -hd, // right slope
      -hw, 0, -hd, -hw, 0, hd, hw, 0, hd, hw, 0, -hd, // bottom
    ];
    const idx = [0, 2, 1, 3, 5, 4, 6, 7, 8, 6, 8, 9, 10, 11, 12, 10, 12, 13, 14, 16, 15, 14, 17, 16];
    vd.positions = p;
    vd.indices = idx;
    const normals: number[] = [];
    VertexData.ComputeNormals(p, idx, normals);
    vd.normals = normals;
    vd.uvs = new Array((p.length / 3) * 2).fill(0);
    const m = new Mesh('prism', this.scene);
    vd.applyToMesh(m);
    return this.add(m, color, o);
  }

  get count(): number { return this.parts.length; }

  build(name: string, material: StandardMaterial, flat = false): Mesh {
    const merged = Mesh.MergeMeshes(this.parts, true, true, undefined, false, false)!;
    merged.name = name;
    if (flat) merged.convertToFlatShadedMesh();
    merged.material = material;
    this.parts = [];
    return merged;
  }
}

let sharedMat: StandardMaterial | null = null;
/** Shared vertex-colour material for all static props. */
export function vertexColorMaterial(scene: Scene): StandardMaterial {
  if (sharedMat && sharedMat.getScene() === scene) return sharedMat;
  const m = new StandardMaterial('vcMat', scene);
  m.diffuseColor = Color3.White();
  m.specularColor = new Color3(0.04, 0.04, 0.04);
  m.specularPower = 16;
  toonify(m, 1, 1, true);
  sharedMat = m;
  return m;
}

/** Bake an arbitrary TRS into a Matrix for thin instances. */
export function trs(x: number, y: number, z: number, yaw: number, s: number, sy = s, tilt = 0): Matrix {
  const q = Quaternion.RotationYawPitchRoll(yaw, tilt, 0);
  return Matrix.Compose(new Vector3(s, sy, s), q, new Vector3(x, y, z));
}
