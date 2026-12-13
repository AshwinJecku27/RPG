import {
  Mesh, VertexData, StandardMaterial, Color3, PhysicsAggregate, PhysicsShapeType, MeshBuilder, type Scene,
} from '@babylonjs/core';
import type { Heightmap } from './Heightmap';
import type { RGB } from '../data/zones';
import { COLLISION } from '../core/collision';
import { toonify } from '../core/ToonPlugin';

/** Builds the island terrain mesh (vertex-coloured, faceted toon shading) and its static collider. */
export function buildTerrain(scene: Scene, hm: Heightmap): Mesh {
  const r = hm.res + 1;
  const positions = new Float32Array(r * r * 3);
  const colors = new Float32Array(r * r * 4);
  const col: RGB = [0, 0, 0];
  const wbuf: number[] = [];
  for (let iz = 0; iz < r; iz++) {
    for (let ix = 0; ix < r; ix++) {
      const i = iz * r + ix;
      const x = -hm.half + ix * hm.step;
      const z = -hm.half + iz * hm.step;
      const h = hm.heights[i];
      positions[i * 3] = x;
      positions[i * 3 + 1] = h;
      positions[i * 3 + 2] = z;
      const slope = hm.getSlope(x, z);
      hm.colorAt(x, z, h, slope, hm.roadMask[i], col, wbuf);
      colors[i * 4] = col[0];
      colors[i * 4 + 1] = col[1];
      colors[i * 4 + 2] = col[2];
      colors[i * 4 + 3] = 1;
    }
  }
  const indices = new Uint32Array(hm.res * hm.res * 6);
  let k = 0;
  for (let iz = 0; iz < hm.res; iz++) {
    for (let ix = 0; ix < hm.res; ix++) {
      const v00 = iz * r + ix, v10 = v00 + 1, v01 = v00 + r, v11 = v01 + 1;
      indices[k++] = v10; indices[k++] = v11; indices[k++] = v00;
      indices[k++] = v00; indices[k++] = v11; indices[k++] = v01;
    }
  }
  const normals = new Float32Array(positions.length);
  VertexData.ComputeNormals(positions, indices, normals);
  const vd = new VertexData();
  vd.positions = positions;
  vd.indices = indices;
  vd.normals = normals;
  vd.colors = colors;
  const mesh = new Mesh('terrain', scene);
  vd.applyToMesh(mesh, false);
  const mat = new StandardMaterial('terrainMat', scene);
  mat.diffuseColor = Color3.White();
  mat.specularColor = new Color3(0.02, 0.02, 0.02);
  // faceted low-poly ground with crisp light bands
  toonify(mat, 0.15, 0.85, true);
  mesh.material = mat;
  mesh.receiveShadows = true;
  mesh.isPickable = false;
  mesh.freezeWorldMatrix();
  mesh.doNotSyncBoundingInfo = true;

  const agg = new PhysicsAggregate(mesh, PhysicsShapeType.MESH, { mass: 0, friction: 0.8 }, scene);
  agg.shape.filterMembershipMask = COLLISION.WORLD;

  // distant sea floor so the horizon never shows a void under the water
  const floor = MeshBuilder.CreateGround('seafloor', { width: 12000, height: 12000, subdivisions: 1 }, scene);
  floor.position.y = -36;
  const fm = new StandardMaterial('seafloorMat', scene);
  fm.diffuseColor = new Color3(0.12, 0.42, 0.5);
  fm.specularColor = Color3.Black();
  floor.material = fm;
  floor.isPickable = false;
  floor.freezeWorldMatrix();
  return mesh;
}
