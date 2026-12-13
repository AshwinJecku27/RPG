import { PhysicsRaycastResult, Vector3, type PhysicsEngineV2, type Scene, type TargetCamera } from '@babylonjs/core';
import { CAMERA } from '../data/movement';
import { COLLISION } from './collision';
import type { Input } from './Input';

/**
 * Over-the-shoulder orbit camera with smoothing, wall/terrain collision (Havok raycast),
 * zoom, shake, and lock-on framing.
 */
export class ThirdPersonCamera {
  yaw = 0;
  pitch = 0.25;
  distance = CAMERA.distance;
  private curDistance = CAMERA.distance;
  private pivot = new Vector3();
  private ray = new PhysicsRaycastResult();
  private shakeT = 0;
  private shakeAmp = 0;
  sensitivity = CAMERA.sensitivity;
  invertY = false;
  lockTarget: Vector3 | null = null;

  constructor(private scene: Scene, readonly camera: TargetCamera) {}

  snapBehind(pos: Vector3, yaw: number): void {
    this.yaw = yaw;
    this.pitch = 0.22;
    this.pivot.set(pos.x, pos.y + CAMERA.height, pos.z);
    this.curDistance = this.distance;
  }

  shake(amount: number, duration = 0.25): void {
    this.shakeAmp = Math.max(this.shakeAmp, amount);
    this.shakeT = Math.max(this.shakeT, duration);
  }

  update(dt: number, input: Input, focus: Vector3): void {
    // look input
    if (!this.lockTarget) {
      this.yaw += input.mouseDX * this.sensitivity;
      this.pitch += input.mouseDY * this.sensitivity * (this.invertY ? -1 : 1);
    } else {
      // frame the target: yaw toward it, slight downward pitch
      const dx = this.lockTarget.x - focus.x, dz = this.lockTarget.z - focus.z;
      const wantYaw = Math.atan2(dx, dz);
      const dy = this.lockTarget.y - (focus.y + CAMERA.height);
      const flat = Math.hypot(dx, dz);
      const wantPitch = Math.max(0.05, Math.min(0.6, 0.22 - Math.atan2(dy, flat) * 0.6));
      this.yaw += angleDelta(this.yaw, wantYaw) * (1 - Math.exp(-dt * 10));
      this.pitch += (wantPitch - this.pitch) * (1 - Math.exp(-dt * 6));
      this.pitch += input.mouseDY * this.sensitivity * 0.3;
    }
    this.pitch = Math.max(CAMERA.minPitch, Math.min(CAMERA.maxPitch, this.pitch));
    if (input.wheel) this.distance = Math.max(CAMERA.minDistance, Math.min(CAMERA.maxDistance, this.distance + input.wheel * 0.6));

    // smooth pivot follow
    const k = 1 - Math.exp(-dt * CAMERA.smoothing);
    this.pivot.x += (focus.x - this.pivot.x) * k;
    this.pivot.y += (focus.y + CAMERA.height - this.pivot.y) * (1 - Math.exp(-dt * CAMERA.smoothing * 0.7));
    this.pivot.z += (focus.z - this.pivot.z) * k;

    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const back = new Vector3(-Math.sin(this.yaw) * cp, sp, -Math.cos(this.yaw) * cp);
    const right = new Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const shoulderPivot = this.pivot.add(right.scale(CAMERA.shoulder));

    // collision: pull the camera in front of walls / terrain
    let want = this.distance;
    const engine = this.scene.getPhysicsEngine() as PhysicsEngineV2 | null;
    if (engine) {
      const to = shoulderPivot.add(back.scale(this.distance + 0.3));
      engine.raycastToRef(shoulderPivot, to, this.ray, { collideWith: COLLISION.WORLD });
      if (this.ray.hasHit) want = Math.max(0.6, Vector3.Distance(shoulderPivot, this.ray.hitPointWorld) - 0.35);
    }
    // snap in fast, ease out slowly
    this.curDistance += (want - this.curDistance) * (want < this.curDistance ? 1 - Math.exp(-dt * 30) : 1 - Math.exp(-dt * 4));

    const pos = shoulderPivot.add(back.scale(this.curDistance));
    let target = shoulderPivot.add(back.scale(-2));
    if (this.lockTarget) target = Vector3.Lerp(target, this.lockTarget, 0.35);

    if (this.shakeT > 0) {
      this.shakeT -= dt;
      const a = this.shakeAmp * Math.max(0, this.shakeT) * 4;
      pos.addInPlaceFromFloats((Math.random() - 0.5) * a, (Math.random() - 0.5) * a, (Math.random() - 0.5) * a);
      if (this.shakeT <= 0) this.shakeAmp = 0;
    }
    this.camera.position.copyFrom(pos);
    this.camera.setTarget(target);
  }

  /** Camera-relative basis on the ground plane. */
  get forward(): Vector3 { return new Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  get right(): Vector3 { return new Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); }
}

export function angleDelta(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}
