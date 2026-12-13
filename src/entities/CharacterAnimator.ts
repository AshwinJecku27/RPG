import { Vector3 } from '@babylonjs/core';
import { HIP_HEIGHT, type CharacterModel, type JointName } from './CharacterModel';

/**
 * Procedural animation for CharacterModel: idle breathing, walk/run/sprint cycles with
 * strafing, jump/fall, dodge roll, a two-hit light attack string, block and hit reactions.
 * Joint rotations are eased toward per-frame target poses so every transition blends.
 * Rotation conventions (left-handed, model faces +Z): limb X+ swings it backward,
 * spine X+ leans forward, shoulder Z+ swings the right arm outward.
 */
export type ActionKind =
  | 'none' | 'dodge' | 'attack1' | 'attack2' | 'attack3' | 'heavy' | 'thrust' | 'cast' | 'shoot' | 'throw' | 'slam'
  | 'block' | 'parry' | 'hit' | 'stagger' | 'dead' | 'channel' | 'pose' | 'sit' | 'wave';

export interface AnimInput {
  /** horizontal speed, m/s */
  speed: number;
  /** velocity direction in model space (x right, z forward), normalized or zero */
  localMove: { x: number; z: number };
  grounded: boolean;
  verticalVel: number;
  sprinting: boolean;
  action: ActionKind;
  /** 0..1 progress of the current action */
  actionT: number;
}

type Pose = Partial<Record<JointName, [number, number, number]>>;

const JOINTS: JointName[] = [
  'body', 'hips', 'spine', 'chest', 'neck', 'head', 'shoulderR', 'elbowR', 'handR', 'shoulderL', 'elbowL', 'handL',
  'thighR', 'kneeR', 'footR', 'thighL', 'kneeL', 'footL', 'weapon',
];

export class CharacterAnimator {
  private phase = 0;
  private time = Math.random() * 10;
  private landT = 0;
  private wasGrounded = true;
  private bodyY = HIP_HEIGHT;
  private readonly rest = new Map<JointName, Vector3>();
  private target: Record<string, [number, number, number]> = {};
  /** static pose for statues, overrides everything when set */
  staticPose: Pose | null = null;

  constructor(private model: CharacterModel) {
    for (const j of JOINTS) this.rest.set(j, model.joints[j].rotation.clone());
  }

  update(dt: number, inp: AnimInput): void {
    this.time += dt;
    const J = this.model.joints;
    const t = this.target;
    for (const j of JOINTS) {
      const r = this.rest.get(j)!;
      t[j] = [r.x, r.y, r.z];
    }
    if (this.staticPose) {
      this.apply(this.staticPose);
      for (const j of JOINTS) J[j].rotation.set(t[j][0], t[j][1], t[j][2]);
      return;
    }

    if (inp.grounded && !this.wasGrounded && inp.verticalVel < -4) this.landT = 0.22;
    this.wasGrounded = inp.grounded;
    this.landT = Math.max(0, this.landT - dt);

    const run = Math.min(inp.speed / 6.6, 1.6);
    const moving = inp.speed > 0.25;
    let bodyY = HIP_HEIGHT;
    let rate = 14;

    // ---- locomotion layer ----
    if (inp.grounded) {
      const backwards = inp.localMove.z < -0.35;
      const stride = inp.sprinting ? 2.1 : inp.speed > 4 ? 1.75 : 1.05;
      this.phase += (backwards ? -1 : 1) * dt * inp.speed * Math.PI / stride;
      const s = Math.sin(this.phase), c = Math.cos(this.phase);
      if (moving) {
        const amp = 0.35 + 0.35 * Math.min(run, 1.3);
        const yaw = Math.max(-1.0, Math.min(1.0, Math.atan2(inp.localMove.x, Math.abs(inp.localMove.z) + 0.001)));
        t.hips[1] = yaw * 0.8 + s * 0.08;
        t.chest[1] = -yaw * 0.6 - s * 0.14 * run;
        t.thighL[0] = -s * amp;
        t.thighR[0] = s * amp;
        t.kneeL[0] = 0.12 + Math.max(0, c) * amp * 1.5;
        t.kneeR[0] = 0.12 + Math.max(0, -c) * amp * 1.5;
        t.footL[0] = -0.1 * s;
        t.footR[0] = 0.1 * s;
        const arm = 0.25 + 0.5 * Math.min(run, 1.3);
        t.shoulderR[0] = -s * arm;
        t.shoulderL[0] = s * arm;
        t.shoulderR[2] = 0.12;
        t.shoulderL[2] = -0.12;
        t.elbowR[0] = -0.3 - 0.9 * Math.min(run, 1.2);
        t.elbowL[0] = -0.3 - 0.9 * Math.min(run, 1.2);
        const lean = inp.sprinting ? 0.3 : 0.08 * run;
        t.spine[0] = lean;
        t.head[0] = -lean * 0.6;
        bodyY += Math.cos(this.phase * 2) * 0.035 * Math.min(run, 1.3) - 0.02 * run;
      } else {
        // idle: relaxed stance with breathing
        const br = Math.sin(this.time * 1.7);
        t.chest[0] = br * 0.02;
        t.spine[0] = 0.02;
        t.shoulderR[2] = 0.1 + br * 0.015;
        t.shoulderL[2] = -0.1 - br * 0.015;
        t.shoulderR[0] = -0.12;
        t.elbowR[0] = -0.45;
        t.elbowL[0] = -0.25;
        t.thighR[0] = -0.06; t.thighR[2] = 0.05;
        t.thighL[0] = 0.04; t.thighL[2] = -0.06;
        t.kneeR[0] = 0.1; t.kneeL[0] = 0.08;
        t.head[1] = Math.sin(this.time * 0.37) * 0.15;
        bodyY += br * 0.006 - 0.01;
      }
      if (this.landT > 0) {
        const k = this.landT / 0.22;
        bodyY -= 0.16 * k;
        t.thighL[0] -= 0.5 * k; t.thighR[0] -= 0.5 * k;
        t.kneeL[0] += 0.9 * k; t.kneeR[0] += 0.9 * k;
        t.spine[0] += 0.25 * k;
      }
    } else {
      // airborne: tuck going up, reach when falling
      const fall = Math.max(0, Math.min(1, -inp.verticalVel / 10));
      t.thighL[0] = -0.75 + fall * 0.4;
      t.kneeL[0] = 1.1 - fall * 0.5;
      t.thighR[0] = 0.15;
      t.kneeR[0] = 0.5 + fall * 0.2;
      t.shoulderR[2] = 0.5 + fall * 0.5;
      t.shoulderL[2] = -0.5 - fall * 0.5;
      t.shoulderR[0] = -0.3; t.shoulderL[0] = -0.3;
      t.elbowR[0] = -0.6; t.elbowL[0] = -0.6;
      t.spine[0] = 0.1;
      rate = 10;
    }

    // ---- action layer ----
    let roll = 0;
    if (inp.action !== 'dead') this.deadT = 0;
    const a = inp.actionT;
    switch (inp.action) {
      case 'dodge': {
        const p = Math.min(1, a / 0.85);
        const tuck = Math.sin(Math.PI * Math.min(1, a * 1.05));
        roll = p * Math.PI * 2;
        bodyY = HIP_HEIGHT - 0.42 * tuck;
        t.spine[0] = 0.55 * tuck;
        t.neck[0] = 0.4 * tuck;
        t.thighL[0] = t.thighR[0] = -1.5 * tuck;
        t.kneeL[0] = t.kneeR[0] = 2.0 * tuck;
        t.shoulderR[0] = t.shoulderL[0] = -1.1 * tuck;
        t.elbowR[0] = t.elbowL[0] = -1.3 * tuck;
        t.hips[1] = 0; t.chest[1] = 0;
        rate = 40;
        break;
      }
      case 'attack1':
      case 'attack2': {
        const first = inp.action === 'attack1';
        // windup 0..0.3, active 0.3..0.55, recover 0.55..1
        const wind = smooth(0, 0.3, a);
        const strike = smooth(0.28, 0.55, a);
        const rec = smooth(0.6, 1, a);
        const w = wind * (1 - rec);
        if (first) {
          t.shoulderR[0] = lerp(-0.2, -2.5, wind) + (2.0) * strike;
          t.shoulderR[2] = lerp(0.1, 0.55, wind) - 1.0 * strike;
          t.elbowR[0] = lerp(-0.4, -1.1, wind) + 0.9 * strike;
          t.chest[1] = lerp(0, -0.45, wind) + 0.9 * strike;
          t.spine[0] = 0.05 + 0.2 * strike;
        } else {
          t.shoulderR[0] = -1.35 * w;
          t.shoulderR[2] = lerp(0.2, 1.35, wind) - 2.3 * strike;
          t.elbowR[0] = -0.7 * w + 0.4 * strike;
          t.chest[1] = lerp(0, -0.7, wind) + 1.4 * strike;
          t.spine[0] = 0.1;
        }
        // blend back to locomotion pose during recovery
        for (const j of ['shoulderR', 'elbowR', 'chest', 'spine'] as JointName[]) {
          const r = this.rest.get(j)!;
          t[j][0] = lerp(t[j][0], r.x, rec);
          t[j][1] = lerp(t[j][1], r.y, rec);
          t[j][2] = lerp(t[j][2], r.z, rec);
        }
        t.shoulderL[0] = -0.4 * w; t.shoulderL[2] = -0.35 * w; t.elbowL[0] = -1.0 * w;
        if (!moving) {
          t.thighR[0] = -0.35 * w; t.kneeR[0] = 0.35 * w; t.thighL[0] = 0.3 * w; t.kneeL[0] = 0.3 * w;
          bodyY -= 0.08 * w;
        }
        rate = 30;
        break;
      }
      case 'attack3': {
        // overhead finisher chop
        const wind = smooth(0, 0.38, a), strike = smooth(0.36, 0.56, a), rec = smooth(0.62, 1, a);
        const w = wind * (1 - rec);
        t.shoulderR[0] = lerp(-0.2, -3.0, wind) + 2.9 * strike;
        t.shoulderR[2] = 0.25 * w;
        t.elbowR[0] = lerp(-0.3, -0.9, wind) + 0.8 * strike;
        t.shoulderL[0] = lerp(-0.2, -2.6, wind) + 2.4 * strike; t.elbowL[0] = -0.6 * w;
        t.spine[0] = -0.2 * wind + 0.55 * strike;
        t.chest[1] = 0;
        for (const j of ['shoulderR', 'elbowR', 'shoulderL', 'spine'] as JointName[]) this.blendRest(j, rec);
        t.thighR[0] = -0.5 * w; t.kneeR[0] = 0.5 * w; t.thighL[0] = 0.35 * w;
        bodyY -= 0.12 * strike * (1 - rec);
        rate = 32;
        break;
      }
      case 'heavy': {
        const wind = smooth(0, 0.45, a), strike = smooth(0.45, 0.62, a), rec = smooth(0.66, 1, a);
        const w = wind * (1 - rec);
        t.shoulderR[0] = -1.4 * w;
        t.shoulderR[2] = lerp(0.2, 1.6, wind) - 2.8 * strike;
        t.elbowR[0] = -0.5 * w;
        t.shoulderL[0] = -1.0 * w; t.shoulderL[2] = lerp(0, 0.8, wind) - 1.2 * strike;
        t.chest[1] = lerp(0, -1.1, wind) + 2.0 * strike;
        t.hips[1] = -0.3 * wind + 0.5 * strike;
        t.spine[0] = 0.15 + 0.15 * strike;
        for (const j of ['shoulderR', 'elbowR', 'shoulderL', 'chest', 'hips'] as JointName[]) this.blendRest(j, rec);
        t.thighR[0] = -0.45 * w; t.kneeR[0] = 0.5 * w; t.thighL[0] = 0.35 * w; t.kneeL[0] = 0.3 * w;
        bodyY -= 0.12 * w;
        rate = 26;
        break;
      }
      case 'thrust': {
        const wind = smooth(0, 0.3, a), strike = smooth(0.28, 0.45, a), rec = smooth(0.55, 1, a);
        const w = wind * (1 - rec);
        t.shoulderR[0] = lerp(-0.4, -0.6, wind) - 0.9 * strike;
        t.elbowR[0] = lerp(-0.4, -1.8, wind) + 1.6 * strike;
        t.shoulderR[2] = 0.15;
        t.chest[1] = lerp(0, 0.5, wind) - 0.7 * strike;
        t.shoulderL[0] = -1.1 * w; t.elbowL[0] = -1.4 * w;
        t.spine[0] = 0.1 + 0.25 * strike;
        for (const j of ['shoulderR', 'elbowR', 'chest', 'spine'] as JointName[]) this.blendRest(j, rec);
        t.thighR[0] = -0.6 * strike * (1 - rec); t.kneeR[0] = 0.6 * strike * (1 - rec); t.thighL[0] = 0.4 * strike * (1 - rec);
        bodyY -= 0.1 * strike * (1 - rec);
        rate = 34;
        break;
      }
      case 'cast': {
        const up = smooth(0, 0.35, a), rec = smooth(0.65, 1, a);
        const w = up * (1 - rec);
        t.shoulderR[0] = -1.55 * w; t.elbowR[0] = -0.25 * w; t.shoulderR[2] = -0.15 * w;
        t.shoulderL[0] = -1.45 * w; t.elbowL[0] = -0.35 * w; t.shoulderL[2] = 0.15 * w;
        t.spine[0] = 0.08 - 0.12 * w; t.head[0] = -0.1 * w;
        rate = 24;
        break;
      }
      case 'shoot': {
        const draw = smooth(0, 0.45, a), rel = smooth(0.55, 0.62, a), rec = smooth(0.7, 1, a);
        const w = draw * (1 - rec);
        t.shoulderL[0] = -1.55 * w; t.shoulderL[1] = -0.1 * w; t.elbowL[0] = -0.05 * w;
        t.shoulderR[0] = -1.45 * w; t.shoulderR[1] = 0.4 * w; t.shoulderR[2] = -0.5 * w;
        t.elbowR[0] = (-2.3 + 1.2 * rel) * w;
        t.chest[1] = -0.55 * w; t.head[1] = 0.5 * w; t.hips[1] = -0.15 * w;
        rate = 26;
        break;
      }
      case 'throw': {
        const wind = smooth(0, 0.35, a), strike = smooth(0.35, 0.5, a), rec = smooth(0.55, 1, a);
        const w = wind * (1 - rec);
        t.shoulderR[0] = lerp(0, -2.6, wind) + 1.6 * strike; t.elbowR[0] = -1.2 * w + 0.9 * strike;
        t.shoulderR[2] = 0.3 * w;
        t.chest[1] = -0.5 * wind + 0.9 * strike;
        t.shoulderL[0] = -1.0 * w;
        for (const j of ['shoulderR', 'elbowR', 'chest'] as JointName[]) this.blendRest(j, rec);
        rate = 30;
        break;
      }
      case 'slam': {
        const up = smooth(0, 0.4, a), down = smooth(0.4, 0.55, a), rec = smooth(0.62, 1, a);
        const w = up * (1 - rec);
        t.shoulderR[0] = (-2.9 + 2.6 * down) * w; t.shoulderL[0] = (-2.9 + 2.6 * down) * w;
        t.elbowR[0] = -0.4 * w; t.elbowL[0] = -0.4 * w;
        t.spine[0] = (-0.25 + 0.75 * down) * w;
        t.thighR[0] = t.thighL[0] = -0.7 * down * (1 - rec); t.kneeR[0] = t.kneeL[0] = 1.1 * down * (1 - rec);
        bodyY -= 0.28 * down * (1 - rec);
        rate = 28;
        break;
      }
      case 'parry': {
        const k = Math.sin(Math.PI * Math.min(1, a));
        t.shoulderR[0] = -1.6 * k; t.shoulderR[2] = -0.6 * k; t.elbowR[0] = -1.2 * k;
        t.shoulderL[0] = -0.9 * k; t.elbowL[0] = -1.4 * k;
        t.chest[1] = 0.45 * k; t.spine[0] = -0.1 * k;
        rate = 40;
        break;
      }
      case 'stagger': {
        const k = Math.sin(Math.PI * Math.min(1, a));
        t.spine[0] = -0.45 * k + Math.sin(this.time * 9) * 0.06; t.head[0] = 0.35 * k; t.neck[0] = 0.2 * k;
        t.shoulderR[2] = 0.7 * k; t.shoulderL[2] = -0.7 * k; t.shoulderR[0] = 0.3 * k; t.shoulderL[0] = 0.3 * k;
        t.thighL[0] = -0.3 * k; t.kneeL[0] = 0.6 * k; t.kneeR[0] = 0.4 * k;
        bodyY -= 0.12 * k;
        rate = 18;
        break;
      }
      case 'dead': {
        this.deadT = Math.min(1, this.deadT + dt * 2.2);
        const k = smooth(0, 1, this.deadT);
        roll = -1.42 * k;
        bodyY = lerp(HIP_HEIGHT, 0.2, k);
        t.shoulderR[2] = 1.2 * k; t.shoulderL[2] = -1.2 * k; t.elbowR[0] = -0.3; t.elbowL[0] = -0.4;
        t.thighR[0] = -0.2 * k; t.kneeR[0] = 0.3 * k; t.thighL[0] = 0.1; t.head[1] = 0.4 * k;
        rate = 8;
        break;
      }
      case 'channel': {
        t.shoulderR[0] = -2.6; t.shoulderL[0] = -2.6; t.shoulderR[2] = 0.35; t.shoulderL[2] = -0.35;
        t.elbowR[0] = -0.2; t.elbowL[0] = -0.2; t.head[0] = -0.4; t.spine[0] = -0.1;
        rate = 12;
        break;
      }
      case 'sit':
        bodyY = 0.5; t.thighR[0] = t.thighL[0] = -1.5; t.kneeR[0] = t.kneeL[0] = 1.5; t.spine[0] = 0.1;
        t.shoulderR[0] = -0.3; t.elbowR[0] = -0.8; t.shoulderL[0] = -0.3; t.elbowL[0] = -0.8;
        rate = 8;
        break;
      case 'wave': {
        t.shoulderR[0] = -0.4; t.shoulderR[2] = 2.4 + Math.sin(this.time * 7) * 0.3; t.elbowR[0] = -0.5;
        rate = 14;
        break;
      }
      case 'block':
        t.shoulderR[0] = -1.25; t.shoulderR[2] = -0.35; t.elbowR[0] = -1.25;
        t.shoulderL[0] = -1.1; t.shoulderL[2] = 0.3; t.elbowL[0] = -1.5;
        t.spine[0] = 0.12; t.chest[1] = 0.25;
        bodyY -= 0.06;
        rate = 26;
        break;
      case 'hit': {
        const k = Math.sin(Math.PI * Math.min(1, a));
        t.spine[0] = -0.35 * k; t.head[0] = -0.3 * k;
        t.shoulderR[2] += 0.5 * k; t.shoulderL[2] -= 0.5 * k;
        rate = 30;
        break;
      }
      default:
        break;
    }

    // ---- apply with exponential easing ----
    const kk = 1 - Math.exp(-rate * dt);
    for (const j of JOINTS) {
      if (j === 'body') continue;
      const node = J[j];
      const tg = t[j];
      node.rotation.x += (tg[0] - node.rotation.x) * kk;
      node.rotation.y += (tg[1] - node.rotation.y) * kk;
      node.rotation.z += (tg[2] - node.rotation.z) * kk;
    }
    this.bodyY += (bodyY - this.bodyY) * (inp.action === 'dodge' || inp.action === 'dead' ? 1 : kk);
    J.body.position.y = this.bodyY;
    J.body.rotation.x = roll;
  }

  private deadT = 0;
  private blendRest(j: JointName, k: number): void {
    const r = this.rest.get(j)!, t = this.target[j];
    t[0] = lerp(t[0], r.x, k); t[1] = lerp(t[1], r.y, k); t[2] = lerp(t[2], r.z, k);
  }

  private apply(p: Pose): void {
    for (const k in p) {
      const v = p[k as JointName]!;
      this.target[k] = [v[0], v[1], v[2]];
    }
  }

  /** Snap straight to the current target (no easing) — for statues and spawns. */
  snap(): void {
    for (const j of JOINTS) {
      const tg = this.target[j];
      if (tg) this.model.joints[j].rotation.set(tg[0], tg[1], tg[2]);
    }
  }
}

function lerp(a: number, b: number, t: number): number { return a + (b - a) * t; }
function smooth(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/** Heroic statue poses for the Pentarchy. */
export const STATUE_POSES: Record<string, Pose> = {
  areon: { shoulderR: [-2.6, 0, 0.2], elbowR: [-0.3, 0, 0], shoulderL: [-0.9, 0, -0.4], elbowL: [-1.2, 0, 0], thighR: [-0.4, 0, 0], kneeR: [0.4, 0, 0], thighL: [0.25, 0, 0], spine: [0.05, 0, 0], head: [-0.15, 0.2, 0] },
  lyssa: { shoulderL: [-1.55, -0.1, 0], elbowL: [0, 0, 0], shoulderR: [-1.4, 0.4, -0.6], elbowR: [-2.2, 0, 0], chest: [0, -0.5, 0], head: [0, -0.5, 0], thighR: [0.25, 0, 0.1], thighL: [-0.25, 0, -0.1] },
  theonis: { shoulderR: [-0.5, 0, 0.25], elbowR: [-1.1, 0, 0], shoulderL: [-2.2, 0, -0.6], elbowL: [-0.3, 0, 0], head: [-0.25, 0, 0], thighL: [-0.15, 0, 0] },
  kharon_vel: { shoulderR: [-1.5, 0, 0.05], elbowR: [-0.1, 0, 0], shoulderL: [-0.6, 0, -0.25], elbowL: [-1.6, 0, 0], spine: [0.15, 0, 0], thighR: [-0.6, 0, 0], kneeR: [0.8, 0, 0], thighL: [0.45, 0, 0], kneeL: [0.25, 0, 0] },
  astraia: { shoulderL: [-2.8, 0, -0.3], elbowL: [-0.2, 0, 0], shoulderR: [-0.3, 0, 0.6], elbowR: [-0.3, 0, 0], head: [-0.45, 0, 0], spine: [-0.08, 0, 0], thighR: [0.2, 0, 0.05] },
};
