import {
  PhysicsBody, PhysicsMotionType, PhysicsShapeBox, PhysicsShapeContainer, PhysicsShapeCylinder,
  Quaternion, TransformNode, Vector3, type Scene,
} from '@babylonjs/core';
import { COLLISION } from '../core/collision';
import { OBSTACLES } from './Obstacles';

/** Accumulates simple static collider shapes and bakes them into one static body. */
export class Colliders {
  private container: PhysicsShapeContainer;
  private n = 0;
  constructor(private scene: Scene, name: string) {
    this.container = new PhysicsShapeContainer(scene);
    this.node = new TransformNode(name, scene);
  }
  private node: TransformNode;

  box(cx: number, cy: number, cz: number, w: number, h: number, d: number, yaw = 0): void {
    const shape = new PhysicsShapeBox(Vector3.Zero(), Quaternion.Identity(), new Vector3(w, h, d), this.scene);
    shape.filterMembershipMask = COLLISION.WORLD;
    this.container.addChild(shape, new Vector3(cx, cy, cz), Quaternion.RotationYawPitchRoll(yaw, 0, 0));
    OBSTACLES.box(cx, cz, w, d, yaw, cy - h / 2, cy + h / 2);
    this.n++;
  }

  cylinder(cx: number, y0: number, cz: number, height: number, radius: number): void {
    const shape = new PhysicsShapeCylinder(new Vector3(0, 0, 0), new Vector3(0, height, 0), radius, this.scene);
    shape.filterMembershipMask = COLLISION.WORLD;
    this.container.addChild(shape, new Vector3(cx, y0, cz));
    OBSTACLES.circle(cx, cz, radius, y0, y0 + height);
    this.n++;
  }

  finish(): void {
    if (this.n === 0) return;
    const body = new PhysicsBody(this.node, PhysicsMotionType.STATIC, false, this.scene);
    this.container.filterMembershipMask = COLLISION.WORLD;
    body.shape = this.container;
  }
}
