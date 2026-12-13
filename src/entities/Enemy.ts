import { Quaternion, Vector3, type Scene } from '@babylonjs/core';
import { StatusSet, type Actor, type ActorKind, type HitInfo, type HitResult, type Team } from '../combat/Actor';
import type { Aid, Caster, CombatWorld } from '../combat/CombatWorld';
import { mitigate } from '../combat/damage';
import { COMBAT, ENEMY_SCALE } from '../data/combat';
import type { EnemyAttack, EnemyDef } from '../data/enemies';
import type { BossDef } from '../data/bosses';
import { CharacterModel } from './CharacterModel';
import { CharacterAnimator, type ActionKind } from './CharacterAnimator';
import { BeastModel } from './BeastModel';
import { OBSTACLES } from '../world/Obstacles';
import { angleDelta } from '../core/ThirdPersonCamera';
import type { RGB } from '../data/zones';
import { STATUSES } from '../data/statuses';

/** The visual half of an enemy, created only near the camera. */
export interface EnemyView {
  root: { position: Vector3; rotationQuaternion: Quaternion | null; setEnabled(b: boolean): void; scaling: Vector3 };
  meshes: import('@babylonjs/core').Mesh[];
  flash(): void;
  tint(c: RGB | null): void;
  animate(dt: number, speed: number, action: ActionKind, t: number, air: number): void;
  dispose(): void;
  height: number;
}

class HumanoidView implements EnemyView {
  model: CharacterModel;
  anim: CharacterAnimator;
  height: number;
  constructor(scene: Scene, def: EnemyDef & { model: { kind: 'humanoid' } }, name: string) {
    this.model = new CharacterModel(scene, def.model.look, name);
    this.model.setGear(def.model.look.weapon ?? 'none', def.model.look.offhand ?? 'none');
    this.anim = new CharacterAnimator(this.model);
    const s = def.model.scale ?? 1;
    this.model.root.scaling.scaleInPlace(s);
    this.height = 1.9 * s * def.model.look.height;
  }
  get root() { return this.model.root; }
  get meshes() { return this.model.meshes; }
  flash(): void { this.model.flash(); }
  tint(c: RGB | null): void { if (c) this.model.material.emissiveColor.set(c[0], c[1], c[2]); }
  animate(dt: number, speed: number, action: ActionKind, t: number, air: number): void {
    this.anim.update(dt, { speed, localMove: { x: 0, z: speed > 0.2 ? 1 : 0 }, grounded: air < 0.3, verticalVel: 0, sprinting: speed > 6, action, actionT: t });
    this.model.update(dt);
  }
  dispose(): void { this.model.dispose(); }
}

class BeastView implements EnemyView {
  model: BeastModel;
  constructor(scene: Scene, def: EnemyDef & { model: { kind: 'beast' } }, name: string) {
    const m = def.model;
    this.model = new BeastModel(scene, m.beast, m.color, m.accent, m.glow, m.scale, name);
  }
  get root() { return this.model.root; }
  get meshes() { return this.model.meshes; }
  get height() { return this.model.height; }
  flash(): void { this.model.flash(); }
  tint(c: RGB | null): void { if (c) this.model.material.emissiveColor.set(c[0], c[1], c[2]); }
  animate(dt: number, speed: number, action: ActionKind, t: number, air: number): void { this.model.animate(dt, speed, action, t, air); }
  dispose(): void { this.model.dispose(); }
}

export function makeView(scene: Scene, def: EnemyDef, name: string): EnemyView {
  return def.model.kind === 'humanoid'
    ? new HumanoidView(scene, def as EnemyDef & { model: { kind: 'humanoid' } }, name)
    : new BeastView(scene, def as EnemyDef & { model: { kind: 'beast' } }, name);
}

interface Current { atk: EnemyAttack; idx: number; t: number; dur: number; fired: boolean; yaw: number; visual: boolean }

/** Everything the enemy needs from the game, set once by the manager. */
export interface EnemyEnv {
  world: CombatWorld;
  groundAt(x: number, z: number, y: number): number;
  /** player-side network routing for hits on enemies this client does not simulate */
  forwardHit(e: Enemy, hit: HitInfo): void;
  forwardAid(e: Enemy, aid: Aid): void;
  onAttackStart(e: Enemy, idx: number): void;
  onDeath(e: Enemy, killer: string | null): void;
  onPhase?(e: Enemy, phase: number): void;
  onMechanic?(e: Enemy, mech: string): void;
  summon?(e: Enemy, enemyId: string, count: number): void;
  playerCount(e: Enemy): number;
}

/**
 * One enemy, animal, summon or boss. The world authority simulates it (`local = true`); every other client holds a
 * proxy that interpolates snapshots and forwards hits. Bosses switch attack lists by phase and run named mechanics.
 */
export class Enemy implements Actor {
  readonly id: string;
  name: string;
  readonly kind: ActorKind;
  team: Team = 'enemies';
  level: number;
  readonly position = new Vector3();
  readonly aimPoint = new Vector3();
  radius: number;
  yaw = 0;
  alive = true;
  hp: number;
  maxHp: number;
  posture = 0;
  maxPosture: number;
  armor: number;
  readonly statuses = new StatusSet();
  local = true;
  owner?: string;
  targetable = true;
  view: EnemyView | null = null;
  readonly home: Vector3;
  power: number;
  // AI
  target: Actor | null = null;
  readonly threat = new Map<string, number>();
  readonly contributors = new Set<string>();
  private cds: number[];
  private gcd = 1;
  cur: Current | null = null;
  private moveSpeed = 0;
  private knock = new Vector3();
  private stunT = 0;
  private hitT = 0;
  private wander = new Vector3();
  private wanderT = 0;
  private returning = false;
  private strafe = Math.random() < 0.5 ? 1 : -1;
  awake = false;
  deadT = 0;
  respawnAt = 0;
  // proxy interpolation
  private snaps: { t: number; x: number; y: number; z: number; yw: number }[] = [];
  netAction: ActionKind = 'none';
  netActionT = 0;
  // boss
  phase = 0;
  enrageT = 0;
  private mechT = 0;
  private summonT = 0;
  engaged = false;
  private scaledFor = 1;
  /** summon expiry */
  expires = 0;
  caster: Caster;
  dormantReason: string | null = null;
  /** pets told to stay hold this spot */
  anchor: Vector3 | null = null;
  /** follow-the-owner speed (for animation) */
  followSpeed = 0;

  constructor(id: string, readonly def: EnemyDef | BossDef, pos: Vector3, readonly respawnSec: number, level?: number, readonly boss = false, private env?: EnemyEnv) {
    this.id = id;
    this.kind = boss ? 'boss' : 'enemy';
    this.name = def.name;
    this.level = level ?? def.level;
    this.maxHp = Math.round(def.hp * (ENEMY_SCALE.hp(1, this.level) / ENEMY_SCALE.hp(1, def.level)));
    this.hp = this.maxHp;
    this.maxPosture = def.posture;
    this.armor = ENEMY_SCALE.armor(this.level);
    this.power = def.dmg * (ENEMY_SCALE.dmg(1, this.level) / ENEMY_SCALE.dmg(1, def.level));
    this.radius = def.radius;
    this.home = pos.clone();
    this.position.copyFrom(pos);
    this.yaw = Math.random() * Math.PI * 2;
    this.cds = new Array(8).fill(0);
    if (def.immune) this.statuses.immune = [...def.immune];
    this.caster = {
      actor: this,
      stats: () => ({ id: this.id, name: this.name, kind: 'enemy', team: this.team, level: this.level, power: this.power * (this.enraged ? 1.5 : 1), stats: { vigor: 0, might: 0, arcana: 0, finesse: 0, fortitude: 0, spirit: 0 }, mods: {} }),
      target: () => this.target,
      aimPoint: () => (this.target ? this.target.position : this.position.add(new Vector3(Math.sin(this.yaw) * 6, 0, Math.cos(this.yaw) * 6))),
      color: (def.model.kind === 'beast' ? def.model.glow : def.model.look.glowEyes) ?? [1.2, 0.35, 0.2],
      dash: (dir, dist, dur) => { this.knock.copyFrom(dir.scale(dist / dur)); this.dashT = dur; },
      teleport: (p, yaw) => { this.position.copyFrom(p); if (yaw !== undefined) this.yaw = yaw; },
      leap: (to) => { this.position.copyFrom(to); },
    };
    this.updateAim();
  }
  private dashT = 0;

  setEnv(env: EnemyEnv): void { this.env = env; }
  get bossDef(): BossDef | null { return this.boss ? (this.def as BossDef) : null; }
  get enraged(): boolean { return !!this.bossDef && this.enrageT > this.bossDef.enrageSec; }
  get attacks(): EnemyAttack[] {
    const b = this.bossDef;
    return b ? b.phases[this.phase].attacks : (this.def as EnemyDef).attacks;
  }
  get elite(): boolean { return !!(this.def as EnemyDef).elite; }
  get passive(): boolean { return !!(this.def as EnemyDef).passive; }
  get leash(): number { return this.bossDef ? this.bossDef.arenaRadius * 1.25 : this.elite ? 55 : 42; }

  private updateAim(): void {
    const h = this.view?.height ?? 1.6;
    this.aimPoint.set(this.position.x, this.position.y + h * 0.62 + (this.flying ? 1.8 : 0), this.position.z);
  }
  get flying(): boolean { return !!(this.def as EnemyDef).flying && this.alive; }

  // ------------------------------------------------------------------ receiving
  receive(hit: HitInfo): HitResult {
    if (!this.alive || !this.targetable) return { kind: 'immune', dealt: 0, killed: false };
    this.view?.flash();
    if (!this.local) {
      // proxy: predict the number, let the authority apply it
      this.env?.forwardHit(this, hit);
      const est = mitigate(hit.amount, this.armor, hit.level, hit.dtype, 0, 0);
      return { kind: 'hit', dealt: est, killed: false };
    }
    return this.apply(hit);
  }

  /** Authority-side hit resolution. */
  apply(hit: HitInfo): HitResult {
    if (!this.alive) return { kind: 'immune', dealt: 0, killed: false };
    let amount = hit.amount;
    // bosses: weak back
    if (this.bossDef?.phases[this.phase].mechanics?.includes('weak_back')) {
      const behind = hit.dir.x * Math.sin(this.yaw) + hit.dir.z * Math.cos(this.yaw) > 0.3;
      if (behind) amount *= 1.5;
    }
    if (this.stunT > 0 && this.posture >= this.maxPosture) amount *= 1 + COMBAT.staggerVuln;
    const dealt = mitigate(amount, this.armor, hit.level, hit.dtype, 0, 0);
    this.hp -= dealt;
    this.posture += hit.posture;
    if (hit.sourceKind === 'player' || hit.sourceKind === 'pet' || hit.sourceKind === 'summon') {
      const ownerId = hit.sourceId;
      this.threat.set(ownerId, (this.threat.get(ownerId) ?? 0) + dealt + hit.posture);
      this.contributors.add(ownerId.split('#')[0]);
    }
    if (hit.status) this.statuses.apply(hit.status, hit.statusDur ?? 3, hit.statusMag ?? 0, hit.power * 0.6, hit.sourceId);
    if (hit.knock > 0 && !this.boss) this.push(hit.dir.x, hit.dir.z, hit.knock * (this.elite ? 0.4 : 1));
    this.hitT = 0.25;
    this.view?.flash();
    if (this.posture >= this.maxPosture && this.stunT <= 0) {
      this.stunT = this.boss ? 2.6 : 2.0;
      this.cur = null;
    }
    if (this.hp <= 0) {
      this.die(hit.sourceId);
      return { kind: 'hit', dealt, killed: true };
    }
    if (!this.target && this.env) {
      // wake up on being hit
      const a = this.env.world.actors.get(hit.sourceId);
      if (a) this.target = a;
    }
    return { kind: 'hit', dealt, killed: false };
  }

  aid(a: Aid): void {
    if (!this.local) { this.env?.forwardAid(this, a); return; }
    if (a.status) {
      const def = STATUSES[a.status.id];
      if (!def.buff) {
        this.statuses.apply(a.status.id, a.status.dur, a.status.mag ?? 0, 0, a.from);
        if (a.status.id === 'taunt') { const t = this.env?.world.actors.get(a.from); if (t) this.target = t; }
      }
    }
    if (a.heal) this.hp = Math.min(this.maxHp, this.hp + a.heal * this.maxHp);
  }

  push(dx: number, dz: number, strength: number): void {
    if (this.boss) return;
    if (strength < 0) return;
    const l = Math.hypot(dx, dz) || 1;
    this.knock.addInPlace(new Vector3((dx / l) * strength, 0, (dz / l) * strength));
  }

  /** Our attack was parried by a player. */
  parried(): void {
    this.posture += COMBAT.parryPosture * (this.boss ? 0.6 : 1);
    this.cur = null;
    this.gcd = 0.9;
    this.hitT = 0.4;
    if (this.posture >= this.maxPosture) this.stunT = this.boss ? 2.6 : 2.0;
  }

  private die(killer: string | null): void {
    this.alive = false;
    this.hp = 0;
    this.cur = null;
    this.deadT = 0;
    this.statuses.clear();
    this.env?.onDeath(this, killer);
  }

  revive(): void {
    this.alive = true;
    this.hp = this.maxHp;
    this.posture = 0;
    this.position.copyFrom(this.home);
    this.threat.clear();
    this.contributors.clear();
    this.target = null;
    this.cur = null;
    this.phase = 0;
    this.enrageT = 0;
    this.engaged = false;
    this.stunT = 0;
    this.deadT = 0;
    this.statuses.clear();
  }

  /** Boss HP scales with the number of players fighting it. */
  scaleForPlayers(n: number): void {
    if (!this.boss || n === this.scaledFor) return;
    const frac = this.hp / this.maxHp;
    const base = this.maxHp / (1 + ENEMY_SCALE.bossHpPerPlayer * (this.scaledFor - 1));
    this.scaledFor = Math.max(1, n);
    this.maxHp = Math.round(base * (1 + ENEMY_SCALE.bossHpPerPlayer * (this.scaledFor - 1)));
    this.hp = this.maxHp * frac;
  }

  // ------------------------------------------------------------------ simulation (authority)
  simulate(dt: number, players: Actor[]): void {
    const env = this.env!;
    if (!this.alive) { this.deadT += dt; return; }
    // statuses
    const dot = this.statuses.update(dt);
    if (dot.dot > 0) {
      const d = mitigate(dot.dot, this.armor * 0.3, this.level, 'magic', 0, 0);
      this.hp -= d;
      if (this.hp <= 0) { this.die(this.statuses.list.get(dot.type!)?.src ?? null); return; }
    }
    this.stunT = Math.max(0, this.stunT - dt);
    if (this.stunT <= 0 && this.posture >= this.maxPosture) this.posture = this.maxPosture * 0.4;
    this.posture = Math.max(0, this.posture - (this.maxPosture * 0.06) * dt);
    this.hitT = Math.max(0, this.hitT - dt);
    this.gcd -= dt;
    for (let i = 0; i < this.cds.length; i++) this.cds[i] = Math.max(0, this.cds[i] - dt);
    for (const [k, v] of this.threat) this.threat.set(k, v * Math.exp(-dt * 0.05));
    if (this.expires && env.world.time > this.expires) { this.die(null); return; }

    // target selection
    this.pickTarget(players);
    const t = this.target;
    const boss = this.bossDef;
    if (boss) this.bossTick(dt, players);

    const disabled = this.statuses.disabled || this.stunT > 0;
    let want = new Vector3();
    let speed = this.def.speed * this.statuses.speedMul * (boss?.phases[this.phase].speedMul ?? 1);
    if (this.cur) {
      this.runAttack(dt);
    } else if (!disabled && t) {
      const to = t.position.subtract(this.position);
      to.y = 0;
      const d = to.length();
      const desiredYaw = Math.atan2(to.x, to.z);
      this.yaw += angleDelta(this.yaw, desiredYaw) * Math.min(1, dt * 8);
      // pick an attack
      if (this.gcd <= 0) {
        const idx = this.chooseAttack(d);
        if (idx >= 0) this.startAttack(idx);
      }
      if (!this.cur) {
        const reach = Math.min(...this.attacks.map((a) => a.range)) * 0.8 + t.radius;
        const kite = (this.def as EnemyDef).kite;
        if (kite && d < kite) want = to.normalize().scale(-1);
        else if (d > reach) want = to.normalize();
        else if (this.def.model.kind === 'humanoid') { want = new Vector3(to.z, 0, -to.x).normalize().scale(this.strafe * 0.45); speed *= 0.5; }
        if (Math.random() < dt * 0.3) this.strafe *= -1;
      }
    } else if (!disabled) {
      // idle wander / return home
      const toHome = this.home.subtract(this.position); toHome.y = 0;
      if (toHome.length() > 4 && (this.returning || toHome.length() > 18)) { want = toHome.normalize(); this.returning = toHome.length() > 2; speed *= 1.2; }
      else {
        this.wanderT -= dt;
        if (this.wanderT <= 0) {
          this.wanderT = 4 + Math.random() * 6;
          const a = Math.random() * Math.PI * 2;
          this.wander.set(this.home.x + Math.cos(a) * 5, 0, this.home.z + Math.sin(a) * 5);
        }
        const tw = this.wander.subtract(this.position); tw.y = 0;
        if (tw.length() > 1) { want = tw.normalize(); speed *= 0.35; }
      }
      if (want.lengthSquared() > 0) this.yaw += angleDelta(this.yaw, Math.atan2(want.x, want.z)) * Math.min(1, dt * 5);
      if (!this.target && this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.1 * dt);
    }
    if (disabled) want.set(0, 0, 0);
    this.moveSpeed = want.length() * speed;
    const vel = want.scale(speed);
    if (this.dashT > 0) { this.dashT -= dt; vel.addInPlace(this.knock); if (this.dashT <= 0) this.knock.set(0, 0, 0); }
    else if (this.knock.lengthSquared() > 0.01) { vel.addInPlace(this.knock); this.knock.scaleInPlace(Math.exp(-dt * 7)); }
    this.moveBy(vel.x * dt, vel.z * dt);
  }

  moveBy(dx: number, dz: number): void {
    const p = { x: this.position.x + dx, z: this.position.z + dz };
    OBSTACLES.resolve(p, this.radius * 0.8, this.position.y);
    const ny = this.env!.groundAt(p.x, p.z, this.position.y + 1.5);
    // don't walk into the sea (except swimmers) or up cliffs
    if (ny < -0.4 && !this.flying && this.def.model.kind !== 'beast') return;
    if (ny - this.position.y > 2.2 && !this.flying) return;
    this.position.x = p.x; this.position.z = p.z;
    this.position.y = ny;
  }

  private pickTarget(players: Actor[]): void {
    const env = this.env!;
    const def = this.def as EnemyDef;
    // drop invalid
    if (this.target && (!this.target.alive || !this.target.targetable || this.target.statuses.has('invisible') && !this.boss)) this.target = null;
    if (this.target && Vector3.Distance(this.home, this.target.position) > this.leash) { this.target = null; this.threat.clear(); this.returning = true; }
    if (this.target && Vector3.Distance(this.position, this.home) > this.leash * 1.3) { this.target = null; this.threat.clear(); this.returning = true; }
    // taunt overrides
    const taunt = this.statuses.list.get('taunt');
    if (taunt) { const t = env.world.actors.get(taunt.src); if (t && t.alive) { this.target = t; return; } }
    // highest threat in range
    let best: Actor | null = this.target, bestScore = this.target ? (this.threat.get(this.target.id) ?? 0) * 1.15 : -1;
    for (const p of players) {
      if (!p.alive || !p.targetable || p.statuses.has('invisible')) continue;
      if (Vector3.Distance(p.position, this.home) > this.leash) continue;
      const d = Vector3.Distance(p.position, this.position);
      let score = this.threat.get(p.id) ?? -1;
      if (score < 0) {
        if (this.passive || def.aggro <= 0) continue;
        if (d > def.aggro * (this.boss ? 1 : 1)) continue;
        score = 1 / (1 + d);
      }
      if (score > bestScore) { bestScore = score; best = p; }
    }
    if (best && best !== this.target) { this.target = best; this.returning = false; }
  }

  private chooseAttack(d: number): number {
    const list = this.attacks;
    let total = 0;
    const ok: number[] = [];
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (this.cds[i] > 0) continue;
      const tr = this.target ? this.target.radius : 0;
      if (d > a.range + tr + 0.4) continue;
      if (a.minRange && d < a.minRange) continue;
      ok.push(i);
      total += a.weight;
    }
    if (!ok.length) return -1;
    let r = Math.random() * total;
    for (const i of ok) { r -= list[i].weight; if (r <= 0) return i; }
    return ok[ok.length - 1];
  }

  startAttack(idx: number, visual = false, yaw?: number): void {
    const atk = this.attacks[idx];
    if (!atk) return;
    if (yaw !== undefined) this.yaw = yaw;
    else if (this.target) this.yaw = Math.atan2(this.target.position.x - this.position.x, this.target.position.z - this.position.z);
    const slow = this.statuses.has('chill') || this.statuses.has('slow') ? 1.2 : 1;
    this.cur = { atk, idx, t: 0, dur: atk.dur * slow * (this.enraged ? 0.85 : 1), fired: false, yaw: this.yaw, visual };
    if (!visual) {
      this.cds[idx] = atk.cooldown;
      this.gcd = 0.5 + Math.random() * 0.7;
      this.env?.onAttackStart(this, idx);
    }
    if (atk.telegraph) this.view?.tint(atk.unparryable ? [1.0, 0.15, 0.05] : [0.9, 0.75, 0.2]);
  }

  /** Advance the current attack (also used by proxies to replay visuals). */
  runAttack(dt: number): void {
    const c = this.cur!;
    c.t += dt;
    const p = c.t / c.dur;
    if (c.atk.lunge && p < c.atk.hitAt + 0.1 && p > c.atk.hitAt * 0.4 && !c.visual) {
      const spd = c.atk.lunge / Math.max(0.1, c.dur * 0.5);
      this.moveBy(Math.sin(this.yaw) * spd * dt, Math.cos(this.yaw) * spd * dt);
    }
    if (c.atk.telegraph && this.view && p < c.atk.hitAt) {
      const k = 0.5 + 0.5 * Math.sin(c.t * 30);
      const col: RGB = c.atk.unparryable ? [1.0 * k, 0.12 * k, 0.04 * k] : [0.9 * k, 0.75 * k, 0.2 * k];
      this.view.tint(col);
    }
    if (!c.fired && p >= c.atk.hitAt) {
      c.fired = true;
      this.view?.tint([0, 0, 0]);
      this.env?.world.cast(this.caster, c.atk.effects, { yaw: this.yaw, visualOnly: c.visual, unparryable: c.atk.unparryable, radiusMul: this.boss ? 1 : 1 });
    }
    if (p >= 1) this.cur = null;
  }

  // ------------------------------------------------------------------ boss logic
  private bossTick(dt: number, players: Actor[]): void {
    const b = this.bossDef!;
    const env = this.env!;
    const inArena = players.filter((p) => p.alive && Vector3.Distance(p.position, new Vector3(b.arena[0], p.position.y, b.arena[1])) < b.arenaRadius);
    if (!this.engaged && this.target && inArena.length) { this.engaged = true; this.scaleForPlayers(env.playerCount(this)); env.onPhase?.(this, -1); }
    if (this.engaged && !inArena.length && !this.target) {
      // everyone left or died: reset
      this.engaged = false;
      this.hp = this.maxHp;
      this.phase = 0;
      this.enrageT = 0;
      this.position.copyFrom(this.home);
      env.onPhase?.(this, -2);
      return;
    }
    if (!this.engaged) return;
    this.enrageT += dt;
    this.scaleForPlayers(env.playerCount(this));
    // phase change
    const next = this.phase + 1;
    if (next < b.phases.length && this.hp / this.maxHp <= b.phases[next].at) {
      this.phase = next;
      this.cur = null;
      this.cds.fill(0);
      env.onPhase?.(this, next);
    }
    const ph = b.phases[this.phase];
    // summons
    if (ph.summon) {
      this.summonT += dt;
      if (this.summonT >= ph.summon.every) { this.summonT = 0; env.summon?.(this, ph.summon.enemy, ph.summon.count); }
    }
    // mechanics
    this.mechT += dt;
    if (ph.mechanics?.length && this.mechT > 9) {
      this.mechT = 0;
      const m = ph.mechanics[Math.floor(Math.random() * ph.mechanics.length)];
      this.mechanic(m, inArena);
    }
  }

  private mechanic(m: string, players: Actor[]): void {
    const env = this.env!;
    const w = env.world;
    const b = this.bossDef!;
    const center = new Vector3(b.arena[0], this.position.y, b.arena[1]);
    const rp = (): Actor | null => players[Math.floor(Math.random() * players.length)] ?? null;
    const at = (p: Vector3): Caster => ({ ...this.caster, target: () => null, aimPoint: () => p });
    switch (m) {
      case 'roots': case 'lightning_field': case 'lava_waves': case 'cursed_ground': {
        const vis = m === 'roots' ? 'earth' : m === 'lightning_field' ? 'storm' : m === 'lava_waves' ? 'fire' : 'void';
        const n = m === 'lightning_field' ? 7 : 4;
        for (let i = 0; i < n; i++) {
          const t = rp();
          const p = t && i < players.length ? t.position.clone() : center.add(new Vector3((Math.random() - 0.5) * b.arenaRadius * 1.4, 0, (Math.random() - 0.5) * b.arenaRadius * 1.4));
          w.after(i * 0.25, () => w.cast(at(p), [{ kind: 'aoe', radius: m === 'cursed_ground' ? 4 : 3, damage: 1.3, at: 'target', delay: 1.1, visual: vis as never, ticks: m === 'cursed_ground' ? 5 : 1, interval: 0.6, status: m === 'roots' ? 'stun' : m === 'lava_waves' ? 'burn' : m === 'cursed_ground' ? 'curse' : undefined, statusDur: 1.5, dtype: m === 'roots' ? 'physical' : 'magic', unblockable: true }], {}));
        }
        break;
      }
      case 'flood':
        w.cast(at(this.position), [{ kind: 'aoe', radius: b.arenaRadius * 0.55, damage: 2.2, at: 'self', delay: 2.2, visual: 'water', knock: 8, unblockable: true }], {});
        break;
      case 'wind_push':
        w.cast(this.caster, [{ kind: 'aoe', radius: 14, damage: 0.6, at: 'self', delay: 1.2, knock: 16, visual: 'wind', unblockable: true }], {});
        break;
      case 'reverse_song':
        for (const p of players) w.aid(this.caster, p, { status: { id: 'reverse', dur: 4 }, from: this.id, fromName: this.name });
        break;
      case 'vanish': {
        const t = rp();
        if (!t) break;
        this.targetable = false;
        w.vfx.burst(this.aimPoint, [0.5, 0.4, 0.8], 40, { speed: 4, gravity: 0, life: 0.8 });
        w.after(2.5, () => {
          const behind = t.position.subtract(new Vector3(Math.sin(t.yaw) * 2.5, 0, Math.cos(t.yaw) * 2.5));
          this.position.copyFrom(behind);
          this.position.y = env.groundAt(behind.x, behind.z, behind.y + 2);
          this.targetable = true;
          this.target = t;
          w.vfx.burst(this.aimPoint, [0.5, 0.4, 0.8], 40, { speed: 4, gravity: 0, life: 0.8 });
          this.startAttack(0);
        });
        break;
      }
      case 'titan_echo': {
        const t = rp();
        if (!t) break;
        w.cast(at(t.position.clone()), [{ kind: 'aoe', radius: 6, damage: 2.4, at: 'target', delay: 1.4, visual: 'earth', knock: 6, posture: 40 }], {});
        w.after(1.6, () => w.cast(at(t.position.clone()), [{ kind: 'aoe', radius: 6, damage: 2.4, at: 'target', delay: 1.2, visual: 'earth', knock: 6, posture: 40 }], {}));
        break;
      }
      case 'wall_charge': {
        const t = rp();
        if (t) { this.target = t; const idx = this.attacks.findIndex((a) => !!a.lunge && a.lunge > 6); if (idx >= 0) this.startAttack(idx); }
        break;
      }
      case 'summon': case 'weak_back': break;
    }
    env.onMechanic?.(this, m);
  }

  // ------------------------------------------------------------------ proxy (non-authority)
  pushSnap(t: number, x: number, y: number, z: number, yw: number): void {
    this.snaps.push({ t, x, y, z, yw });
    if (this.snaps.length > 6) this.snaps.shift();
  }

  interpolate(now: number): void {
    const s = this.snaps;
    if (!s.length) return;
    const rt = now - 0.13;
    let a = s[0], b = s[s.length - 1];
    for (let i = 0; i < s.length - 1; i++) if (s[i].t <= rt && s[i + 1].t >= rt) { a = s[i]; b = s[i + 1]; break; }
    const k = b.t > a.t ? Math.max(0, Math.min(1, (rt - a.t) / (b.t - a.t))) : 1;
    const px = this.position.x, pz = this.position.z;
    this.position.set(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k);
    this.yaw = a.yw + angleDelta(a.yw, b.yw) * k;
    this.moveSpeed = Math.hypot(this.position.x - px, this.position.z - pz) * 60;
  }

  // ------------------------------------------------------------------ view
  updateView(dt: number): void {
    const v = this.view;
    this.updateAim();
    if (!v) return;
    let action: ActionKind = 'none', t = 0;
    if (!this.alive) { action = 'dead'; t = Math.min(1, this.deadT * 1.5); }
    else if (this.cur) { action = this.cur.atk.anim; t = Math.min(1, this.cur.t / this.cur.dur); }
    else if (!this.local && this.netAction !== 'none') { action = this.netAction; t = this.netActionT; }
    else if (this.stunT > 0 || this.statuses.disabled) { action = 'stagger'; t = 0.5; }
    else if (this.hitT > 0) { action = 'hit'; t = 1 - this.hitT / 0.25; }
    const air = this.flying ? 1.8 + Math.sin(performance.now() / 600) * 0.2 : 0;
    v.root.position.copyFrom(this.position);
    v.root.rotationQuaternion = Quaternion.RotationYawPitchRoll(this.yaw, 0, 0);
    v.animate(dt, Math.min(Math.max(this.moveSpeed, this.followSpeed), 12), action, t, air);
    if (!this.alive && this.deadT > 2.5) v.root.position.y -= (this.deadT - 2.5) * 0.8;
  }

  /** Compact action code for snapshots. */
  get actionCode(): string { return this.cur ? this.cur.atk.anim : this.stunT > 0 ? 'stagger' : 'none'; }
  get actionT(): number { return this.cur ? Math.min(1, this.cur.t / this.cur.dur) : 0; }
}
