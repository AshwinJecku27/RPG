import { TransformNode, Vector3, StandardMaterial, Color3, type Scene, type Mesh } from '@babylonjs/core';
import { PropBuilder } from '../world/meshKit';
import { CharacterModel } from './CharacterModel';
import { CharacterAnimator } from './CharacterAnimator';
import { APPEARANCES } from '../data/appearances';
import { Colliders } from '../world/Colliders';
import { toonify } from '../core/ToonPlugin';

/** Anything the player can lock on to. Real enemies (Milestone 4) implement the same interface. */
export interface Targetable {
  readonly name: string;
  /** world-space point the camera/reticle aims at */
  readonly aimPoint: Vector3;
  readonly radius: number;
  alive: boolean;
  onHit(fromDir: Vector3): void;
  update(dt: number): void;
}

/** Straw training dummy on a post, with a bronze helmet. Wobbles when struck. */
export class TrainingDummy implements Targetable {
  readonly name = 'Training Dummy';
  readonly aimPoint: Vector3;
  readonly radius = 0.5;
  alive = true;
  readonly node: TransformNode;
  readonly meshes: Mesh[] = [];
  private wobble = 0;
  private wobbleDir = new Vector3(1, 0, 0);
  private t = 0;
  private mat: StandardMaterial;

  constructor(scene: Scene, pos: Vector3, yaw: number, colliders: Colliders) {
    this.node = new TransformNode('dummy', scene);
    this.node.position.copyFrom(pos);
    this.node.rotation.y = yaw;
    this.mat = new StandardMaterial('dummyMat', scene);
    this.mat.diffuseColor = Color3.White();
    this.mat.specularColor = new Color3(0.03, 0.03, 0.03);
    toonify(this.mat);
    const b = new PropBuilder(scene);
    const straw: [number, number, number] = [0.84, 0.7, 0.4];
    b.cyl([0.42, 0.3, 0.2], 1.1, 0.1, 0.12, 8, { pos: [0, 0.55, 0] });
    b.sphere(straw, 1, 10, { pos: [0, 1.3, 0], scale: [0.5, 0.75, 0.38], jitter: 0.03, colorVar: 0.15 });
    b.cyl([0.6, 0.3, 0.2], 0.06, 0.5, 0.52, 12, { pos: [0, 1.25, 0], scale: [1, 1, 0.76] });
    b.cyl([0.42, 0.3, 0.2], 1.2, 0.06, 0.06, 6, { pos: [0, 1.48, 0], rot: [0, 0, Math.PI / 2] });
    b.sphere(straw, 0.24, 8, { pos: [0.6, 1.48, 0], colorVar: 0.15 });
    b.sphere(straw, 0.24, 8, { pos: [-0.6, 1.48, 0], colorVar: 0.15 });
    b.sphere(straw, 0.34, 10, { pos: [0, 1.86, 0], colorVar: 0.15 });
    b.sphere([0.75, 0.55, 0.28], 0.38, 10, { pos: [0, 1.93, -0.01], scale: [1, 0.8, 1.05] });
    b.box([0.7, 0.14, 0.1], 0.03, 0.12, 0.3, { pos: [0, 2.1, -0.02] });
    b.cyl([0.55, 0.42, 0.3], 0.1, 0.6, 0.7, 10, { pos: [0, 0.05, 0] });
    const mesh = b.build('dummyMesh', this.mat, false);
    mesh.parent = this.node;
    mesh.receiveShadows = true;
    this.meshes.push(mesh);
    this.aimPoint = pos.add(new Vector3(0, 1.45, 0));
    colliders.cylinder(pos.x, pos.y, pos.z, 1.9, 0.35);
  }

  onHit(fromDir: Vector3): void {
    this.wobble = 1;
    this.wobbleDir.copyFrom(fromDir).normalize();
    this.mat.emissiveColor.set(0.6, 0.5, 0.35);
  }

  update(dt: number): void {
    this.t += dt;
    this.wobble = Math.max(0, this.wobble - dt * 1.4);
    const a = Math.sin(this.t * 18) * this.wobble * 0.25;
    this.node.rotation.x = this.wobbleDir.z * a;
    this.node.rotation.z = -this.wobbleDir.x * a;
    const e = this.mat.emissiveColor;
    e.scaleInPlace(Math.max(0, 1 - dt * 10));
  }
}

/** Driftwood husk: a dormant sea-cursed figure on the shore. Becomes a real enemy in Milestone 4. */
export class DriftwoodHusk implements Targetable {
  readonly name = 'Driftwood Husk';
  readonly aimPoint: Vector3;
  readonly radius = 0.45;
  alive = true;
  readonly model: CharacterModel;
  private anim: CharacterAnimator;
  private hitT = 0;

  constructor(scene: Scene, pos: Vector3, yaw: number, colliders: Colliders) {
    this.model = new CharacterModel(scene, APPEARANCES.husk, 'husk');
    this.model.root.position.copyFrom(pos);
    this.model.root.rotation.y = yaw;
    this.anim = new CharacterAnimator(this.model);
    this.anim.staticPose = null;
    this.aimPoint = pos.add(new Vector3(0, 1.3, 0));
    colliders.cylinder(pos.x, pos.y, pos.z, 1.7, 0.3);
  }

  onHit(): void {
    this.hitT = 0.35;
    this.model.flash();
  }

  update(dt: number): void {
    this.hitT = Math.max(0, this.hitT - dt);
    this.anim.update(dt, {
      speed: 0, localMove: { x: 0, z: 0 }, grounded: true, verticalVel: 0, sprinting: false,
      action: this.hitT > 0 ? 'hit' : 'none', actionT: 1 - this.hitT / 0.35,
    });
    // hunched, swaying menace
    const j = this.model.joints;
    j.spine.rotation.x = 0.35 + Math.sin(performance.now() / 900) * 0.04;
    j.head.rotation.x = -0.25;
    this.model.update(dt);
  }
}
