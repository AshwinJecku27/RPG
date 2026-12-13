import type { Vector3 } from '@babylonjs/core';
import type { DamageType, Mods, StatId, StatusId } from '../data/types';
import { STATUSES } from '../data/statuses';

export type Team = 'players' | 'enemies' | 'neutral';
export type ActorKind = 'player' | 'remote' | 'enemy' | 'boss' | 'pet' | 'summon' | 'dummy' | 'remotepet';

/** A resolved hit travelling from attacker to victim. Amounts are final (after attacker bonuses, before victim defence). */
export interface HitInfo {
  amount: number;
  posture: number;
  dtype: DamageType;
  crit: boolean;
  /** horizontal direction attacker → victim */
  dir: { x: number; z: number };
  knock: number;
  status?: StatusId;
  statusDur?: number;
  statusMag?: number;
  /** DoT power of the applier */
  power: number;
  sourceId: string;
  sourceName: string;
  sourceKind: 'player' | 'enemy' | 'pet' | 'summon' | 'env';
  ranged: boolean;
  unblockable?: boolean;
  unparryable?: boolean;
  /** attacker level (for armour) */
  level: number;
  pvp?: boolean;
  /** ability id, for damage numbers / logs */
  ability?: string;
}

export interface HitResult { kind: 'hit' | 'blocked' | 'parried' | 'dodged' | 'immune' | 'absorbed'; dealt: number; killed: boolean }

/** What the damage formula needs from an attacker. */
export interface AttackerStats {
  id: string;
  name: string;
  kind: HitInfo['sourceKind'];
  team: Team;
  level: number;
  power: number;
  stats: Record<StatId, number>;
  mods: Mods;
  /** Runeblade: Might and Arcana both scale */
  hybrid?: boolean;
  aerial?: boolean;
}

export interface Actor {
  readonly id: string;
  name: string;
  readonly kind: ActorKind;
  team: Team;
  level: number;
  readonly position: Vector3;
  readonly aimPoint: Vector3;
  radius: number;
  yaw: number;
  alive: boolean;
  hp: number;
  maxHp: number;
  posture: number;
  maxPosture: number;
  armor: number;
  statuses: StatusSet;
  /** this client owns the actor's HP (applies hits directly) */
  readonly local: boolean;
  /** player id of the owner for pets/summons */
  owner?: string;
  pvp?: boolean;
  party?: string | null;
  /** can be locked on / targeted */
  targetable: boolean;
  receive(hit: HitInfo): HitResult;
  /** knockback impulse (m/s) */
  push?(dx: number, dz: number, strength: number): void;
}

interface StatusEntry { t: number; dur: number; stacks: number; mag: number; power: number; src: string; tick: number }

/** Active status effects on an actor, with stacking (chill → freeze) and damage over time. */
export class StatusSet {
  readonly list = new Map<StatusId, StatusEntry>();
  /** extra damage-over-time multiplier (talents) applied by the owner of DoTs is folded into power */
  immune: StatusId[] = [];
  /** fires when a status is newly applied (VFX) */
  onApply: ((id: StatusId) => void) | null = null;

  apply(id: StatusId, dur: number, mag = 0, power = 0, src = ''): boolean {
    if (this.immune.includes(id)) return false;
    if ((id === 'stun' || id === 'freeze') && this.has('fortify') && this.mag('fortify') >= 100) return false;
    const def = STATUSES[id];
    const cur = this.list.get(id);
    if (cur) {
      cur.t = Math.max(cur.t, dur);
      cur.dur = Math.max(cur.dur, dur);
      cur.stacks = Math.min(def.maxStacks, cur.stacks + 1);
      cur.mag = Math.max(cur.mag, mag);
      cur.power = Math.max(cur.power, power);
      cur.src = src || cur.src;
    } else {
      this.list.set(id, { t: dur, dur, stacks: 1, mag, power, src, tick: 0 });
      this.onApply?.(id);
    }
    const e = this.list.get(id)!;
    if (def.stacksTo && e.stacks >= def.stacksTo.stacks) {
      this.list.delete(id);
      this.apply(def.stacksTo.status, def.stacksTo.duration, 0, power, src);
    }
    return true;
  }

  has(id: StatusId): boolean { return this.list.has(id); }
  stacks(id: StatusId): number { return this.list.get(id)?.stacks ?? 0; }
  mag(id: StatusId): number { return this.list.get(id)?.mag ?? 0; }
  remove(id: StatusId): void { this.list.delete(id); }
  clear(): void { this.list.clear(); }
  remaining(id: StatusId): number { return this.list.get(id)?.t ?? 0; }

  get disabled(): boolean { return this.has('stun') || this.has('freeze'); }
  get speedMul(): number {
    let m = 1;
    for (const [id] of this.list) { const s = STATUSES[id].speedMul; if (s !== undefined) m *= s; }
    return m;
  }

  /** Advance timers; returns DoT damage this frame (already summed). */
  update(dt: number, dotMul = 1): { dot: number; type: StatusId | null } {
    let dot = 0;
    let type: StatusId | null = null;
    for (const [id, e] of this.list) {
      e.t -= dt;
      const def = STATUSES[id];
      if (def.dps && e.power > 0) {
        e.tick += dt;
        if (e.tick >= 0.5) {
          e.tick -= 0.5;
          dot += def.dps * e.power * 0.5 * e.stacks * dotMul;
          type = id;
        }
      }
      if (id === 'regen') { /* handled by owner */ }
      if (e.t <= 0) this.list.delete(id);
    }
    return { dot, type };
  }

  /** compact list for UI / network */
  summary(): { id: StatusId; t: number; dur: number; stacks: number }[] {
    return [...this.list].map(([id, e]) => ({ id, t: e.t, dur: e.dur, stacks: e.stacks }));
  }
}
