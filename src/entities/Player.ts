import {
  CharacterSupportedState, Color3, Mesh, MeshBuilder, PhysicsCharacterController, Quaternion, StandardMaterial, Vector3,
  type CharacterSurfaceInfo, type Scene,
} from '@babylonjs/core';
import { CharacterModel } from './CharacterModel';
import { CharacterAnimator, type ActionKind, type AnimInput } from './CharacterAnimator';
import type { Appearance } from '../data/appearances';
import { MOVEMENT, STAMINA } from '../data/movement';
import type { Input } from '../core/Input';
import { angleDelta, type ThirdPersonCamera } from '../core/ThirdPersonCamera';
import { COLLISION } from '../core/collision';
import { StatusSet, type Actor, type AttackerStats, type HitInfo, type HitResult, type Team } from '../combat/Actor';
import type { Aid, Caster, CastOpts, CombatWorld } from '../combat/CombatWorld';
import { hasSpecial, mitigate, specialCount } from '../combat/damage';
import { COMBAT } from '../data/combat';
import { ABILITIES } from '../data/abilities';
import { CLASSES } from '../data/classes';
import { STATUSES } from '../data/statuses';
import type { AbilityDef, AttackDef } from '../data/types';
import type { RGB } from '../data/zones';
import type { CharacterState } from '../progression/CharacterState';

type ActKind = 'none' | 'attack' | 'ability' | 'dodge' | 'stagger' | 'hit' | 'dead' | 'leap' | 'dash' | 'use' | 'emote';
interface Act { kind: ActKind; anim: ActionKind; t: number; dur: number; hitAt: number; fired: boolean; effects: AttackDef['effects']; opts: CastOpts; lunge: number; rune?: number; ability?: AbilityDef; heavy?: boolean; ref?: FxRef }

/** What other clients need to replay one of our attacks (visual only). */
export type FxRef = { k: 'atk'; i: number } | { k: 'heavy' } | { k: 'ab'; id: string };

/**
 * The local player: Havok character controller, procedural animation, and the full combat kit:
 * weapon movesets with class finishers, hold-for-heavy, dodge i-frames, block and perfect parry, posture and guard
 * breaks, four abilities and an ultimate with mana and cooldowns, status effects, and class resources.
 */
export class Player implements Actor {
  id = 'solo';
  name = 'Castaway';
  readonly kind = 'player' as const;
  team: Team = 'players';
  level = 1;
  readonly model: CharacterModel;
  readonly anim: CharacterAnimator;
  readonly cc: PhysicsCharacterController;
  readonly position = new Vector3();
  readonly aimPoint = new Vector3();
  radius = 0.45;
  yaw = 0;
  alive = true;
  hp = 100;
  maxHp = 100;
  mana = 60;
  maxMana = 60;
  posture = 0;
  maxPosture = 100;
  armor = 0;
  stamina: number = STAMINA.max;
  maxStamina: number = STAMINA.max;
  readonly statuses = new StatusSet();
  readonly local = true;
  pvp = true;
  party: string | null = null;
  targetable = true;
  color: RGB = [1, 0.9, 0.7];

  // combat state
  private act: Act = this.idleAct();
  private comboIdx = 0;
  private comboWindow = 0;
  private queued: 'light' | 'heavy' | number | null = null;
  private heavyArmed = false;
  blocking = false;
  private lastParryTap = -10;
  private parryOpen = 0;
  private postureDelay = 0;
  private spawnShield = 0;
  readonly cooldowns = new Map<string, number>();
  runes = 0;
  private castCount = 0;
  private bloodrush = 0;
  private bloodrushT = 0;
  private momentum = 0;
  private dodgeEmpower = 0;
  private cheatDeathCd = 0;
  private secondWindCd = 0;
  private constellationHits = new Map<string, number>();
  stars: { mesh: Mesh; t: number; cd: number }[] = [];
  private starMat: StandardMaterial;
  private regenAcc = 0;

  // movement state
  private staminaDelay = 0;
  private velocity = new Vector3();
  private support: CharacterSurfaceInfo | null = null;
  private grounded = true;
  private wantJump = false;
  private dodgeDir = new Vector3();
  private forced: { dir: Vector3; speed: number; t: number } | null = null;
  private leapState: { from: Vector3; to: Vector3; t: number; dur: number } | null = null;
  private knock = new Vector3();
  sprinting = false;
  invulnerable = false;
  lockTarget: Actor | null = null;
  softTarget: Actor | null = null;
  /** where the camera crosshair points (set by the game each frame) */
  camAim = new Vector3();
  mounted = false;
  mountSpeed = 0;

  // hooks
  onAction: ((a: ActionKind) => void) | null = null;
  onFootstep: (() => void) | null = null;
  onCastFx: ((ref: FxRef, aim: Vector3 | null) => void) | null = null;
  onDamaged: ((hit: HitInfo, res: HitResult) => void) | null = null;
  onParry: ((hit: HitInfo) => void) | null = null;
  onDeath: ((hit: HitInfo | null) => void) | null = null;
  onSummon: ((kind: string, count: number, duration: number, power: number) => void) | null = null;
  onKillCheck: ((t: Actor) => void) | null = null;
  onMessage: ((text: string) => void) | null = null;
  lastAnim: AnimInput = { speed: 0, localMove: { x: 0, z: 0 }, grounded: true, verticalVel: 0, sprinting: false, action: 'none', actionT: 0 };
  private stepAcc = 0;
  state!: CharacterState;
  world!: CombatWorld;
  private scene: Scene;

  constructor(scene: Scene, look: Appearance, spawn: Vector3, yaw: number) {
    this.scene = scene;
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
    this.starMat = new StandardMaterial('starMat', scene);
    this.starMat.disableLighting = true;
    this.starMat.emissiveColor = new Color3(1.4, 1.15, 0.5);
    this.syncModel();
  }

  private idleAct(): Act { return { kind: 'none', anim: 'none', t: 0, dur: 0, hitAt: 0, fired: true, effects: [], opts: {}, lunge: 0 }; }

  /** Pull derived numbers from the character state (after level up, gear change…). */
  applyState(full = false): void {
    const s = this.state;
    const hpFrac = this.maxHp > 0 ? this.hp / this.maxHp : 1;
    this.level = s.level;
    this.maxHp = s.maxHp;
    this.maxMana = s.maxMana;
    this.maxStamina = s.maxStamina;
    this.maxPosture = s.maxPosture;
    this.armor = s.armor;
    this.name = s.save.name;
    if (full) { this.hp = this.maxHp; this.mana = this.maxMana; this.stamina = this.maxStamina; }
    else this.hp = Math.min(this.maxHp, Math.max(1, hpFrac * this.maxHp));
    this.mana = Math.min(this.mana, this.maxMana);
    const cls = s.cls ? CLASSES[s.cls] : null;
    this.color = cls ? cls.fx[0] : [1, 0.9, 0.7];
  }

  teleport(pos: Vector3, yaw?: number): void {
    this.cc.setPosition(pos.add(new Vector3(0, MOVEMENT.capsuleHeight / 2 + 0.05, 0)));
    this.cc.setVelocity(Vector3.Zero());
    if (yaw !== undefined) this.yaw = yaw;
    this.leapState = null;
    this.forced = null;
    this.syncModel();
  }

  get isGrounded(): boolean { return this.grounded; }
  get currentAction(): ActionKind { return this.act.kind === 'none' ? (this.blocking ? 'block' : 'none') : this.act.anim; }
  get busy(): boolean { return this.act.kind !== 'none'; }
  get speed(): number { return Math.hypot(this.velocity.x, this.velocity.z); }
  get facing(): Vector3 { return new Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  get disabled(): boolean { return this.statuses.disabled || this.act.kind === 'stagger' || this.act.kind === 'dead'; }

  // ------------------------------------------------------------------ Caster
  stats(): AttackerStats {
    const s = this.state;
    return {
      id: this.id, name: this.name, kind: 'player', team: this.team, level: s.level, power: s.power, stats: s.stats, mods: s.mods,
      hybrid: s.hybrid, aerial: !this.grounded,
    };
  }
  target(): Actor | null { return this.lockTarget ?? this.softTarget; }
  // Caster.aimPoint is a function while Actor.aimPoint is a point, so the combat engine uses this view.
  readonly casterView: Caster = {
    actor: this,
    stats: () => this.stats(),
    target: () => this.target(),
    aimPoint: () => {
      const t = this.target();
      if (t) return t.position;
      const p = this.camAim.clone();
      const d = Vector3.Distance(p, this.position);
      if (d > 22) p.copyFrom(this.position.add(p.subtract(this.position).normalize().scale(22)));
      return p;
    },
    color: [1, 1, 1],
    dash: (dir, dist, dur, iframes) => this.startDash(dir, dist, dur, iframes),
    teleport: (pos, yaw) => this.teleport(pos, yaw),
    leap: (to, dur) => { this.leapState = { from: this.position.clone(), to: to.clone(), t: 0, dur }; },
    resource: (r) => { if (r.rune) this.addRunes(r.rune); if (r.stamina) this.stamina = Math.min(this.maxStamina, this.stamina + r.stamina); if (r.mana) this.mana = Math.min(this.maxMana, this.mana + r.mana); },
    summon: (k, c, d, p) => this.onSummon?.(k, c, d, p),
    onDealt: (t, hit, res) => this.dealt(t, hit, res),
  };

  // ------------------------------------------------------------------ actions
  private start(a: Partial<Act> & { kind: ActKind; anim: ActionKind; dur: number }): void {
    this.act = { t: 0, hitAt: 1, fired: false, effects: [], opts: {}, lunge: 0, ...a } as Act;
    this.blocking = false;
    this.onAction?.(a.anim);
  }

  private faceAim(): void {
    const t = this.target();
    if (t) this.yaw = Math.atan2(t.position.x - this.position.x, t.position.z - this.position.z);
    else {
      const d = this.camAim.subtract(this.position);
      if (Math.hypot(d.x, d.z) > 0.5) this.yaw = Math.atan2(d.x, d.z);
    }
  }

  private spend(cost: number): boolean {
    if (this.stamina < cost * 0.5) return false;
    this.stamina = Math.max(0, this.stamina - cost);
    this.staminaDelay = STAMINA.regenDelay;
    return true;
  }

  private attackSpeed(): number {
    let s = this.state.attackSpeed;
    if (this.bloodrush > 0) s += this.bloodrush * 0.03;
    return s;
  }

  private startAttack(heavy: boolean): void {
    const ms = this.state.moveset;
    let def: AttackDef;
    let ref: FxRef;
    if (heavy) { def = ms.heavy; ref = { k: 'heavy' }; this.comboIdx = 0; }
    else {
      if (this.comboWindow <= 0) this.comboIdx = 0;
      const i = this.comboIdx % ms.light.length;
      def = ms.light[i];
      ref = { k: 'atk', i };
      this.comboIdx = i + 1;
    }
    if (!this.spend(def.stamina ?? STAMINA.lightAttackCost)) { this.onMessage?.('Too tired'); return; }
    this.faceAim();
    const spd = this.attackSpeed();
    let bonus = 1;
    if (this.momentum >= 1) { bonus *= 1.4; this.momentum = 0; }
    if (this.dodgeEmpower > 0) { bonus *= 1.3; this.dodgeEmpower = 0; }
    this.start({ kind: 'attack', anim: def.anim, dur: def.dur / spd, hitAt: def.hitAt, effects: def.effects, lunge: def.lunge ?? 0, rune: def.rune, heavy, opts: { bonus, aimAt: ms.ranged && !this.target() ? this.camAim.clone() : undefined }, ref });
  }

  private abilityCost(a: AbilityDef): number {
    let c = a.mana ?? 0;
    const m = this.state.mods;
    c *= 1 + (m.manaCostPct ?? 0) / 100;
    if (hasSpecial(m, 'celestial_alignment') && this.world.night) c *= 0.7;
    return Math.round(c);
  }

  tryAbility(slot: number): void {
    const lo = this.state.save.data.loadout;
    const id = slot === 4 ? lo.ultimate : lo.actives[slot];
    const a = id ? ABILITIES[id] : undefined;
    if (!a || !a.effects) { if (!id) this.onMessage?.('No ability in that slot (L opens the loadout)'); return; }
    const cd = this.cooldowns.get(a.id) ?? 0;
    if (cd > 0) { this.onMessage?.(`${a.name} is recharging`); return; }
    let cost = this.abilityCost(a);
    const free = hasSpecial(this.state.mods, 'free_cast') && Math.random() < 0.1 * specialCount(this.state.mods, 'free_cast');
    if (free) cost = 0;
    if (this.mana < cost) { this.onMessage?.('Not enough mana'); return; }
    this.mana -= cost;
    this.castCount++;
    let bonus = 1;
    if (hasSpecial(this.state.mods, 'overcharge') && this.castCount % (hasSpecial(this.state.mods, 'fast_supernova') ? 3 : 4) === 0) bonus *= 1.3;
    if (a.runeSpender && this.runes > 0) { bonus *= 1 + 0.2 * this.runes; this.runes = 0; }
    if (a.mods?.vsLowHpPct) bonus *= 1; // ability-local mods are folded in via abilityDamage below
    if (this.dodgeEmpower > 0) { bonus *= 1.3; this.dodgeEmpower = 0; }
    const cdr = this.state.cdrMul * (1 - (this.state.mods.abilityCdr?.[a.id] ?? 0) / 100);
    const reset = hasSpecial(this.state.mods, 'reset_chance') && Math.random() < 0.15;
    this.cooldowns.set(a.id, reset ? 0.5 : (a.cooldown ?? 1) * cdr);
    if (hasSpecial(this.state.mods, 'arcane_flow')) this.stamina = Math.min(this.maxStamina, this.stamina + 8);
    if (hasSpecial(this.state.mods, 'shield_on_cast')) this.statuses.apply('shield', 4, this.maxHp * 0.06);
    this.faceAim();
    const cast = a.cast ?? 0.25;
    const total = cast + 0.3;
    this.start({ kind: 'ability', anim: a.anim ?? 'cast', dur: total, hitAt: cast / total, effects: a.effects, ability: a, opts: { ability: a.id, bonus, aimAt: !this.target() ? this.camAim.clone() : undefined }, ref: { k: 'ab', id: a.id } });
  }

  private startDash(dir: Vector3, dist: number, dur: number, iframes: boolean): void {
    this.forced = { dir: dir.clone().normalize(), speed: dist / dur, t: dur };
    if (iframes || hasSpecial(this.state.mods, 'phase')) this.iframeT = Math.max(this.iframeT, dur);
  }
  private iframeT = 0;

  private dodge(dir: Vector3): void {
    let cost = STAMINA.dodgeCost;
    if (hasSpecial(this.state.mods, 'cheap_dodge')) cost *= 0.75;
    if (!this.spend(cost)) return;
    this.dodgeDir.copyFrom(dir.normalize());
    this.start({ kind: 'dodge', anim: 'dodge', dur: MOVEMENT.dodgeDuration });
    this.iframeT = MOVEMENT.dodgeIFrames * (hasSpecial(this.state.mods, 'long_iframes') ? 1.6 : 1);
    if (hasSpecial(this.state.mods, 'dodge_empower')) this.dodgeEmpower = 2;
  }

  useConsumable(heal: number, mana: number, stamina: number): void {
    if (heal) { this.hp = Math.min(this.maxHp, this.hp + heal * this.maxHp * (1 + (this.state.mods.healPct ?? 0) / 100)); this.world.onNumber?.(this.aimPoint, `+${Math.round(heal * this.maxHp)}`, 'heal'); }
    if (mana) this.mana = Math.min(this.maxMana, this.mana + mana * this.maxMana);
    if (stamina) this.stamina = Math.min(this.maxStamina, this.stamina + stamina * this.maxStamina);
    this.world.vfx.burst(this.position.add(new Vector3(0, 1, 0)), [0.6, 1.4, 0.7], 18, { speed: 1.5, up: 1.5, gravity: 2, life: 0.8 });
  }

  emote(kind: 'wave' | 'sit'): void {
    if (this.busy) return;
    this.start({ kind: 'emote', anim: kind, dur: kind === 'wave' ? 1.6 : 9999 });
  }

  // ------------------------------------------------------------------ Actor: receiving
  receive(hit: HitInfo): HitResult {
    if (!this.alive) return { kind: 'immune', dealt: 0, killed: false };
    if (this.iframeT > 0 || this.spawnShield > 0 || this.leapState) return { kind: 'dodged', dealt: 0, killed: false };
    let amount = hit.amount;
    if (hit.pvp) {
      amount *= hit.sourceKind === 'pet' ? COMBAT.petPvpDamage : COMBAT.pvpDamage;
      if (hasSpecial(this.state.mods, 'pvp_resist')) amount *= 0.9;
    }
    const frontal = -(hit.dir.x * Math.sin(this.yaw) + hit.dir.z * Math.cos(this.yaw)) > (hasSpecial(this.state.mods, 'wide_parry') ? -0.2 : 0.15);
    // parry
    if (this.parryOpen > 0 && frontal && !hit.unparryable && !hit.unblockable) {
      this.parryOpen = 0;
      this.posture = Math.max(0, this.posture - 20);
      this.stamina = Math.min(this.maxStamina, this.stamina + 10);
      if (hasSpecial(this.state.mods, 'parry_heal')) this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.05);
      if (hasSpecial(this.state.mods, 'parry_empower')) this.statuses.apply('empower', 3, 25);
      if (hasSpecial(this.state.mods, 'riposte')) this.dodgeEmpower = 2;
      this.onParry?.(hit);
      this.anim.update(0, { ...this.lastAnim, action: 'parry', actionT: 0.2 });
      return { kind: 'parried', dealt: 0, killed: false };
    }
    // block
    if (this.blocking && frontal && !hit.unblockable) {
      const through = amount * COMBAT.blockThrough * (hasSpecial(this.state.mods, 'perfect_guard') ? 0.5 : 1);
      const cost = amount * COMBAT.blockStamina * (1 + (this.state.mods.blockCostPct ?? 0) / 100);
      this.stamina -= cost;
      this.posture += hit.posture * COMBAT.blockPosture + amount * 0.15;
      this.staminaDelay = STAMINA.regenDelay;
      this.postureDelay = COMBAT.postureRegenDelay;
      const dealt = this.takeDamage(through, hit);
      if (this.stamina <= 0 || this.posture >= this.maxPosture) this.guardBreak();
      return { kind: 'blocked', dealt, killed: !this.alive };
    }
    // hit
    let dealt = mitigate(amount, this.armor, hit.level, hit.dtype, this.state.mods.dmgTakenPct ?? 0, this.state.mods.physTakenPct ?? 0);
    if (this.statuses.has('fortify')) dealt *= 1 - Math.min(0.6, this.statuses.mag('fortify') / 100 || 0.2);
    dealt = this.takeDamage(dealt, hit);
    this.posture += hit.posture * 0.5;
    this.postureDelay = COMBAT.postureRegenDelay;
    if (hit.status) this.statuses.apply(hit.status, hit.statusDur ?? 3, hit.statusMag ?? 0, hit.power * 0.6, hit.sourceId);
    if (hit.knock > 0) this.push(hit.dir.x, hit.dir.z, hit.knock);
    if (hasSpecial(this.state.mods, 'thorns') && !hit.ranged) this.onThorns?.(hit, dealt * 0.15);
    const res: HitResult = { kind: 'hit', dealt, killed: !this.alive };
    if (this.alive) {
      if (this.posture >= this.maxPosture) this.guardBreak();
      else if ((hit.posture > 18 || hit.knock > 3) && this.act.kind !== 'ability' && this.act.kind !== 'dodge') this.start({ kind: 'hit', anim: 'hit', dur: 0.35 });
    }
    this.onDamaged?.(hit, res);
    return res;
  }
  onThorns: ((hit: HitInfo, amount: number) => void) | null = null;
  /** return true to survive a killing blow at 1 HP (duels) */
  deathGuard: ((hit: HitInfo) => boolean) | null = null;

  private takeDamage(d: number, hit: HitInfo | null): number {
    // shield absorbs first
    if (this.statuses.has('shield')) {
      const e = this.statuses.list.get('shield')!;
      const ab = Math.min(e.mag, d);
      e.mag -= ab;
      d -= ab;
      if (e.mag <= 0.5) this.statuses.remove('shield');
    }
    if (d <= 0) return 0;
    this.hp -= d;
    if (this.hp <= 0) {
      if (hit && this.deathGuard?.(hit)) {
        this.hp = 1;
        this.spawnShield = 1.5;
      } else if (hasSpecial(this.state.mods, 'cheat_death') && this.cheatDeathCd <= 0) {
        this.hp = 1;
        this.cheatDeathCd = 60;
        this.spawnShield = 1.2;
        this.onMessage?.('You refuse to fall');
      } else this.die(hit);
    } else if (this.hp < this.maxHp * 0.3 && hasSpecial(this.state.mods, 'second_wind') && this.secondWindCd <= 0) {
      this.secondWindCd = 60;
      this.hp += this.maxHp * 0.25;
      this.onMessage?.('Second wind');
    } else if (this.hp < this.maxHp * 0.3 && hasSpecial(this.state.mods, 'last_stand')) this.statuses.apply('fortify', 4, 30);
    return d;
  }

  private guardBreak(): void {
    this.posture = this.maxPosture;
    this.blocking = false;
    this.statuses.apply('stun', COMBAT.guardBreakStun);
    this.start({ kind: 'stagger', anim: 'stagger', dur: COMBAT.guardBreakStun });
    this.onMessage?.('Guard broken!');
  }

  /** Posture damage from having our own swing parried. */
  parried(posture: number): void {
    this.posture += posture;
    this.postureDelay = COMBAT.postureRegenDelay;
    if (this.posture >= this.maxPosture) this.guardBreak();
    else this.start({ kind: 'hit', anim: 'stagger', dur: 0.6 });
  }

  private die(hit: HitInfo | null): void {
    this.hp = 0;
    this.alive = false;
    this.blocking = false;
    this.statuses.clear();
    this.start({ kind: 'dead', anim: 'dead', dur: 9999 });
    this.onDeath?.(hit);
  }

  revive(frac: number, pos?: Vector3): void {
    if (pos) this.teleport(pos);
    this.alive = true;
    this.hp = Math.max(1, this.maxHp * frac);
    this.posture = 0;
    this.stamina = this.maxStamina;
    this.mana = Math.max(this.mana, this.maxMana * 0.5);
    this.act = this.idleAct();
    this.spawnShield = COMBAT.spawnShield;
    this.statuses.clear();
  }

  aid(a: Aid): void {
    if (a.revive && !this.alive) { this.revive(a.heal ?? 0.3); return; }
    if (!this.alive) return;
    if (a.heal) this.hp = Math.min(this.maxHp, this.hp + a.heal * this.maxHp * (1 + (this.state.mods.healPct ?? 0) / 100));
    if (a.shield) this.statuses.apply('shield', a.shield.dur, a.shield.amount * this.maxHp);
    if (a.status) {
      const def = STATUSES[a.status.id];
      if (def.buff || a.from !== this.id) this.statuses.apply(a.status.id, a.status.dur, a.status.mag ?? 0, 0, a.from);
    }
  }

  push(dx: number, dz: number, strength: number): void {
    if (strength < 0) return; // swaps: we never move the local player from someone else's swap
    const l = Math.hypot(dx, dz) || 1;
    this.knock.addInPlace(new Vector3((dx / l) * strength, 0, (dz / l) * strength));
  }

  // ------------------------------------------------------------------ dealing
  private dealt(t: Actor, hit: HitInfo, res: HitResult): void {
    if (res.kind !== 'hit' && res.kind !== 'absorbed') return;
    const m = this.state.mods;
    if (this.act.rune && !hit.ranged && hasSpecial(m, 'inscribed_edge')) this.addRunes(this.act.rune * (hasSpecial(m, 'rune_gain') ? 1.5 : 1));
    if (hasSpecial(m, 'bloodrush')) { this.bloodrush = Math.min(10, this.bloodrush + 1); this.bloodrushT = 4; }
    if (hasSpecial(m, 'constellation')) {
      const n = (this.constellationHits.get(t.id) ?? 0) + 1;
      this.constellationHits.set(t.id, n);
      if (this.constellationHits.size >= 3 || n >= 3) { this.constellationHits.clear(); this.addStar(); }
    }
    if (hit.crit && hasSpecial(m, 'crit_lightning')) this.world.cast(this.casterView, [{ kind: 'chain', jumps: 2, range: 8, damage: 0.8, dtype: 'storm', visual: 'storm' }], {});
    if (hit.crit && hasSpecial(m, 'crit_cdr')) for (const [k, v] of this.cooldowns) this.cooldowns.set(k, Math.max(0, v - 0.5));
    if (res.killed || !t.alive) this.onKillCheck?.(t);
  }

  onKill(): void {
    const m = this.state.mods;
    if (hasSpecial(m, 'kill_haste')) this.statuses.apply('haste', 3);
    if (hasSpecial(m, 'kill_mana')) this.mana = Math.min(this.maxMana, this.mana + this.maxMana * 0.1);
    if (hasSpecial(m, 'kill_vanish')) this.statuses.apply('invisible', 2);
    if (hasSpecial(m, 'rune_mana')) this.mana = Math.min(this.maxMana, this.mana + 4);
  }

  addRunes(n: number): void {
    const max = COMBAT.runeMax + (hasSpecial(this.state.mods, 'rune_max') ? 2 : 0);
    this.runes = Math.min(max, this.runes + n);
  }

  private addStar(): void {
    const max = 3 + (hasSpecial(this.state.mods, 'star_extra') ? 2 : 0);
    if (this.stars.length >= max) return;
    const mesh = MeshBuilder.CreateSphere('star', { diameter: 0.32, segments: 6 }, this.scene);
    mesh.material = this.starMat;
    mesh.isPickable = false;
    this.stars.push({ mesh, t: 20, cd: 0.6 });
  }

  // ------------------------------------------------------------------ frame
  update(dt: number, input: Input | null, cam: ThirdPersonCamera, actors: Iterable<Actor>): void {
    dt = Math.min(dt, 1 / 20);
    const now = this.world.time;
    this.tickTimers(dt);
    // ---------- input → intent ----------
    let mx = 0, mz = 0;
    let walking = false;
    const canAct = this.alive && !this.disabled && this.act.kind !== 'hit';
    if (input && this.alive) {
      mz = (input.isDown('forward') ? 1 : 0) - (input.isDown('back') ? 1 : 0);
      mx = (input.isDown('right') ? 1 : 0) - (input.isDown('left') ? 1 : 0);
      if (this.statuses.has('reverse')) { mx = -mx; mz = -mz; }
      walking = input.isDown('walk');
      if (input.wasPressed('jump')) this.wantJump = true;
      if (this.act.kind === 'emote' && (mx || mz || input.mouseWasPressed(0))) this.act = this.idleAct();
      if (input.wasPressed('lockOn') || input.mouseWasPressed(1)) this.toggleLock(actors, cam);

      const free = this.act.kind === 'none';
      const late = (this.act.kind === 'attack' || this.act.kind === 'ability') && this.act.t / this.act.dur > 0.55;
      // dodge
      if (input.wasPressed('dodge') && canAct && this.act.kind !== 'dodge' && (free || late || this.act.kind === 'attack') && !this.mounted) {
        const dir = cam.forward.scale(mz).add(cam.right.scale(mx));
        if (dir.lengthSquared() < 0.01) dir.copyFrom(this.facing.scale(-1));
        this.dodge(dir);
      }
      // light / heavy
      if (input.mouseWasPressed(0)) this.heavyArmed = true;
      if (this.heavyArmed && input.mouseHeldFor(0) >= COMBAT.heavyHold) {
        this.heavyArmed = false;
        if (canAct && (free || late)) this.startAttack(true); else this.queued = 'heavy';
      }
      if (input.mouseWasReleased(0) && this.heavyArmed) {
        this.heavyArmed = false;
        if (canAct && free && !this.mounted) this.startAttack(false); else this.queued = 'light';
      }
      // abilities
      const keys = ['ability1', 'ability2', 'ability3', 'ability4', 'ultimate'] as const;
      keys.forEach((k, i) => { if (input.wasPressed(k)) { if (canAct && (free || late)) this.tryAbility(i); else this.queued = i; } });
      // block / parry
      const rmb = input.mouseIsDown(2);
      if (input.mouseWasPressed(2) && canAct && (free || this.act.kind === 'attack' && this.act.t / this.act.dur < 0.3)) {
        if (this.act.kind === 'attack') this.act = this.idleAct();
        const spam = now - this.lastParryTap < COMBAT.parryLockout;
        this.lastParryTap = now;
        if (!spam) this.parryOpen = COMBAT.parryWindow * (hasSpecial(this.state.mods, 'wide_parry') ? 1.5 : 1);
      }
      this.blocking = rmb && canAct && this.act.kind === 'none' && this.stamina > 1;
    } else this.blocking = false;
    // queued inputs fire once free
    if (this.queued !== null && canAct && (this.act.kind === 'none' || ((this.act.kind === 'attack' || this.act.kind === 'ability') && this.act.t / this.act.dur > 0.7))) {
      const q = this.queued;
      this.queued = null;
      if (q === 'light') this.startAttack(false);
      else if (q === 'heavy') this.startAttack(true);
      else this.tryAbility(q);
    }

    // ---------- action timeline ----------
    const a = this.act;
    if (a.kind !== 'none') {
      a.t += dt;
      const p = a.t / a.dur;
      if (!a.fired && p >= a.hitAt && this.alive) {
        a.fired = true;
        if (a.effects.length) {
          this.world.cast(this.casterView, a.effects, a.opts);
          if (a.ref) this.onCastFx?.(a.ref, a.opts.aimAt ?? null);
        }
      }
      if (a.kind === 'stagger' && !this.statuses.has('stun')) a.t = Math.max(a.t, a.dur);
      if (p >= 1 && a.kind !== 'dead') {
        if (a.kind === 'attack' && !a.heavy) this.comboWindow = 0.75;
        if (a.kind === 'stagger') this.posture = this.maxPosture * 0.5;
        this.act = this.idleAct();
      }
    }
    this.comboWindow -= dt;
    this.invulnerable = this.iframeT > 0;

    // ---------- desired velocity ----------
    const f = cam.forward, r = cam.right;
    const moveDir = f.scale(mz).add(r.scale(mx));
    const hasMove = moveDir.lengthSquared() > 0.01 && this.alive && !this.disabled;
    if (hasMove) moveDir.normalize();
    const canSprint = input?.isDown('sprint') && hasMove && !walking && this.act.kind === 'none' && !this.blocking && (!this.lockTarget || this.mounted) && this.stamina > 2;
    this.sprinting = !!canSprint;
    let speed = walking ? MOVEMENT.walkSpeed : this.sprinting ? MOVEMENT.sprintSpeed : MOVEMENT.runSpeed;
    if (this.mounted) speed = this.sprinting ? this.mountSpeed * 1.35 : this.mountSpeed;
    speed *= this.state.moveSpeedMul * this.statuses.speedMul;
    if (this.blocking) speed = MOVEMENT.walkSpeed;
    if (this.lockTarget && !this.sprinting && !this.mounted) speed *= 0.82;
    if (a.kind === 'attack' || a.kind === 'ability') speed = Math.min(speed, a.heavy ? 0.4 : 1.2);
    if (a.kind === 'stagger' || a.kind === 'hit' || a.kind === 'dead' || this.disabled) speed = 0;
    let desired = moveDir.scale(hasMove ? speed : 0);
    if (a.kind === 'dodge') desired = this.dodgeDir.scale(MOVEMENT.dodgeSpeed * (1 - (a.t / a.dur) * 0.7));
    if ((a.kind === 'attack' || a.kind === 'ability') && a.lunge > 0 && a.t / a.dur < a.hitAt) {
      desired = this.facing.scale((a.lunge / Math.max(0.05, a.dur * a.hitAt)) * 1.0);
    }
    if (this.forced) {
      desired = this.forced.dir.scale(this.forced.speed);
      this.forced.t -= dt;
      if (this.forced.t <= 0) this.forced = null;
    }
    if (this.knock.lengthSquared() > 0.01) {
      desired.addInPlace(this.knock);
      this.knock.scaleInPlace(Math.exp(-dt * 6));
    }

    // ---------- resources ----------
    const m = this.state.mods;
    if (this.sprinting && !this.mounted) {
      this.stamina = Math.max(0, this.stamina - STAMINA.sprintPerSec * dt);
      this.staminaDelay = STAMINA.regenDelay * 0.5;
      if (hasSpecial(m, 'momentum')) this.momentum = Math.min(1, this.momentum + dt / 2.5);
    } else if (this.blocking) this.staminaDelay = Math.max(this.staminaDelay, 0.2);
    this.staminaDelay -= dt;
    if (this.staminaDelay <= 0) this.stamina = Math.min(this.maxStamina, this.stamina + STAMINA.regenPerSec * (1 + (m.staminaRegenPct ?? 0) / 100) * dt);
    this.postureDelay -= dt;
    if (this.postureDelay <= 0 && a.kind !== 'stagger') this.posture = Math.max(0, this.posture - COMBAT.postureRegen * dt * (this.blocking ? 0.4 : 1));
    if (this.alive) this.mana = Math.min(this.maxMana, this.mana + this.state.manaRegen * dt);
    // statuses
    const dot = this.statuses.update(dt);
    if (dot.dot > 0 && this.alive) {
      const d = this.takeDamage(mitigate(dot.dot, this.armor * 0.3, this.level, 'magic', m.dmgTakenPct ?? 0, 0), null);
      if (d > 0) this.world.onNumber?.(this.aimPoint, `${Math.round(d)}`, 'taken');
    }
    if (this.alive && (this.statuses.has('regen') || hasSpecial(m, 'slow_regen') || hasSpecial(m, 'heal_aura'))) {
      this.regenAcc += dt;
      if (this.regenAcc >= 1) {
        this.regenAcc = 0;
        const amt = (this.statuses.has('regen') ? 0.03 : 0) + (hasSpecial(m, 'slow_regen') ? 0.008 : 0) + (hasSpecial(m, 'heal_aura') ? 0.01 : 0);
        this.hp = Math.min(this.maxHp, this.hp + amt * this.maxHp);
      }
    }

    // ---------- physics step ----------
    const down = new Vector3(0, -1, 0);
    this.support = this.cc.checkSupport(dt, down);
    this.grounded = this.support.supportedState === CharacterSupportedState.SUPPORTED;
    const up = Vector3.Up();
    const gravity = new Vector3(0, -MOVEMENT.gravity, 0);
    const cur = this.cc.getVelocity();
    const fwdWorld = this.facing;
    let out: Vector3;
    if (this.leapState) {
      const L = this.leapState;
      L.t += dt;
      const k = Math.min(1, L.t / L.dur);
      const pos = Vector3.Lerp(L.from, L.to, k);
      pos.y += Math.sin(k * Math.PI) * 3.2;
      this.cc.setPosition(pos.add(new Vector3(0, MOVEMENT.capsuleHeight / 2 + 0.05, 0)));
      this.cc.setVelocity(Vector3.Zero());
      this.yaw = Math.atan2(L.to.x - L.from.x, L.to.z - L.from.z) || this.yaw;
      if (k >= 1) this.leapState = null;
      this.velocity.set(0, 0, 0);
    } else {
      if (this.grounded && this.wantJump && a.kind === 'none' && !this.disabled && this.alive && this.spend(STAMINA.jumpCost)) {
        const u = Math.sqrt(2 * MOVEMENT.gravity * MOVEMENT.jumpHeight * (this.mounted ? 1.4 : 1));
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
        out = this.cc.calculateMovement(dt, fwdWorld, up, cur, Vector3.ZeroReadOnly, desired, up);
        out.addInPlace(up.scale(-out.dot(up)));
        out.addInPlace(up.scale(cur.dot(up)));
        out.addInPlace(gravity.scale(dt));
      }
      this.cc.setVelocity(out);
      this.cc.integrate(dt, this.support, gravity);
      this.velocity.copyFrom(this.cc.getVelocity());
    }
    this.wantJump = false;

    // ---------- facing ----------
    let wantYaw = this.yaw;
    if (a.kind === 'dodge') wantYaw = Math.atan2(this.dodgeDir.x, this.dodgeDir.z);
    else if (this.forced) wantYaw = Math.atan2(this.forced.dir.x, this.forced.dir.z);
    else if (a.kind === 'attack' || a.kind === 'ability') wantYaw = this.yaw;
    else if (this.lockTarget && !this.mounted) {
      const t = this.lockTarget.position;
      wantYaw = Math.atan2(t.x - this.position.x, t.z - this.position.z);
    } else if (this.blocking) wantYaw = cam.yaw;
    else if (hasMove) wantYaw = Math.atan2(moveDir.x, moveDir.z);
    const turn = a.kind === 'dodge' ? 30 : MOVEMENT.turnRate;
    if (!this.disabled && this.alive) this.yaw += angleDelta(this.yaw, wantYaw) * (1 - Math.exp(-dt * turn));

    // targets
    if (this.lockTarget && (!this.lockTarget.alive || !this.lockTarget.targetable || Vector3.Distance(this.lockTarget.position, this.position) > 36)) this.lockTarget = null;
    this.softTarget = this.findSoftTarget(actors, cam);

    // ---------- animation ----------
    this.syncModel();
    const hv = new Vector3(this.velocity.x, 0, this.velocity.z);
    const hs = hv.length();
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    const local = hs > 0.2 ? { x: (hv.x * cy - hv.z * sy) / hs, z: (hv.x * sy + hv.z * cy) / hs } : { x: 0, z: 0 };
    let action: ActionKind = this.currentAction;
    let actionT = a.kind === 'none' ? (this.blocking ? 1 : 0) : Math.min(1, a.t / a.dur);
    if (this.statuses.has('stun') && a.kind !== 'stagger' && a.kind !== 'dead') { action = 'stagger'; actionT = 0.5; }
    if (this.mounted && a.kind === 'none') { action = 'sit'; actionT = 1; }
    if (a.kind === 'emote' && a.anim === 'sit') actionT = Math.min(1, a.t * 2);
    this.lastAnim = {
      speed: a.kind === 'dodge' || this.mounted ? 0 : hs, localMove: local, grounded: this.grounded || !!this.leapState, verticalVel: this.leapState ? 0 : this.velocity.y,
      sprinting: this.sprinting, action, actionT,
    };
    this.anim.update(dt, this.lastAnim);
    this.model.update(dt);
    const vis = this.statuses.has('invisible') ? 0.35 : 1;
    if (this.model.meshes[0] && this.model.meshes[0].visibility !== vis) for (const mm of this.model.meshes) mm.visibility = vis;

    // stars orbit and fire
    this.updateStars(dt);

    if (this.grounded && hs > 1 && a.kind !== 'dodge' && !this.mounted) {
      this.stepAcc += hs * dt;
      if (this.stepAcc > (this.sprinting ? 1.05 : 0.85)) { this.stepAcc = 0; this.onFootstep?.(); }
    }
  }

  private tickTimers(dt: number): void {
    for (const [k, v] of this.cooldowns) { if (v > 0) this.cooldowns.set(k, Math.max(0, v - dt)); }
    this.iframeT = Math.max(0, this.iframeT - dt);
    this.parryOpen = Math.max(0, this.parryOpen - dt);
    this.spawnShield = Math.max(0, this.spawnShield - dt);
    this.cheatDeathCd = Math.max(0, this.cheatDeathCd - dt);
    this.secondWindCd = Math.max(0, this.secondWindCd - dt);
    this.dodgeEmpower = Math.max(0, this.dodgeEmpower - dt);
    this.bloodrushT -= dt;
    if (this.bloodrushT <= 0) this.bloodrush = 0;
  }

  get shielded(): boolean { return this.spawnShield > 0; }

  private updateStars(dt: number): void {
    for (let i = this.stars.length - 1; i >= 0; i--) {
      const s = this.stars[i];
      s.t -= dt;
      const ang = this.world.time * 2.2 + (i / Math.max(1, this.stars.length)) * Math.PI * 2;
      s.mesh.position.set(this.position.x + Math.cos(ang) * 1.3, this.position.y + 2.1 + Math.sin(ang * 2) * 0.15, this.position.z + Math.sin(ang) * 1.3);
      s.cd -= dt;
      if (s.cd <= 0) {
        const t = this.world.nearestHostile(this, this.position, 18);
        if (t) {
          s.cd = hasSpecial(this.state.mods, 'star_power') ? 1.4 : 2;
          const caster: Caster = { ...this.casterView, target: () => t };
          this.world.cast(caster, [{ kind: 'projectile', speed: 30, range: 22, damage: hasSpecial(this.state.mods, 'star_power') ? 0.9 : 0.6, radius: 0.4, homing: true, dtype: 'magic', visual: 'star', size: 0.6 }], { yaw: Math.atan2(t.position.x - this.position.x, t.position.z - this.position.z) });
        } else s.cd = 0.5;
      }
      if (s.t <= 0 || !this.alive) { s.mesh.dispose(); this.stars.splice(i, 1); }
    }
  }

  private syncModel(): void {
    const p = this.cc.getPosition();
    this.position.set(p.x, p.y - MOVEMENT.capsuleHeight / 2, p.z);
    this.aimPoint.set(this.position.x, this.position.y + 1.3, this.position.z);
    this.model.root.position.copyFrom(this.position);
    if (this.mounted) this.model.root.position.y += 0.9;
    this.model.root.rotationQuaternion = Quaternion.RotationYawPitchRoll(this.yaw, 0, 0);
  }

  private findSoftTarget(actors: Iterable<Actor>, cam: ThirdPersonCamera): Actor | null {
    let best: Actor | null = null, bestScore = Infinity;
    const cf = cam.forward;
    for (const t of actors) {
      if (!t.alive || !t.targetable || t === this || !this.world.hostile(this, t)) continue;
      const to = t.position.subtract(this.position);
      to.y = 0;
      const d = to.length();
      if (d > 28 || d < 0.01) continue;
      const dot = Vector3.Dot(to.scale(1 / d), cf);
      if (dot < 0.8 && d > 3.5) continue;
      const score = d * (2.2 - dot);
      if (score < bestScore) { bestScore = score; best = t; }
    }
    return best;
  }

  private toggleLock(actors: Iterable<Actor>, cam: ThirdPersonCamera): void {
    if (this.lockTarget) { this.lockTarget = null; return; }
    let best: Actor | null = null, bestScore = Infinity;
    const cf = cam.forward;
    for (const t of actors) {
      if (!t.alive || !t.targetable || t === this || !this.world.hostile(this, t)) continue;
      const to = t.position.subtract(this.position);
      const d = to.length();
      if (d > 32) continue;
      to.y = 0;
      const dot = Vector3.Dot(to.normalize(), cf);
      if (dot < 0.2) continue;
      const score = d * (2 - dot);
      if (score < bestScore) { bestScore = score; best = t; }
    }
    this.lockTarget = best;
  }
}
