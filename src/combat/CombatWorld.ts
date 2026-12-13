import { Vector3, type Mesh, type Scene } from '@babylonjs/core';
import type { Actor, AttackerStats, HitInfo, HitResult } from './Actor';
import { computeDamage, hasSpecial, onHitsOf } from './damage';
import { Vfx, VISUAL_COLOR } from './Vfx';
import { COMBAT } from '../data/combat';
import type { DamageType, Effect, FxVisual, StatusId } from '../data/types';
import type { RGB } from '../data/zones';

/** Support effects travel separately from hits: heals, shields, statuses, revives. */
export interface Aid { heal?: number; shield?: { amount: number; dur: number }; status?: { id: StatusId; dur: number; mag?: number }; revive?: boolean; from: string; fromName: string }

/** Everything an effect needs from whoever casts it (player, enemy, pet, summon, remote replay). */
export interface Caster {
  actor: Actor;
  stats(): AttackerStats;
  /** current target (lock-on or soft target) */
  target(): Actor | null;
  /** where a ground-targeted effect lands if there is no target */
  aimPoint(): Vector3;
  color: RGB;
  dash?(dir: Vector3, dist: number, dur: number, iframes: boolean): void;
  teleport?(pos: Vector3, yaw?: number): void;
  leap?(to: Vector3, dur: number): void;
  resource?(r: { rune?: number; stamina?: number; mana?: number }): void;
  summon?(kind: string, count: number, duration: number, power: number): void;
  onDealt?(target: Actor, hit: HitInfo, res: HitResult): void;
}

export interface CastOpts {
  ability?: string;
  bonus?: number;
  critBonus?: number;
  /** replay from another client: draw only, never deal damage */
  visualOnly?: boolean;
  /** override yaw / origin (enemy attacks replayed remotely) */
  yaw?: number;
  /** aim direction pitch (ranged) as a world point */
  aimAt?: Vector3;
  unparryable?: boolean;
  /** extra scale for AoE radii */
  radiusMul?: number;
}

interface Projectile {
  mesh: Mesh; pos: Vector3; vel: Vector3; left: number; radius: number; e: Extract<Effect, { kind: 'projectile' }>;
  caster: Caster; o: CastOpts; hit: Set<string>; homing: Actor | null; color: RGB; visual: FxVisual; gravity: number; age: number;
}
interface Trap { pos: Vector3; radius: number; until: number; e: Extract<Effect, { kind: 'trap' }>; caster: Caster; o: CastOpts; arm: number }
interface Barrier { pos: Vector3; radius: number; until: number; team: string; blocks: boolean }
interface Timer { at: number; fn: () => void }

const tmp = new Vector3();

/**
 * The effects engine: every weapon swing, ability, enemy attack and boss move is a list of Effects executed here.
 * It owns the actor registry, projectiles, traps, barriers and delayed/ticking areas. Hits are resolved by the
 * victim (`Actor.receive`), so dodge i-frames, parries and blocks always use the victim's own state; network
 * actors forward hits to whoever owns them.
 */
export class CombatWorld {
  readonly actors = new Map<string, Actor>();
  readonly vfx: Vfx;
  private projectiles: Projectile[] = [];
  private traps: Trap[] = [];
  private barriers: Barrier[] = [];
  private timers: Timer[] = [];
  time = 0;
  night = false;
  /** id of this client's player (numbers are only shown for things that involve it) */
  localId = '';
  groundAt: (x: number, z: number, y: number) => number = () => 0;
  hostile: (a: Actor, b: Actor) => boolean = (a, b) => a.team !== b.team && a.team !== 'neutral' && b.team !== 'neutral';
  onNumber: ((pos: Vector3, text: string, kind: 'dmg' | 'crit' | 'heal' | 'taken' | 'xp' | 'info' | 'parry' | 'block') => void) | null = null;
  onLocalHit: ((heavy: boolean, crit: boolean) => void) | null = null;
  onSound: ((s: 'hit' | 'crit' | 'block' | 'parry' | 'boom' | 'zap' | 'shoot' | 'magic', pos: Vector3) => void) | null = null;

  constructor(readonly scene: Scene) {
    this.vfx = new Vfx(scene);
  }

  add(a: Actor): void { this.actors.set(a.id, a); }
  remove(id: string): void { this.actors.delete(id); }

  // ------------------------------------------------------------------ queries
  hostilesNear(caster: Actor, center: Vector3, radius: number, vert = 4): Actor[] {
    const out: Actor[] = [];
    for (const a of this.actors.values()) {
      if (!a.alive || a === caster || !a.targetable || !this.hostile(caster, a)) continue;
      const dx = a.position.x - center.x, dz = a.position.z - center.z;
      const r = radius + a.radius;
      if (dx * dx + dz * dz > r * r) continue;
      if (Math.abs(a.position.y - center.y) > vert + a.radius * 2) continue;
      out.push(a);
    }
    return out;
  }

  alliesNear(caster: Actor, center: Vector3, radius: number): Actor[] {
    const out: Actor[] = [];
    for (const a of this.actors.values()) {
      if (a.team !== caster.team || this.hostile(caster, a)) continue;
      if (a.kind !== 'player' && a.kind !== 'remote' && a.kind !== 'pet' && a !== caster) continue;
      if (Vector3.DistanceSquared(a.position, center) > radius * radius) continue;
      out.push(a);
    }
    return out;
  }

  nearestHostile(caster: Actor, center: Vector3, range: number, exclude?: Set<string>): Actor | null {
    let best: Actor | null = null, bd = range * range;
    for (const a of this.hostilesNear(caster, center, range)) {
      if (exclude?.has(a.id)) continue;
      const d = Vector3.DistanceSquared(a.position, center);
      if (d < bd) { bd = d; best = a; }
    }
    return best;
  }

  after(sec: number, fn: () => void): void { this.timers.push({ at: this.time + sec, fn }); }

  // ------------------------------------------------------------------ hits
  makeHit(c: Caster, target: Actor | null, mult: number, dtype: DamageType, ranged: boolean, o: CastOpts, posture: number, extra: Partial<HitInfo> = {}): HitInfo {
    const st = c.stats();
    const dist = target ? Vector3.Distance(target.position, c.actor.position) : 0;
    const { amount, crit } = computeDamage(st, mult, target, { dtype, ranged, ability: o.ability, bonus: o.bonus, distance: dist, critBonus: o.critBonus, night: this.night });
    let amt = amount;
    if (c.actor.statuses.has('empower')) amt *= 1 + (c.actor.statuses.mag('empower') || 20) / 100;
    if (c.actor.statuses.has('shaken')) amt *= 0.9;
    const dir = target ? { x: target.position.x - c.actor.position.x, z: target.position.z - c.actor.position.z } : { x: Math.sin(c.actor.yaw), z: Math.cos(c.actor.yaw) };
    const l = Math.hypot(dir.x, dir.z) || 1;
    return {
      amount: amt, posture: posture * (1 + (st.mods.postureDmgPct ?? 0) / 100) * (crit ? 1.25 : 1), dtype, crit, dir: { x: dir.x / l, z: dir.z / l }, knock: 0,
      power: st.power, sourceId: st.id, sourceName: st.name, sourceKind: st.kind, ranged, level: st.level, ability: o.ability,
      unparryable: o.unparryable, ...extra,
    };
  }

  /** Deliver a hit and run the attacker-side follow-ups (numbers, lifesteal, procs, hit-stop). */
  deliver(c: Caster, target: Actor, hit: HitInfo): HitResult {
    if (!target.alive) return { kind: 'immune', dealt: 0, killed: false };
    // on-hit procs from gear and passives
    for (const oh of onHitsOf(c.stats().mods)) {
      if (!hit.status && Math.random() < oh.chance) { hit.status = oh.status; hit.statusDur = oh.duration ?? 3; hit.statusMag = oh.magnitude; }
    }
    if (hasSpecial(c.stats().mods, 'hunters_mark') && !target.statuses.has('mark') && hit.sourceKind === 'player') {
      target.statuses.apply('mark', 10, 0, 0, c.actor.id);
    }
    const res = target.receive(hit);
    const mine = c.actor.id === this.localId || c.actor.owner === this.localId;
    const aim = target.aimPoint;
    if (mine) {
      if (res.kind === 'hit' || res.kind === 'absorbed') {
        this.onNumber?.(aim, `${Math.round(res.dealt)}`, hit.crit ? 'crit' : 'dmg');
        if (c.actor.id === this.localId) this.onLocalHit?.(hit.posture > 25, hit.crit);
      } else if (res.kind === 'blocked') this.onNumber?.(aim, 'Blocked', 'block');
      else if (res.kind === 'parried') this.onNumber?.(aim, 'Parried', 'parry');
      else if (res.kind === 'dodged') this.onNumber?.(aim, 'Dodged', 'info');
    }
    if (res.kind === 'hit' || res.kind === 'blocked') {
      const col = hit.crit ? [1.5, 1.2, 0.5] as RGB : res.kind === 'blocked' ? [1.2, 1.1, 0.8] as RGB : [1.2, 0.9, 0.7] as RGB;
      this.vfx.burst(aim, col, hit.crit ? 18 : 10, { speed: 5, life: 0.3, size: 0.25 });
      this.onSound?.(res.kind === 'blocked' ? 'block' : hit.crit ? 'crit' : 'hit', aim);
      const ls = c.stats().mods.lifestealPct ?? 0;
      if (ls > 0 && res.dealt > 0) this.aid(c, c.actor, { heal: (res.dealt * ls) / 100 / Math.max(1, c.actor.maxHp), from: c.actor.id, fromName: c.actor.name });
    } else if (res.kind === 'parried') {
      this.vfx.burst(aim, [1.6, 1.4, 0.7], 26, { speed: 7, life: 0.35, size: 0.3 });
      this.vfx.ring(aim, 1.6, [1.6, 1.4, 0.7], 0.3, 0.12);
      this.onSound?.('parry', aim);
    }
    c.onDealt?.(target, hit, res);
    return res;
  }

  aid(c: Caster, target: Actor, aid: Aid): void {
    const t = target as Actor & { aid?: (a: Aid) => void };
    t.aid?.(aid);
    if (aid.heal && (target.id === this.localId || c.actor.id === this.localId)) {
      this.onNumber?.(target.aimPoint, `+${Math.round(aid.heal * target.maxHp)}`, 'heal');
    }
  }

  // ------------------------------------------------------------------ cast
  cast(c: Caster, effects: Effect[], o: CastOpts = {}): void {
    for (const e of effects) this.run(c, e, o);
  }

  private yawOf(c: Caster, o: CastOpts): number { return o.yaw ?? c.actor.yaw; }
  private fwd(c: Caster, o: CastOpts): Vector3 { const y = this.yawOf(c, o); return new Vector3(Math.sin(y), 0, Math.cos(y)); }
  private colorOf(c: Caster, v?: FxVisual): RGB { return v && v !== 'slash' ? VISUAL_COLOR[v] : c.color; }

  private run(c: Caster, e: Effect, o: CastOpts): void {
    const me = c.actor;
    const vis = o.visualOnly;
    const rm = o.radiusMul ?? 1;
    switch (e.kind) {
      case 'melee': {
        const yaw = this.yawOf(c, o);
        const origin = me.position.add(new Vector3(0, 1.0, 0));
        const color = this.colorOf(c, e.visual);
        this.vfx.slash(origin, yaw, e.range, e.arc, color, (Math.random() - 0.5) * 0.8);
        if (vis) return;
        const hits = e.hits ?? 1;
        for (let h = 0; h < hits; h++) {
          const doHit = (): void => {
            const f = new Vector3(Math.sin(yaw), 0, Math.cos(yaw));
            for (const t of this.hostilesNear(me, me.position, e.range + 0.3, 3)) {
              tmp.copyFrom(t.position).subtractInPlace(me.position);
              tmp.y = 0;
              const d = tmp.length();
              if (d > 0.9 + t.radius) {
                const ang = Math.acos(Math.max(-1, Math.min(1, Vector3.Dot(tmp.normalize(), f))));
                const allowed = (e.arc / 2) * (Math.PI / 180) + Math.atan2(t.radius, Math.max(0.5, d));
                if (ang > allowed) continue;
              }
              const hit = this.makeHit(c, t, e.damage, e.dtype ?? 'physical', false, o, e.posture ?? 8 * e.damage, { knock: e.knock ?? 0, status: e.status, statusDur: e.statusDur });
              this.deliver(c, t, hit);
            }
          };
          if (h === 0) doHit(); else this.after(h * 0.12, doHit);
        }
        return;
      }
      case 'projectile': {
        const count = e.count ?? 1;
        const spread = ((e.spread ?? 0) * Math.PI) / 180;
        const origin = me.position.add(new Vector3(0, 1.35 * Math.max(1, me.radius / 0.5) ** 0.3, 0));
        origin.addInPlace(this.fwd(c, o).scale(0.6));
        const tgt = c.target();
        let aim = o.aimAt ?? (tgt ? tgt.aimPoint : null);
        if (!aim) aim = origin.add(this.fwd(c, o).scale(e.range));
        const base = aim.subtract(origin);
        const flat = Math.hypot(base.x, base.z);
        const baseYaw = flat > 0.5 ? Math.atan2(base.x, base.z) : this.yawOf(c, o);
        const pitch = Math.atan2(base.y, Math.max(1, flat));
        const visual = e.visual ?? 'bolt';
        const color = this.colorOf(c, visual);
        for (let i = 0; i < count; i++) {
          const yaw = baseYaw + (count > 1 ? -spread / 2 + (spread * i) / (count - 1) : 0);
          const dir = new Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
          const mesh = this.vfx.projectile(visual, color, e.size ?? 1);
          mesh.position.copyFrom(origin);
          this.projectiles.push({
            mesh, pos: origin.clone(), vel: dir.scale(e.speed), left: e.range, radius: e.radius ?? 0.4, e, caster: c, o, hit: new Set(),
            homing: e.homing ? tgt ?? this.nearestHostile(me, origin.add(dir.scale(10)), 14) : null, color, visual, gravity: e.gravity ?? 0, age: 0,
          });
        }
        this.onSound?.(visual === 'arrow' || visual === 'knife' ? 'shoot' : 'magic', origin);
        return;
      }
      case 'aoe': {
        const r = e.radius * rm;
        let center: Vector3;
        if (e.at === 'self') center = me.position.clone();
        else if (e.at === 'target') center = (c.target()?.position ?? c.aimPoint()).clone();
        else center = me.position.add(this.fwd(c, o).scale(e.offset ?? r * 0.8));
        center.y = this.groundAt(center.x, center.z, center.y + 2);
        const visual = e.visual ?? 'void';
        const fire = (tick: number): void => {
          if (e.at === 'self' && tick > 0) { center.copyFrom(me.position); }
          if ((e.ticks ?? 1) > 1) {
            this.vfx.burst(center.add(new Vector3(0, 0.5, 0)), VISUAL_COLOR[visual], 14, { speed: 2.5, up: 1, gravity: 1, life: 0.7, size: 0.6, box: r * 0.5 });
            if (tick === 0) this.vfx.glyph(center, r, VISUAL_COLOR[visual], (e.ticks ?? 1) * (e.interval ?? 0.5), 0.6);
          } else this.vfx.impact(center, r, visual);
          if (tick === 0) this.onSound?.('boom', center);
          if (vis) return;
          for (const t of this.hostilesNear(me, center, r, 3 + r * 0.3)) {
            const hit = this.makeHit(c, t, e.damage, e.dtype ?? (visual === 'earth' ? 'physical' : 'magic'), true, o, e.posture ?? 6 * e.damage,
              { knock: e.knock ?? 0, status: e.status, statusDur: e.statusDur, unblockable: e.unblockable, unparryable: true });
            if (e.pull) {
              const d = new Vector3(center.x - t.position.x, 0, center.z - t.position.z);
              const l = d.length();
              if (l > 0.6) t.push?.(d.x / l, d.z / l, e.pull);
            } else if (e.knock) {
              const d = new Vector3(t.position.x - center.x, 0, t.position.z - center.z);
              const l = d.length() || 1;
              hit.dir = { x: d.x / l, z: d.z / l };
            }
            this.deliver(c, t, hit);
          }
        };
        const delay = e.delay ?? 0;
        if (delay > 0) this.vfx.telegraph(center, r, delay, me.team === 'enemies' ? [1.3, 0.25, 0.12] : [...VISUAL_COLOR[visual]] as RGB);
        const ticks = e.ticks ?? 1;
        for (let i = 0; i < ticks; i++) {
          const at = delay + i * (e.interval ?? 0.5);
          if (at <= 0) fire(i); else this.after(at, () => fire(i));
        }
        return;
      }
      case 'dash': {
        const dir = this.fwd(c, o).scale(e.back ? -1 : 1);
        const start = me.position.clone();
        const dur = Math.max(0.15, e.distance / 30);
        if (!vis) c.dash?.(dir, e.distance, dur, !!e.iframes);
        const color = this.colorOf(c, e.visual ?? 'wind');
        for (let i = 0; i < 6; i++) this.after((dur * i) / 6, () => this.vfx.burst(me.position.add(new Vector3(0, 1, 0)), color, 6, { speed: 1, life: 0.4, size: 0.4, gravity: 0 }));
        if (vis || (!e.damage && !e.status)) return;
        this.after(dur, () => {
          const end = me.position.clone();
          const seg = end.subtract(start);
          const len = Math.max(0.1, seg.length());
          const n = seg.scale(1 / len);
          for (const t of this.hostilesNear(me, Vector3.Lerp(start, end, 0.5), len / 2 + 1.6, 3)) {
            const rel = t.position.subtract(start);
            const along = Math.max(0, Math.min(len, Vector3.Dot(rel, n)));
            const closest = start.add(n.scale(along));
            if (Vector3.Distance(closest, t.position) > 1.6 + t.radius) continue;
            this.deliver(c, t, this.makeHit(c, t, e.damage ?? 0.5, 'physical', false, o, 14, { status: e.status, statusDur: e.statusDur, knock: 3 }));
          }
        });
        return;
      }
      case 'teleport': {
        const from = me.position.clone();
        const tgt = c.target();
        let to: Vector3;
        let yaw = me.yaw;
        if (e.toTarget && tgt && Vector3.Distance(tgt.position, from) <= e.distance + 2) {
          const d = tgt.position.subtract(from); d.y = 0; d.normalize();
          to = tgt.position.add(d.scale(e.behind ? tgt.radius + 1.2 : -(tgt.radius + 1.2)));
          yaw = Math.atan2(tgt.position.x - to.x, tgt.position.z - to.z);
        } else to = from.add(this.fwd(c, o).scale(e.distance));
        to.y = this.groundAt(to.x, to.z, from.y + 2);
        const col = c.color;
        this.vfx.burst(from.add(new Vector3(0, 1, 0)), col, 20, { speed: 3, life: 0.4, gravity: 0 });
        this.vfx.burst(to.add(new Vector3(0, 1, 0)), col, 20, { speed: 3, life: 0.4, gravity: 0 });
        if (vis) return;
        c.teleport?.(to, yaw);
        if (e.recall) this.after(e.recall, () => { if (me.alive) { this.vfx.burst(me.position.add(new Vector3(0, 1, 0)), col, 16, { gravity: 0 }); c.teleport?.(from); } });
        return;
      }
      case 'leap': {
        const tgt = c.target();
        let to = tgt && Vector3.Distance(tgt.position, me.position) < e.distance + 2 ? tgt.position.clone() : me.position.add(this.fwd(c, o).scale(e.distance * 0.7));
        if (tgt && to === tgt.position) to = to.clone();
        to.y = this.groundAt(to.x, to.z, to.y + 3);
        const dur = 0.55;
        if (!vis) c.leap?.(to, dur);
        this.after(dur, () => {
          this.run(c, { kind: 'aoe', radius: e.radius, damage: e.damage, at: 'self', posture: e.posture, visual: e.visual ?? 'earth', status: e.status, statusDur: e.statusDur, knock: 4, dtype: 'physical' }, o);
        });
        return;
      }
      case 'buff': {
        const target = e.target ?? 'self';
        const color: RGB = [1.2, 1.0, 0.5];
        if (target === 'self') {
          if (!vis) me.statuses.apply(e.status, e.duration, e.magnitude ?? 0, 0, me.id);
          this.vfx.burst(me.position.add(new Vector3(0, 1, 0)), c.color, 22, { speed: 3, up: 1.5, gravity: 1, life: 0.7 });
          this.vfx.ring(me.position.add(new Vector3(0, 0.2, 0)), 2.5, c.color, 0.5);
        } else if (target === 'allies') {
          this.vfx.ring(me.position.add(new Vector3(0, 0.2, 0)), e.radius ?? 10, c.color, 0.6);
          if (vis) return;
          for (const a of this.alliesNear(me, me.position, e.radius ?? 10)) this.aid(c, a, { status: { id: e.status, dur: e.duration, mag: e.magnitude }, from: me.id, fromName: me.name });
        } else {
          const list = target === 'enemy' ? [c.target()].filter((x): x is Actor => !!x) : this.hostilesNear(me, me.position, e.radius ?? 8);
          this.vfx.ring(me.position.add(new Vector3(0, 0.2, 0)), e.radius ?? 8, color, 0.5);
          if (vis) return;
          for (const t of list) this.aid(c, t, { status: { id: e.status, dur: e.duration, mag: e.magnitude }, from: me.id, fromName: me.name });
        }
        return;
      }
      case 'heal': {
        const list = e.radius ? this.alliesNear(me, me.position, e.radius) : [me];
        if (!list.includes(me)) list.push(me);
        this.vfx.ring(me.position.add(new Vector3(0, 0.2, 0)), e.radius ?? 2, [0.6, 1.4, 0.7], 0.7);
        for (const a of list) this.vfx.burst(a.position.add(new Vector3(0, 1, 0)), [0.6, 1.4, 0.7], 16, { speed: 1.5, up: 1.5, gravity: 2, life: 0.8 });
        if (vis) return;
        const hp = c.stats().mods.healPct ?? 0;
        for (const a of list) this.aid(c, a, { heal: e.amount * (1 + hp / 100), revive: e.revive, from: me.id, fromName: me.name });
        return;
      }
      case 'shield': {
        const list = e.radius ? this.alliesNear(me, me.position, e.radius) : [me];
        if (!list.includes(me)) list.push(me);
        for (const a of list) this.vfx.bubble(() => a.position.add(new Vector3(0, 1, 0)), 1.1, [1.2, 1.1, 0.6], Math.min(e.duration, 3));
        if (vis) return;
        for (const a of list) this.aid(c, a, { shield: { amount: e.amount, dur: e.duration }, from: me.id, fromName: me.name });
        return;
      }
      case 'summon': {
        this.vfx.burst(me.position.add(this.fwd(c, o).scale(1.5)).add(new Vector3(0, 0.5, 0)), c.color, 30, { speed: 3, up: 1.4, life: 0.8 });
        if (!vis) c.summon?.(e.summon, e.count, e.duration, e.power ?? 1);
        return;
      }
      case 'chain': {
        const hitSet = new Set<string>();
        let from = me.aimPoint.clone();
        let cur: Actor | null = c.target();
        if (cur && (Vector3.Distance(cur.position, me.position) > e.range * 2 || !this.hostile(me, cur))) cur = null;
        cur = cur ?? this.nearestHostile(me, me.position, e.range * 1.6);
        const color = this.colorOf(c, e.visual ?? 'storm');
        let k = 0;
        const step = (): void => {
          if (!cur || k > e.jumps) return;
          const t: Actor = cur;
          hitSet.add(t.id);
          this.vfx.beam(from, t.aimPoint, color, 0.25);
          this.vfx.burst(t.aimPoint, color, 10, { speed: 3, life: 0.3 });
          if (k === 0) this.onSound?.('zap', t.aimPoint);
          if (!vis) this.deliver(c, t, this.makeHit(c, t, e.damage * Math.pow(0.88, k), e.dtype ?? 'storm', true, o, 6, { status: e.status, statusDur: e.statusDur, unparryable: true }));
          from = t.aimPoint.clone();
          cur = this.nearestHostile(me, t.position, e.range, hitSet);
          k++;
          this.after(0.08, step);
        };
        step();
        return;
      }
      case 'barrier': {
        const pos = me.position.clone();
        this.vfx.dome(pos, e.radius, c.color, e.duration);
        this.barriers.push({ pos, radius: e.radius, until: this.time + e.duration, team: me.team, blocks: e.blocksProjectiles !== false });
        return;
      }
      case 'strike_chain': {
        const set = new Set<string>();
        const color = this.colorOf(c, e.visual ?? 'shadow');
        for (let i = 0; i < e.hits; i++) {
          this.after(i * 0.14, () => {
            const t = this.nearestHostile(me, me.position, e.range, set.size >= this.hostilesNear(me, me.position, e.range).length ? undefined : set);
            if (!t) return;
            set.add(t.id);
            const d = t.position.subtract(me.position); d.y = 0;
            const l = d.length() || 1;
            const to = t.position.subtract(d.scale((t.radius + 1) / l));
            this.vfx.burst(me.position.add(new Vector3(0, 1, 0)), color, 10, { gravity: 0, life: 0.3 });
            if (!vis) c.teleport?.(to, Math.atan2(d.x, d.z));
            this.vfx.slash(to.add(new Vector3(0, 1, 0)), Math.atan2(d.x, d.z), 2.5, 120, color, 0.6, 0.18);
            if (!vis) this.deliver(c, t, this.makeHit(c, t, e.damage, 'physical', false, o, 10));
          });
        }
        return;
      }
      case 'trap': {
        const pos = me.position.add(this.fwd(c, o).scale(e.radius > 3 ? 0 : 1.2));
        pos.y = this.groundAt(pos.x, pos.z, pos.y + 1);
        const glyph = this.vfx.glyph(pos, e.radius, this.colorOf(c, e.visual ?? 'rune'), e.duration, 0.8);
        void glyph;
        if (vis) return;
        this.traps.push({ pos, radius: e.radius, until: this.time + e.duration, e, caster: c, o, arm: this.time + 0.4 });
        return;
      }
      case 'swap': {
        const t = c.target();
        if (!t || Vector3.Distance(t.position, me.position) > e.range) return;
        const a = me.position.clone(), b = t.position.clone();
        this.vfx.beam(me.aimPoint, t.aimPoint, c.color, 0.3);
        if (vis) return;
        c.teleport?.(b);
        t.push?.(a.x - b.x, a.z - b.z, -1);
        return;
      }
      case 'resource': {
        if (!vis) c.resource?.(e);
        return;
      }
    }
  }

  // ------------------------------------------------------------------ simulation
  update(dt: number): void {
    this.time += dt;
    this.vfx.update(dt);
    // timers
    if (this.timers.length) {
      const due = this.timers.filter((t) => t.at <= this.time);
      if (due.length) {
        this.timers = this.timers.filter((t) => t.at > this.time);
        for (const t of due) t.fn();
      }
    }
    // barriers
    this.barriers = this.barriers.filter((b) => b.until > this.time);
    // projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.age += dt;
      if (p.homing && p.homing.alive) {
        const want = p.homing.aimPoint.subtract(p.pos).normalize().scale(p.vel.length());
        p.vel = Vector3.Lerp(p.vel, want, Math.min(1, dt * 5));
      } else p.vel.y -= p.gravity * dt;
      const step = p.vel.scale(dt);
      p.pos.addInPlace(step);
      p.left -= step.length();
      p.mesh.position.copyFrom(p.pos);
      p.mesh.lookAt(p.pos.add(p.vel));
      this.vfx.trail(p.pos, p.color, p.visual === 'arrow' || p.visual === 'knife' ? 0.12 : 0.3 * (p.e.size ?? 1));
      let end = p.left <= 0;
      // ground
      if (!end && p.pos.y < this.groundAt(p.pos.x, p.pos.z, p.pos.y + 1) + 0.05) end = true;
      // barriers
      if (!end) for (const b of this.barriers) {
        if (b.team === p.caster.actor.team || !b.blocks) continue;
        if (Vector3.DistanceSquared(p.pos, b.pos) < b.radius * b.radius) { end = true; break; }
      }
      // actors
      if (!end) {
        for (const t of this.hostilesNear(p.caster.actor, p.pos, p.radius + 0.4, 6)) {
          if (p.hit.has(t.id)) continue;
          const dy = p.pos.y - (t.position.y + t.radius * 1.8);
          if (Math.abs(dy) > 1.2 + t.radius * 1.6) continue;
          p.hit.add(t.id);
          if (!p.o.visualOnly) {
            const hit = this.makeHit(p.caster, t, p.e.damage, p.e.dtype ?? 'physical', true, p.o, p.e.posture ?? 6 * p.e.damage,
              { status: p.e.status, statusDur: p.e.statusDur, knock: p.e.knock ?? 0, unparryable: p.o.unparryable });
            this.deliver(p.caster, t, hit);
          } else this.vfx.burst(t.aimPoint, p.color, 8, { speed: 3, life: 0.25 });
          if (!p.e.pierce) { end = true; break; }
        }
      }
      if (end) {
        if (p.e.aoe) {
          this.vfx.impact(p.pos, p.e.aoe, p.visual);
          if (!p.o.visualOnly) {
            for (const t of this.hostilesNear(p.caster.actor, p.pos, p.e.aoe, 3)) {
              if (p.hit.has(t.id)) continue;
              this.deliver(p.caster, t, this.makeHit(p.caster, t, p.e.damage * 0.7, p.e.dtype ?? 'magic', true, p.o, 6, { status: p.e.status, statusDur: p.e.statusDur, unparryable: true }));
            }
          }
          this.onSound?.('boom', p.pos);
        } else if (p.visual !== 'arrow' && p.visual !== 'knife') this.vfx.burst(p.pos, p.color, 12, { speed: 3, life: 0.3, size: 0.3 });
        p.mesh.dispose(false, false);
        this.projectiles.splice(i, 1);
      }
    }
    // traps
    for (let i = this.traps.length - 1; i >= 0; i--) {
      const tr = this.traps[i];
      if (tr.until < this.time || !tr.caster.actor.alive && tr.caster.actor.kind !== 'player') { this.traps.splice(i, 1); continue; }
      if (tr.arm > this.time) continue;
      const victims = this.hostilesNear(tr.caster.actor, tr.pos, tr.radius, 2.5);
      if (!victims.length) continue;
      this.vfx.impact(tr.pos, tr.radius, tr.e.visual ?? 'rune');
      for (const t of victims) {
        this.deliver(tr.caster, t, this.makeHit(tr.caster, t, tr.e.damage, 'magic', true, tr.o, 12, { status: tr.e.status, statusDur: tr.e.statusDur, unparryable: true, unblockable: true }));
      }
      this.traps.splice(i, 1);
    }
  }

  /** Remove everything a caster left behind (on death / leaving). */
  clearFrom(actorId: string): void {
    this.traps = this.traps.filter((t) => t.caster.actor.id !== actorId);
  }

  /** Parry riposte, guard break etc. use this to apply posture directly. */
  static postureBreak(a: Actor): boolean { return a.posture >= a.maxPosture; }
}

export { COMBAT };
