import {
  CharacterSupportedState, PhysicsCharacterController, Quaternion, Vector3, type CharacterSurfaceInfo, type Scene,
} from '@babylonjs/core';
import { CharacterModel } from './CharacterModel';
import { CharacterAnimator, type ActionKind, type AnimInput } from './CharacterAnimator';
import type { Appearance } from '../data/appearances';
import { MOVEMENT, STAMINA } from '../data/movement';
import type { Input } from '../core/Input';
import { angleDelta, type ThirdPersonCamera } from '../core/ThirdPersonCamera';
import { COLLISION } from '../core/collision';
import type { Targetable } from './Targets';

/**
 * Local player: Havok character controller + procedural animation.
 * Handles run/sprint/walk, jump, dodge roll with i-frames, a 2-hit light attack string,
 * hold-to-block, stamina, and lock-on.
 */
export class Player {
  readonly model: CharacterModel;
  readonly anim: CharacterAnimator;
  readonly cc: PhysicsCharacterController;
  readonly position = new Vector3();
  yaw = 0;
  hp = 100;
  maxHp = 100;
  mana = 60;
  maxMana = 60;
  posture = 0;
  maxPosture = 100;
  stamina: number = STAMINA.max;
  maxStamina: number = STAMINA.max;
  private staminaDelay = 0;
  private velocity = new Vector3();
  private support: CharacterSurfaceInfo | null = null;
  private grounded = true;
  private wantJump = false;
  private action: ActionKind = 'none';
  private actionTime = 0;
  private actionDur = 0;
  private dodgeDir = new Vector3();
  private comboQueued = false;
  private hitDone = false;
  sprinting = false;
  invulnerable = false;
  lockTarget: Targetable | null = null;
  /** fired when a swing connects (for hit-stop, shake, sfx) */
  onHit: ((t: Targetable) => void) | null = null;
  onFootstep: (() => void) | null = null;
  onAction: ((a: ActionKind) => void) | null = null;
  private lastStepPhase = 0;
  lastAnim: AnimInput = { speed: 0, localMove: { x: 0, z: 0 }, grounded: true, verticalVel: 0, sprinting: false, action: 'none', actionT: 0 };
  private stepAcc = 0;

  constructor(scene: Scene, look: Appearance, spawn: Vector3, yaw: number) {
    this.model = new CharacterModel(scene, look, 'player');
    this.anim = new CharacterAnimator(this.model);
    const h = MOVEMENT.capsuleHeight, r = MOVEMENT.capsuleRadius;
    const center = spawn.add(new Vector3(0, h / 2 + 0.05, 0));
    this.cc = new PhysicsCharacterController(center, { capsuleHeight: h, capsuleRadius: r }, scene);
    this.cc.shape.filterMembershipMask = COLLISION.CHARACTER;
    this.cc.shape.filterCollideMask = COLLISION.WORLD;
    this.cc.maxSlopeCosine = Math.cos((50 * Math.PI) / 180);
    this.cc.maxStepHeight = 0.65;
    this.yaw = yaw;
    this.syncModel();
  }

  teleport(pos: Vector3, yaw: number): void {
    this.cc.setPosition(pos.add(new Vector3(0, MOVEMENT.capsuleHeight / 2 + 0.05, 0)));
    this.cc.setVelocity(Vector3.Zero());
    this.yaw = yaw;
    this.syncModel();
  }

  get isGrounded(): boolean { return this.grounded; }
  get currentAction(): ActionKind { return this.action; }
  get speed(): number { return Math.hypot(this.velocity.x, this.velocity.z); }

  private startAction(a: ActionKind, dur: number): void {
    this.action = a;
    this.actionTime = 0;
    this.actionDur = dur;
    this.hitDone = false;
    this.onAction?.(a);
  }

  private spend(cost: number): boolean {
    if (this.stamina < cost * 0.5) return false;
    this.stamina = Math.max(0, this.stamina - cost);
    this.staminaDelay = STAMINA.regenDelay;
    return true;
  }

  update(dt: number, input: Input | null, cam: ThirdPersonCamera, targets: Targetable[]): void {
    dt = Math.min(dt, 1 / 20);
    // ---------- input → intent ----------
    let mx = 0, mz = 0;
    let walking = false;
    let blocking = false;
    if (input) {
      mz = (input.isDown('forward') ? 1 : 0) - (input.isDown('back') ? 1 : 0);
      mx = (input.isDown('right') ? 1 : 0) - (input.isDown('left') ? 1 : 0);
      walking = input.isDown('walk');
      if (input.wasPressed('jump')) this.wantJump = true;

      if (input.wasPressed('lockOn') || input.mouseWasPressed(1)) this.toggleLock(targets, cam);

      const busy = this.action === 'dodge' || this.action === 'attack1' || this.action === 'attack2';
      if (input.wasPressed('dodge') && this.action !== 'dodge' && this.grounded && this.spend(STAMINA.dodgeCost)) {
        const f = cam.forward, r = cam.right;
        const dir = f.scale(mz).add(r.scale(mx));
        if (dir.lengthSquared() < 0.01) dir.copyFrom(this.facing.scale(-1));
        this.dodgeDir.copyFrom(dir.normalize());
        this.startAction('dodge', MOVEMENT.dodgeDuration);
      } else if (input.mouseWasPressed(0)) {
        if (this.action === 'attack1' && this.actionTime / this.actionDur > 0.35) this.comboQueued = true;
        else if (!busy && this.spend(STAMINA.lightAttackCost)) this.startAction('attack1', 0.55);
      }
      blocking = input.mouseIsDown(2) && !busy && this.stamina > 1;
    }
    if (blocking && this.action === 'none') this.action = 'block';
    if (!blocking && this.action === 'block') this.action = 'none';

    // ---------- action timeline ----------
    if (this.action === 'dodge' || this.action === 'attack1' || this.action === 'attack2') {
      this.actionTime += dt;
      const p = this.actionTime / this.actionDur;
      this.invulnerable = this.action === 'dodge' && this.actionTime < MOVEMENT.dodgeIFrames;
      if ((this.action === 'attack1' || this.action === 'attack2') && !this.hitDone && p > 0.38) {
        this.hitDone = true;
        this.resolveSwing(targets);
      }
      if (p >= 1) {
        if (this.action === 'attack1' && this.comboQueued && this.spend(STAMINA.lightAttackCost)) {
          this.comboQueued = false;
          this.startAction('attack2', 0.6);
        } else {
          this.comboQueued = false;
          this.action = 'none';
          this.invulnerable = false;
        }
      }
    }

    // ---------- desired velocity ----------
    const f = cam.forward, r = cam.right;
    const moveDir = f.scale(mz).add(r.scale(mx));
    const hasMove = moveDir.lengthSquared() > 0.01;
    if (hasMove) moveDir.normalize();
    const canSprint = input?.isDown('sprint') && hasMove && !walking && this.action === 'none' && !this.lockTarget && this.stamina > 2;
    this.sprinting = !!canSprint;
    let speed = walking ? MOVEMENT.walkSpeed : this.sprinting ? MOVEMENT.sprintSpeed : MOVEMENT.runSpeed;
    if (this.action === 'block') speed = MOVEMENT.walkSpeed;
    if (this.lockTarget && !this.sprinting) speed *= 0.82;
    if (this.action === 'attack1' || this.action === 'attack2') speed = 0.8;
    let desired = moveDir.scale(hasMove ? speed : 0);
    if (this.action === 'dodge') {
      const p = this.actionTime / this.actionDur;
      desired = this.dodgeDir.scale(MOVEMENT.dodgeSpeed * (1 - p * 0.7));
    }

    // ---------- stamina ----------
    if (this.sprinting) {
      this.stamina = Math.max(0, this.stamina - STAMINA.sprintPerSec * dt);
      this.staminaDelay = STAMINA.regenDelay * 0.5;
    } else if (this.action === 'block') {
      this.staminaDelay = Math.max(this.staminaDelay, 0.2);
    }
    this.staminaDelay -= dt;
    if (this.staminaDelay <= 0) this.stamina = Math.min(this.maxStamina, this.stamina + STAMINA.regenPerSec * dt);
    this.posture = Math.max(0, this.posture - 12 * dt);
    this.mana = Math.min(this.maxMana, this.mana + 1.5 * dt);

    // ---------- physics step (Havok character controller) ----------
    const down = new Vector3(0, -1, 0);
    this.support = this.cc.checkSupport(dt, down);
    this.grounded = this.support.supportedState === CharacterSupportedState.SUPPORTED;
    const up = Vector3.Up();
    const gravity = new Vector3(0, -MOVEMENT.gravity, 0);
    const cur = this.cc.getVelocity();
    const fwdWorld = this.facing;
    let out: Vector3;
    if (this.grounded && this.wantJump && this.action !== 'dodge' && this.spend(STAMINA.jumpCost)) {
      const u = Math.sqrt(2 * MOVEMENT.gravity * MOVEMENT.jumpHeight);
      out = new Vector3(desired.x, u, desired.z);
      this.grounded = false;
      this.onAction?.('none');
    } else if (this.grounded) {
      out = this.cc.calculateMovement(dt, fwdWorld, this.support.averageSurfaceNormal, cur, this.support.averageSurfaceVelocity, desired, up);
      out.subtractInPlace(this.support.averageSurfaceVelocity);
      if (out.dot(up) > 1e-3) {
        const len = out.length();
        out.normalizeFromLength(len);
        const horiz = len / this.support.averageSurfaceNormal.dot(up);
        const c = this.support.averageSurfaceNormal.cross(out);
        out = c.cross(up).scale(horiz);
      }
      out.addInPlace(this.support.averageSurfaceVelocity);
    } else {
      const airDesired = desired.scale(1);
      out = this.cc.calculateMovement(dt, fwdWorld, up, cur, Vector3.ZeroReadOnly, airDesired, up);
      out.addInPlace(up.scale(-out.dot(up)));
      out.addInPlace(up.scale(cur.dot(up)));
      out.addInPlace(gravity.scale(dt));
    }
    this.wantJump = false;
    this.cc.setVelocity(out);
    this.cc.integrate(dt, this.support, gravity);
    this.velocity.copyFrom(this.cc.getVelocity());

    // ---------- facing ----------
    let wantYaw = this.yaw;
    if (this.action === 'dodge') wantYaw = Math.atan2(this.dodgeDir.x, this.dodgeDir.z);
    else if (this.lockTarget) {
      const t = this.lockTarget.aimPoint;
      wantYaw = Math.atan2(t.x - this.position.x, t.z - this.position.z);
    } else if (this.action === 'attack1' || this.action === 'attack2' || this.action === 'block') {
      if (hasMove) wantYaw = Math.atan2(moveDir.x, moveDir.z);
    } else if (hasMove) wantYaw = Math.atan2(moveDir.x, moveDir.z);
    const turn = this.action === 'dodge' ? 30 : MOVEMENT.turnRate;
    this.yaw += angleDelta(this.yaw, wantYaw) * (1 - Math.exp(-dt * turn));

    // lock validity
    if (this.lockTarget && (!this.lockTarget.alive || Vector3.Distance(this.lockTarget.aimPoint, this.position) > 34)) this.lockTarget = null;

    // ---------- animation ----------
    this.syncModel();
    const hv = new Vector3(this.velocity.x, 0, this.velocity.z);
    const hs = hv.length();
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    const local = hs > 0.2 ? { x: (hv.x * cy - hv.z * sy) / hs, z: (hv.x * sy + hv.z * cy) / hs } : { x: 0, z: 0 };
    const actionT = this.action === 'block' ? 1 : this.actionDur > 0 ? Math.min(1, this.actionTime / this.actionDur) : 0;
    this.lastAnim = {
      speed: this.action === 'dodge' ? 0 : hs,
      localMove: local,
      grounded: this.grounded,
      verticalVel: this.velocity.y,
      sprinting: this.sprinting,
      action: this.action,
      actionT,
    };
    this.anim.update(dt, this.lastAnim);
    this.model.update(dt);

    // footsteps
    if (this.grounded && hs > 1 && this.action !== 'dodge') {
      this.stepAcc += hs * dt;
      const stride = this.sprinting ? 1.05 : 0.85;
      if (this.stepAcc > stride) { this.stepAcc = 0; this.onFootstep?.(); }
    }
    void this.lastStepPhase;
  }

  get facing(): Vector3 { return new Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }

  private syncModel(): void {
    const p = this.cc.getPosition();
    this.position.set(p.x, p.y - MOVEMENT.capsuleHeight / 2, p.z);
    this.model.root.position.copyFrom(this.position);
    this.model.root.rotationQuaternion = Quaternion.RotationYawPitchRoll(this.yaw, 0, 0);
  }

  private resolveSwing(targets: Targetable[]): void {
    const reach = 2.3;
    const f = this.facing;
    const origin = this.position.add(new Vector3(0, 1.2, 0));
    for (const t of targets) {
      if (!t.alive) continue;
      const to = t.aimPoint.subtract(origin);
      to.y *= 0.5;
      const d = to.length();
      if (d > reach + t.radius) continue;
      const dot = Vector3.Dot(to.normalizeToNew(), f);
      if (dot < 0.25 && d > 0.9) continue;
      t.onHit(f);
      this.onHit?.(t);
    }
  }

  private toggleLock(targets: Targetable[], cam: ThirdPersonCamera): void {
    if (this.lockTarget) { this.lockTarget = null; return; }
    let best: Targetable | null = null, bestScore = Infinity;
    const cf = cam.forward;
    for (const t of targets) {
      if (!t.alive) continue;
      const to = t.aimPoint.subtract(this.position);
      const d = to.length();
      if (d > 30) continue;
      to.y = 0;
      const dot = Vector3.Dot(to.normalize(), cf);
      if (dot < 0.2) continue;
      const score = d * (2 - dot);
      if (score < bestScore) { bestScore = score; best = t; }
    }
    this.lockTarget = best;
  }
}
