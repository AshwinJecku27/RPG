import { Quaternion, Vector3, type Scene } from '@babylonjs/core';
import { CharacterModel } from './CharacterModel';
import { CharacterAnimator, type ActionKind } from './CharacterAnimator';
import { APPEARANCES, type Appearance } from '../data/appearances';
import { CLASSES } from '../data/classes';
import type { ClassId } from '../data/types';
import { NET } from '../data/net';
import { angleDelta } from '../core/ThirdPersonCamera';
import { StatusSet, type Actor, type HitInfo, type HitResult, type Team } from '../combat/Actor';
import type { Aid } from '../combat/CombatWorld';

/** Player snapshot as sent over the wire (short keys keep messages small). */
export interface PlayerSnap {
  t: 's';
  ts: number;
  x: number; y: number; z: number; yw: number;
  a: ActionKind; at: number;
  sp: number; lx: number; lz: number; g: number; vy: number; sr: number;
  hp: number; mhp: number;
  /** full fields, sent every few snapshots */
  nm?: string; cls?: ClassId | null; lv?: number; wm?: Appearance['weapon']; om?: Appearance['offhand']; tn?: [number, number, number] | null;
  pvp?: number; pt?: string | null; zn?: string; ttl?: string;
  mount?: string | null;
}

interface Buffered { ts: number; x: number; y: number; z: number; yw: number; s: PlayerSnap }

/** Another player: interpolated ~100 ms behind their snapshots, animated with the same procedural animator. */
export class RemotePlayer implements Actor {
  /** routes hits/aid on another player to the client that owns it (set by the game) */
  static route: ((r: RemotePlayer, hit: HitInfo) => HitResult) | null = null;
  static routeAid: ((r: RemotePlayer, a: Aid) => void) | null = null;
  readonly kind = 'remote' as const;
  team: Team = 'players';
  posture = 0;
  maxPosture = 100;
  armor = 0;
  readonly statuses = new StatusSet();
  readonly local = false;
  targetable = true;
  receive(hit: HitInfo): HitResult { this.model.flash(); return RemotePlayer.route?.(this, hit) ?? { kind: 'hit', dealt: hit.amount, killed: false }; }
  aid(a: Aid): void { RemotePlayer.routeAid?.(this, a); }
  push(): void { /* their client moves them */ }
  actionNow: string = 'none';
  model: CharacterModel;
  anim: CharacterAnimator;
  readonly position = new Vector3();
  readonly aimPoint = new Vector3();
  readonly radius = 0.45;
  yaw = 0;
  name = 'Traveller';
  cls: ClassId | null = null;
  level = 1;
  hp = 100;
  maxHp = 100;
  pvp = true;
  party: string | null = null;
  zone = '';
  title = '';
  weaponModel: string = 'none';
  alive = true;
  lastSeen = performance.now();
  private buf: Buffered[] = [];
  private offset = Infinity;
  private latest: PlayerSnap | null = null;
  private lookKey = '';

  constructor(private scene: Scene, readonly id: string) {
    this.model = new CharacterModel(scene, APPEARANCES.castaway, `remote_${id}`);
    this.anim = new CharacterAnimator(this.model);
  }

  pushSnap(s: PlayerSnap): void {
    const now = performance.now() / 1000;
    this.offset = Math.min(this.offset + 0.0005, now - s.ts);
    this.buf.push({ ts: s.ts, x: s.x, y: s.y, z: s.z, yw: s.yw, s });
    if (this.buf.length > 30) this.buf.shift();
    this.latest = s;
    this.lastSeen = performance.now();
    this.hp = s.hp; this.maxHp = s.mhp;
    this.alive = s.hp > 0;
    this.actionNow = s.a;
    if (s.nm !== undefined) {
      this.name = s.nm;
      this.level = s.lv ?? this.level;
      this.pvp = !!s.pvp;
      this.party = s.pt ?? null;
      this.zone = s.zn ?? '';
      this.title = s.ttl ?? '';
      this.weaponModel = s.wm ?? 'none';
      this.setLook(s.cls ?? null, s.wm ?? 'none', s.om ?? 'none', s.tn ?? null);
    }
  }

  private setLook(cls: ClassId | null, wm: NonNullable<Appearance['weapon']>, om: NonNullable<Appearance['offhand']>, tint: [number, number, number] | null): void {
    if (cls !== this.cls || !this.lookKey) {
      this.cls = cls;
      const look = cls ? CLASSES[cls].look : APPEARANCES.castaway;
      const scaling = this.model.root.position.clone();
      this.model.dispose();
      this.model = new CharacterModel(this.scene, look, `remote_${this.id}_${cls ?? 'none'}`);
      this.model.root.position.copyFrom(scaling);
      this.anim = new CharacterAnimator(this.model);
      this.onRebuilt?.(this.model);
    }
    const key = `${wm}|${om}|${tint?.join() ?? ''}`;
    if (key !== this.lookKey) {
      this.lookKey = key;
      this.model.setGear(wm, om, tint ?? undefined);
      this.onRebuilt?.(this.model);
    }
  }

  onRebuilt: ((m: CharacterModel) => void) | null = null;

  update(dt: number): void {
    if (!this.latest) return;
    const now = performance.now() / 1000;
    const renderTs = now - this.offset - NET.interpDelay;
    let a = this.buf[0], b = this.buf[this.buf.length - 1];
    for (let i = 0; i < this.buf.length - 1; i++) {
      if (this.buf[i].ts <= renderTs && this.buf[i + 1].ts >= renderTs) { a = this.buf[i]; b = this.buf[i + 1]; break; }
    }
    let x: number, y: number, z: number, yw: number;
    if (renderTs >= b.ts) {
      // extrapolate a little, then hold
      const ex = Math.min(0.15, renderTs - b.ts);
      const s = b.s;
      const vx = Math.sin(s.yw) * 0, vz = 0;
      x = b.x + vx * ex; y = b.y; z = b.z + vz * ex; yw = b.yw;
    } else if (renderTs <= a.ts) {
      x = a.x; y = a.y; z = a.z; yw = a.yw;
    } else {
      const k = (renderTs - a.ts) / Math.max(1e-4, b.ts - a.ts);
      x = a.x + (b.x - a.x) * k; y = a.y + (b.y - a.y) * k; z = a.z + (b.z - a.z) * k;
      yw = a.yw + angleDelta(a.yw, b.yw) * k;
    }
    // snap on teleports
    if (Vector3.DistanceSquared(this.position, new Vector3(x, y, z)) > 400) this.position.set(x, y, z);
    this.position.set(x, y, z);
    this.yaw = yw;
    this.model.root.position.copyFrom(this.position);
    this.model.root.rotationQuaternion = Quaternion.RotationYawPitchRoll(this.yaw, 0, 0);
    this.aimPoint.set(x, y + 1.3, z);
    const s = (renderTs >= b.ts ? b.s : a.s);
    this.anim.update(dt, {
      speed: s.sp, localMove: { x: s.lx, z: s.lz }, grounded: !!s.g, verticalVel: s.vy, sprinting: !!s.sr,
      action: this.alive ? s.a : 'dead', actionT: s.at,
    });
    this.model.update(dt);
  }

  dispose(): void { this.model.dispose(); }
}
