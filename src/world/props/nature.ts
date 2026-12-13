import type { Mesh, Scene, StandardMaterial } from '@babylonjs/core';
import { PropBuilder } from '../meshKit';
import type { RGB } from '../../data/zones';

/** Procedural stylized nature props. Each returns a single merged, flat-shaded template mesh. */

const BARK: RGB = [0.46, 0.3, 0.18];
const OLIVE_LEAF: RGB = [0.44, 0.7, 0.3];

export function oliveTree(scene: Scene, mat: StandardMaterial): Mesh {
  const b = new PropBuilder(scene);
  // gnarled, leaning trunk
  b.cyl(BARK, 1.6, 0.48, 0.72, 7, { pos: [0, 0.8, 0], rot: [0.12, 0, 0.08], jitter: 0.08 });
  b.cyl(BARK, 1.3, 0.24, 0.36, 6, { pos: [0.25, 2.0, 0.12], rot: [0.25, 0, -0.45], jitter: 0.06 });
  b.cyl(BARK, 1.2, 0.2, 0.32, 6, { pos: [-0.3, 2.0, -0.1], rot: [-0.2, 0, 0.5], jitter: 0.06 });
  // silvery canopy clumps
  const clumps: [number, number, number, number][] = [
    [0, 3.0, 0, 1.6], [0.9, 2.7, 0.3, 1.2], [-0.9, 2.8, -0.2, 1.25], [0.2, 2.6, 1.0, 1.1], [-0.2, 2.65, -1.0, 1.1], [0.1, 3.5, 0.1, 1.0],
  ];
  for (const [x, y, z, r] of clumps) {
    const c: RGB = [OLIVE_LEAF[0] * (0.9 + Math.random() * 0.2), OLIVE_LEAF[1] * (0.9 + Math.random() * 0.2), OLIVE_LEAF[2]];
    b.ico(c, r * 1.3, 1, { pos: [x * 1.15, y + 0.3, z * 1.15], scale: [1, 0.85, 1], jitter: 0.12 });
  }
  return b.build('oliveTree', mat);
}

export function cypress(scene: Scene, mat: StandardMaterial): Mesh {
  const b = new PropBuilder(scene);
  b.cyl(BARK, 1.0, 0.28, 0.36, 6, { pos: [0, 0.5, 0] });
  b.cyl([0.12, 0.46, 0.24], 6.5, 0.1, 1.9, 7, { pos: [0, 4.0, 0], jitter: 0.08 });
  b.ico([0.14, 0.5, 0.26], 1.9, 1, { pos: [0, 1.9, 0], scale: [1, 1.3, 1], jitter: 0.08 });
  return b.build('cypress', mat);
}

export function stonePine(scene: Scene, mat: StandardMaterial): Mesh {
  const b = new PropBuilder(scene);
  b.cyl([0.5, 0.36, 0.26], 5.4, 0.3, 0.5, 6, { pos: [0, 2.7, 0], rot: [0, 0, 0.1], jitter: 0.08 });
  b.cyl([0.45, 0.33, 0.24], 1.6, 0.15, 0.25, 5, { pos: [0.7, 5.2, 0], rot: [0, 0, -0.9] });
  b.ico([0.2, 0.56, 0.24], 3.0, 1, { pos: [0.4, 6.0, 0], scale: [1.35, 0.42, 1.25], jitter: 0.35 });
  b.ico([0.26, 0.62, 0.28], 2.1, 1, { pos: [-0.6, 5.7, 0.6], scale: [1.3, 0.45, 1.2], jitter: 0.3 });
  return b.build('stonePine', mat);
}

export function rock(scene: Scene, mat: StandardMaterial, tint: RGB = [0.56, 0.56, 0.6]): Mesh {
  const b = new PropBuilder(scene);
  b.ico(tint, 1, 1, { scale: [1.3, 0.8, 1.05], jitter: 0.22, colorVar: 0.06 });
  b.ico([tint[0] * 0.9, tint[1] * 0.9, tint[2] * 0.9], 0.6, 1, { pos: [0.8, -0.1, 0.3], jitter: 0.25 });
  return b.build('rock', mat, true);
}

export function bush(scene: Scene, mat: StandardMaterial): Mesh {
  const b = new PropBuilder(scene);
  b.ico([0.28, 0.64, 0.22], 0.9, 1, { pos: [0, 0.45, 0], scale: [1.2, 0.8, 1.1], jitter: 0.2 });
  b.ico([0.36, 0.7, 0.26], 0.62, 1, { pos: [0.55, 0.35, 0.2], jitter: 0.15 });
  b.ico([0.24, 0.58, 0.2], 0.56, 1, { pos: [-0.5, 0.32, -0.15], jitter: 0.15 });
  return b.build('bush', mat);
}

export function grassTuft(scene: Scene, mat: StandardMaterial): Mesh {
  const b = new PropBuilder(scene);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    b.cyl([0.42, 0.74, 0.24], 0.6, 0.0, 0.14, 3, {
      pos: [Math.cos(a) * 0.12, 0.25, Math.sin(a) * 0.12], rot: [Math.sin(a) * 0.35, 0, Math.cos(a) * 0.35], colorVar: 0.1,
    });
  }
  return b.build('grass', mat);
}

export function flowers(scene: Scene, mat: StandardMaterial): Mesh {
  const b = new PropBuilder(scene);
  const petals: RGB[] = [[1.0, 0.85, 0.15], [1.0, 1.0, 0.95], [0.95, 0.25, 0.3], [0.62, 0.38, 0.95]];
  for (let i = 0; i < 4; i++) {
    const x = (Math.random() - 0.5) * 0.6, z = (Math.random() - 0.5) * 0.6;
    b.cyl([0.4, 0.55, 0.28], 0.4, 0.02, 0.03, 3, { pos: [x, 0.2, z] });
    b.ico(petals[i % petals.length], 0.13, 0, { pos: [x, 0.42, z] });
  }
  return b.build('flowers', mat);
}

export function driftwood(scene: Scene, mat: StandardMaterial): Mesh {
  const b = new PropBuilder(scene);
  b.cyl([0.66, 0.6, 0.52], 3.2, 0.22, 0.3, 6, { rot: [0, 0, Math.PI / 2], pos: [0, 0.15, 0], jitter: 0.05, colorVar: 0.15 });
  b.cyl([0.6, 0.55, 0.48], 1.1, 0.08, 0.14, 5, { rot: [0.4, 0.5, Math.PI / 2.6], pos: [0.6, 0.3, 0.3] });
  return b.build('driftwood', mat);
}

export function deadTree(scene: Scene, mat: StandardMaterial): Mesh {
  const b = new PropBuilder(scene);
  const c: RGB = [0.32, 0.26, 0.24];
  b.cyl(c, 4, 0.18, 0.4, 6, { pos: [0, 2, 0], jitter: 0.06 });
  b.cyl(c, 2, 0.06, 0.16, 5, { pos: [0.6, 3.4, 0], rot: [0, 0, -0.8] });
  b.cyl(c, 1.6, 0.05, 0.14, 5, { pos: [-0.5, 3.0, 0.2], rot: [0.3, 0, 0.9] });
  return b.build('deadTree', mat);
}
