import { Vector3, type Scene } from '@babylonjs/core';
import { Enemy, makeView, type EnemyEnv } from '../entities/Enemy';
import { ENEMIES, type EnemyDef } from '../data/enemies';
import { BOSS_LIST, type BossDef } from '../data/bosses';
import { SPAWNS, FIXED_SPAWNS } from '../data/spawns';
import { SHRINES } from '../data/shrines';
import { ZONES } from '../data/zones';
import { NET } from '../data/net';
import { mulberry32 } from '../world/noise';
import type { Heightmap } from '../world/Heightmap';
import type { CombatWorld } from '../combat/CombatWorld';
import type { Actor, HitInfo } from '../combat/Actor';
import type { NetSession } from '../net/NetSession';
import type { Overlay } from '../ui/Overlay';
import type { Renderer } from '../core/Renderer';
import type { ActionKind } from '../entities/CharacterAnimator';

const ACTIONS: ActionKind[] = ['none', 'attack1', 'attack2', 'attack3', 'heavy', 'thrust', 'cast', 'shoot', 'throw', 'slam', 'channel', 'stagger', 'hit', 'dead'];

export interface KillInfo { id: string; def: string; level: number; pos: Vector3; contributors: string[]; boss: boolean; elite: boolean }

/** The vault and other underground floors sit at fixed heights. */
export const VAULT_Y = -160;

/**
 * Owns every enemy on the island. Spawns are generated deterministically from data/spawns.ts so all clients agree
 * on ids. The world authority simulates enemies near any player and streams compact snapshots; other clients
 * interpolate proxies and forward their hits. Views (models) exist only near the camera.
 */
export class EnemyManager {
  readonly enemies: Enemy[] = [];
  readonly byId = new Map<string, Enemy>();
  readonly bosses: Enemy[] = [];
  private dynCount = 0;
  private sendAcc = 0;
  private time = 0;
  private views = 0;
  night = false;
  /** game hooks */
  onKill: ((k: KillInfo) => void) | null = null;
  onBossPhase: ((e: Enemy, phase: number) => void) | null = null;
  onPlayerHit: ((hit: HitInfo, enemyId: string) => void) | null = null;
  partyPlayers: () => Actor[] = () => [];
  summonActors: Actor[] = [];
  /** extra check used to keep summons alive only for their owner */
  private env: EnemyEnv;

  constructor(private scene: Scene, private hm: Heightmap, private world: CombatWorld, private net: NetSession, private overlay: Overlay, private renderer: Renderer) {
    const self = this;
    this.env = {
      world,
      groundAt: (x, z, y) => self.groundAt(x, z, y),
      forwardHit: (e, hit) => net.toAuthority({ t: 'ehit', id: e.id, h: packHit(hit) }),
      forwardAid: (e, a) => net.toAuthority({ t: 'eaid', id: e.id, a }),
      onAttackStart: (e, idx) => { if (!e.owner) net.send({ t: 'ea', id: e.id, i: idx, yw: +e.yaw.toFixed(2), ph: e.phase }); },
      onDeath: (e, killer) => self.handleDeath(e, killer),
      onPhase: (e, ph) => { net.sendAll({ t: 'bph', id: e.id, ph }); },
      summon: (e, enemyId, count) => self.summonAdds(e, enemyId, count),
      playerCount: (e) => self.partyPlayers().filter((p) => p.alive && Vector3.Distance(p.position, e.home) < (e.bossDef?.arenaRadius ?? 40) * 1.2).length || 1,
    };
    this.buildSpawns();
    this.wireNet();
  }

  groundAt(x: number, z: number, y: number): number {
    if (y < -60) return VAULT_Y;
    return Math.max(this.hm.getHeight(x, z), -2.5);
  }

  // ------------------------------------------------------------------ spawning
  private add(e: Enemy): Enemy {
    e.setEnv(this.env);
    e.local = this.net.isAuthority;
    this.enemies.push(e);
    this.byId.set(e.id, e);
    this.world.add(e);
    return e;
  }

  private buildSpawns(): void {
    let n = 0;
    const bossSpots = BOSS_LIST.map((b) => b.arena);
    for (const zs of SPAWNS) {
      const zone = ZONES.find((z) => z.id === zs.zone);
      if (!zone) continue;
      const rnd = mulberry32(zs.seed * 7919);
      const [cx, cz] = zone.center;
      zs.groups.forEach((g) => {
        for (let c = 0; c < g.camps; c++) {
          let pos: Vector3 | null = null;
          for (let tries = 0; tries < 60 && !pos; tries++) {
            const a = rnd() * Math.PI * 2;
            const minD = g.minDist ?? 0, maxD = Math.min(g.maxDist ?? zone.radius * 0.95, zone.radius * 0.95);
            const d = minD + Math.sqrt(rnd()) * Math.max(1, maxD - minD);
            const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
            if (this.hm.zoneAt(x, z).id !== zs.zone) continue;
            const h = this.hm.getHeight(x, z);
            if (h < (zs.zone === 'sunken_temple' ? -0.3 : 1.2)) continue;
            if (this.hm.getSlope(x, z) > 0.5) continue;
            if (this.hm.roadInfluence(x, z).dist < 9) continue;
            if (Math.hypot(x, z) < 115) continue;
            if (bossSpots.some(([bx, bz]) => Math.hypot(x - bx, z - bz) < 42)) continue;
            if (SHRINES.some((s) => Math.hypot(x - s.x, z - s.z) < s.safeRadius + 12)) continue;
            pos = new Vector3(x, h, z);
          }
          if (!pos) { for (const [, k] of g.enemies) for (let i = 0; i < k; i++) n++; continue; }
          for (const [eid, k] of g.enemies) {
            const def = ENEMIES[eid];
            for (let i = 0; i < k; i++) {
              const id = `e${n++}`;
              if (!def) continue;
              const a = rnd() * Math.PI * 2, r = rnd() * g.spread;
              const p = pos.add(new Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
              p.y = this.hm.getHeight(p.x, p.z);
              const e = this.add(new Enemy(id, def, p, g.respawn));
              if (g.night || def.nightOnly) e.dormantReason = 'day';
              if (g.rare && rnd() > g.rare) { e.alive = false; e.respawnAt = 0; }
            }
          }
        }
      });
    }
    for (const f of FIXED_SPAWNS) {
      const def = ENEMIES[f.enemy];
      if (!def) continue;
      const y = f.y ?? this.hm.getHeight(f.x, f.z);
      this.add(new Enemy(f.id, def, new Vector3(f.x, y, f.z), f.respawn));
    }
    for (const b of BOSS_LIST) {
      const y = b.y ?? this.hm.getHeight(b.arena[0], b.arena[1]);
      const e = this.add(new Enemy(`boss_${b.id}`, b, new Vector3(b.arena[0], y, b.arena[1]), b.respawnMin * 60, b.level, true));
      e.radius = b.radius;
      if (b.requires === 'erased_all') { e.dormantReason = 'hidden'; e.alive = false; e.respawnAt = -1; e.targetable = false; }
      this.bosses.push(e);
    }
  }

  private summonAdds(boss: Enemy, enemyId: string, count: number): void {
    const def = ENEMIES[enemyId];
    if (!def) return;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const p = boss.position.add(new Vector3(Math.cos(a) * 5, 0, Math.sin(a) * 5));
      p.y = this.groundAt(p.x, p.z, boss.position.y + 2);
      const id = `d${this.net.selfId.slice(0, 4)}${this.dynCount++}`;
      this.spawnDynamic(id, enemyId, p, boss.level, 60);
      this.net.send({ t: 'esp', id, d: enemyId, x: +p.x.toFixed(1), y: +p.y.toFixed(1), z: +p.z.toFixed(1), lv: boss.level });
    }
  }

  private spawnDynamic(id: string, enemyId: string, p: Vector3, level: number, life: number): Enemy | null {
    const def = ENEMIES[enemyId];
    if (!def || this.byId.has(id)) return null;
    const e = this.add(new Enemy(id, def, p, 0, level));
    e.expires = this.world.time + life;
    e.respawnAt = -1;
    this.world.vfx.burst(p.add(new Vector3(0, 1, 0)), [0.5, 0.9, 0.4], 25, { speed: 3, up: 1.2 });
    return e;
  }

  /** Wake a hidden boss (the Forgotten Sixth) for everyone. */
  awakenHidden(id: string, fromNet = false): void {
    const e = this.byId.get(id);
    if (!e || e.alive) return;
    e.dormantReason = null;
    e.targetable = true;
    e.revive();
    e.respawnAt = 0;
    this.world.vfx.burst(e.position.add(new Vector3(0, 2, 0)), [1.5, 1.5, 1.6], 80, { speed: 6, up: 3, life: 1.5, size: 0.6 });
    if (!fromNet) this.net.send({ t: 'wake', id });
  }

  /** A tamed pet: a permanent local summon that follows its owner. */
  spawnPet(owner: Actor, enemyDef: string, id: string, name: string, level: number, power: number, hpMul: number): Enemy | null {
    const def = ENEMIES[enemyDef];
    if (!def) return null;
    const p = owner.position.add(new Vector3(Math.sin(owner.yaw + 2) * 2, 0, Math.cos(owner.yaw + 2) * 2));
    p.y = this.groundAt(p.x, p.z, owner.position.y + 1);
    const e = new Enemy(id, { ...def, passive: false }, p, 0, level);
    e.team = 'players';
    e.owner = owner.id;
    e.name = name;
    e.power = power;
    e.maxHp = Math.round(owner.maxHp * hpMul);
    e.hp = e.maxHp;
    e.expires = 0;
    e.setEnv(this.env);
    e.local = true;
    this.enemies.push(e);
    this.byId.set(e.id, e);
    this.world.add(e);
    return e;
  }

  /** seconds until a dead enemy returns (best known) */
  respawnIn(e: Enemy): number { return e.alive ? 0 : Math.max(0, e.respawnAt - this.time); }

  despawn(id: string): void { const e = this.byId.get(id); if (e) this.remove(e); }

  /** Player summons (wolves, skeletons, saplings…): local to their owner. */
  spawnSummon(owner: Actor, power: number, kind: string, count: number, duration: number): void {
    const map: Record<string, string> = { wolf: 'grove_wolf', skeleton: 'summoned_skeleton', beast: 'wild_boar', sapling: 'sapling', spirit: 'restless_shade', rune: 'restless_shade', star: 'restless_shade' };
    const def = ENEMIES[map[kind] ?? 'grove_wolf'];
    for (let i = 0; i < count; i++) {
      const a = owner.yaw + (i - (count - 1) / 2) * 0.7;
      const p = owner.position.add(new Vector3(Math.sin(a) * 2, 0, Math.cos(a) * 2));
      p.y = this.groundAt(p.x, p.z, owner.position.y + 1);
      const e = new Enemy(`${owner.id}#s${this.dynCount++}`, def, p, 0, owner.level);
      e.team = 'players';
      e.owner = owner.id;
      e.name = `${owner.name}'s ${def.name.replace(/^(Grove |Wild |Risen |Corrupted |Restless )/, '')}`;
      e.power = power * 0.45;
      e.maxHp = Math.round(owner.maxHp * 0.6);
      e.hp = e.maxHp;
      e.expires = this.world.time + duration;
      e.targetable = true;
      e.setEnv(this.env);
      e.local = true;
      this.enemies.push(e);
      this.byId.set(e.id, e);
      this.world.add(e);
      this.world.vfx.burst(p.add(new Vector3(0, 1, 0)), [0.7, 0.9, 1.3], 25, { speed: 3, up: 1.2 });
    }
  }

  private remove(e: Enemy): void {
    e.view?.dispose();
    if (e.view) { this.views--; this.overlay.remove(`e_${e.id}`); }
    e.view = null;
    this.world.remove(e.id);
    this.byId.delete(e.id);
    const i = this.enemies.indexOf(e);
    if (i >= 0) this.enemies.splice(i, 1);
  }

  // ------------------------------------------------------------------ deaths
  private handleDeath(e: Enemy, killer: string | null): void {
    e.respawnAt = this.time + (e.respawnSec > 0 ? e.respawnSec : 1e9);
    if (e.owner) return; // summons just expire
    if (e.expires && !e.contributors.size) return;
    const contributors = [...e.contributors];
    if (killer && !contributors.includes(killer.split('#')[0])) contributors.push(killer.split('#')[0]);
    this.net.sendAll({ t: 'kill', id: e.id, c: contributors, x: +e.position.x.toFixed(1), y: +e.position.y.toFixed(1), z: +e.position.z.toFixed(1), lv: e.level });
  }

  // ------------------------------------------------------------------ network
  private wireNet(): void {
    const net = this.net;
    net.on('es', (m) => {
      if (net.isAuthority) return;
      const ts = m.ts as number;
      for (const r of m.l as number[][]) {
        const e = this.byId.get(`e${r[0]}`) ?? this.byId.get(String(r[9] ?? ''));
        if (!e) continue;
        this.applySnap(e, ts, r);
      }
      for (const r of (m.d ?? []) as [string, number, number, number, number, number, number, number, number][]) {
        const e = this.byId.get(r[0]);
        if (!e) continue;
        this.applySnap(e, ts, [0, r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[8]]);
      }
    });
    net.on('ea', (m) => {
      if (net.isAuthority) return;
      const e = this.byId.get(m.id as string);
      if (!e || !e.alive) return;
      if (e.bossDef) e.phase = m.ph as number;
      e.startAttack(m.i as number, true, m.yw as number);
    });
    net.on('ehit', (m) => {
      if (!net.isAuthority) return;
      const e = this.byId.get(m.id as string);
      if (!e || !e.alive) return;
      const hit = unpackHit(m.h as number[] & Record<string, unknown>);
      const src = this.world.actors.get(hit.sourceId.split('#')[0]);
      if (src && Vector3.Distance(src.position, e.position) > 90) return; // implausible
      e.apply(hit);
    });
    net.on('eaid', (m) => {
      if (!net.isAuthority) return;
      const e = this.byId.get(m.id as string);
      if (e && e.alive) { e.local = true; e.aid(m.a as never); }
    });
    net.on('eparried', (m) => {
      if (!net.isAuthority) return;
      this.byId.get(m.id as string)?.parried();
    });
    net.on('kill', (m) => {
      const e = this.byId.get(m.id as string);
      if (e && !net.isAuthority) { e.alive = false; e.hp = 0; e.deadT = 0; e.cur = null; e.respawnAt = this.time + (e.respawnSec > 0 ? e.respawnSec : 1e9); }
      const def = e?.def;
      if (!def) return;
      this.onKill?.({
        id: m.id as string, def: def.id, level: m.lv as number, pos: new Vector3(m.x as number, m.y as number, m.z as number), contributors: m.c as string[],
        boss: !!e?.boss, elite: !!(def as EnemyDef).elite,
      });
    });
    net.on('esp', (m) => {
      if (net.isAuthority) return;
      this.spawnDynamic(m.id as string, m.d as string, new Vector3(m.x as number, m.y as number, m.z as number), m.lv as number, 60);
    });
    net.on('bph', (m) => {
      const e = this.byId.get(m.id as string);
      if (!e) return;
      if (m.ph as number >= 0) e.phase = m.ph as number;
      if (m.ph === -1) e.engaged = true;
      if (m.ph === -2) e.engaged = false;
      this.onBossPhase?.(e, m.ph as number);
    });
    net.on('wake', (m) => this.awakenHidden(m.id as string, true));
    net.on('edmg', (m) => {
      this.onPlayerHit?.(unpackHit(m.h as never), m.e as string);
    });
    net.onAuthorityChange = ((prev) => (mine: boolean) => {
      prev?.(mine);
      for (const e of this.enemies) if (!e.owner) e.local = mine;
    })(net.onAuthorityChange);
  }

  private applySnap(e: Enemy, ts: number, r: number[]): void {
    const alive = r[8] === 1;
    if (alive && !e.alive) { e.revive(); e.position.set(r[1], r[2], r[3]); }
    e.alive = alive;
    e.pushSnap(ts, r[1], r[2], r[3], r[4]);
    e.hp = (r[5] / 1000) * e.maxHp;
    e.netAction = ACTIONS[r[6]] ?? 'none';
    e.netActionT = r[7] / 100;
  }

  private sendSnapshots(awake: Enemy[]): void {
    const l: number[][] = [];
    const d: (string | number)[][] = [];
    for (const e of awake) {
      if (e.owner) continue;
      const code = ACTIONS.indexOf(e.actionCode as ActionKind);
      const row = [+e.position.x.toFixed(2), +e.position.y.toFixed(2), +e.position.z.toFixed(2), +e.yaw.toFixed(2), Math.round((e.hp / e.maxHp) * 1000), Math.max(0, code), Math.round(e.actionT * 100), e.alive ? 1 : 0];
      if (e.id.startsWith('e')) l.push([+e.id.slice(1), ...row]);
      else d.push([e.id, ...row]);
    }
    if (l.length || d.length) this.net.send({ t: 'es', ts: performance.now() / 1000, l, d });
  }

  // ------------------------------------------------------------------ frame
  update(dt: number, camPos: Vector3, players: Actor[], lockId: string | null): void {
    this.time += dt;
    const auth = this.net.isAuthority;
    const simR = NET.simRadius;
    const awake: Enemy[] = [];
    const now = performance.now() / 1000;
    const hostilesToSummons = (s: Enemy): Actor[] => this.enemies.filter((x) => x.alive && x.team === 'enemies' && x.targetable && Vector3.DistanceSquared(x.position, s.position) < 900);
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      // dormant by time of day
      if (e.dormantReason === 'day') {
        const wantAlive = this.night;
        if (!wantAlive && e.alive && !e.target) { e.alive = false; e.respawnAt = 0; }
      }
      // summons (local only)
      if (e.owner) {
        if (!e.alive || (e.expires && this.world.time > e.expires)) { this.remove(e); continue; }
        e.simulate(dt, hostilesToSummons(e));
        const owner = players.find((p) => p.id === e.owner);
        const goal = e.anchor ?? owner?.position;
        if (goal && !e.target && Vector3.Distance(goal, e.position) > (e.anchor ? 1 : 4)) {
          const d = goal.subtract(e.position); d.y = 0;
          const l = d.length();
          const sp = Math.max(5.5, e.def.speed * (l > 12 ? 1.6 : 1));
          e.moveBy((d.x / l) * Math.min(l, sp * dt), (d.z / l) * Math.min(l, sp * dt));
          e.yaw = Math.atan2(d.x, d.z);
          e.followSpeed = sp;
        } else e.followSpeed = 0;
        if (owner && Vector3.Distance(owner.position, e.position) > 40) e.position.copyFrom(owner.position);
        this.manageView(e, camPos, lockId);
        continue;
      }
      let near = false;
      for (const p of players) {
        const dx = p.position.x - e.position.x, dz = p.position.z - e.position.z;
        if (dx * dx + dz * dz < simR * simR && Math.abs(p.position.y - e.position.y) < 80) { near = true; break; }
      }
      if (auth) {
        e.local = true;
        if (!e.alive) {
          // respawn
          if (e.respawnAt >= 0 && this.time >= e.respawnAt && (e.dormantReason !== 'day' || this.night)) {
            const blocking = players.some((p) => Vector3.Distance(p.position, e.home) < (e.boss ? 0 : 25));
            if (!blocking) { e.revive(); }
          }
          if (e.expires && e.deadT > 4) { this.remove(e); continue; }
          if (near) awake.push(e);
          e.simulate(dt, players);
        } else if (near || e.target || e.engaged) {
          e.awake = true;
          e.simulate(dt, players);
          awake.push(e);
        } else e.awake = false;
      } else {
        e.local = false;
        if (near) { e.interpolate(now); if (e.cur) e.runAttack(dt); }
        if (!e.alive) e.deadT += dt;
        if (e.expires && (this.world.time > e.expires + 5 || (!e.alive && e.deadT > 4))) { this.remove(e); continue; }
      }
      this.manageView(e, camPos, lockId);
    }
    if (auth && this.net.online) {
      this.sendAcc += dt;
      if (this.sendAcc >= 1 / NET.enemyHz) { this.sendAcc = 0; this.sendSnapshots(awake); }
    }
  }

  private manageView(e: Enemy, camPos: Vector3, lockId: string | null): void {
    const dx = camPos.x - e.position.x, dz = camPos.z - e.position.z, dy = camPos.y - e.position.y;
    const d2 = dx * dx + dz * dz + dy * dy * 0.25;
    const viewR = e.boss ? 200 : e.elite ? 140 : 105;
    const want = (e.alive || e.deadT < 4) && d2 < viewR * viewR && e.dormantReason !== 'hidden';
    if (want && !e.view) {
      if (this.viewBudget <= 0) return;
      this.viewBudget--;
      e.view = makeView(this.scene, e.def as EnemyDef, `en_${e.id}`);
      this.renderer.addShadowCasters(e.view.meshes);
      if (e.boss && e.def.model.kind === 'humanoid') e.view.root.scaling.setAll((e.def.model as { scale?: number }).scale ?? 1);
      const kind = e.owner ? 'pet' : e.boss || e.elite ? 'elite' : e.passive ? 'npc' : 'enemy';
      this.overlay.add(`e_${e.id}`, e.name, kind, { hp: true, range: e.boss ? 90 : 45, sub: e.owner ? '' : `Lv ${e.level}${e.elite ? ' · Elite' : ''}` });
      this.views++;
    } else if (!want && e.view) {
      this.renderer.removeShadowCasters(e.view.meshes);
      e.view.dispose();
      e.view = null;
      this.overlay.remove(`e_${e.id}`);
      this.views--;
    }
    if (e.view) {
      e.updateView(this.lastDt);
      const showPlate = e.alive && (e.hp < e.maxHp || e.target || lockId === e.id || e.boss || e.elite || d2 < 400) && e.targetable;
      this.overlay.set(`e_${e.id}`, e.aimPoint.add(new Vector3(0, (e.view.height ?? 1.8) * 0.5 + 0.35, 0)), showPlate, e.hp / e.maxHp);
    }
  }
  private viewBudget = 0;
  private lastDt = 0.016;

  /** Call each frame before update with the frame dt (for view animation) */
  beginFrame(dt: number): void { this.lastDt = dt; this.viewBudget = 3; }

  nearestBoss(pos: Vector3, r: number): Enemy | null {
    for (const b of this.bosses) if (b.alive && (b.engaged || b.target) && Vector3.Distance(b.position, pos) < r) return b;
    return null;
  }

  bossDef(id: string): BossDef | null { return (this.byId.get(`boss_${id}`)?.def as BossDef) ?? null; }
}

/** Compact hit serialization (only the fields the victim needs). */
export function packHit(h: HitInfo): Record<string, unknown> {
  return {
    a: Math.round(h.amount * 10) / 10, p: Math.round(h.posture), d: h.dtype, c: h.crit ? 1 : 0, x: +h.dir.x.toFixed(2), z: +h.dir.z.toFixed(2), k: h.knock,
    s: h.status, sd: h.statusDur, sm: h.statusMag, pw: Math.round(h.power), si: h.sourceId, sn: h.sourceName, sk: h.sourceKind, r: h.ranged ? 1 : 0,
    ub: h.unblockable ? 1 : 0, up: h.unparryable ? 1 : 0, l: h.level, pv: h.pvp ? 1 : 0, ab: h.ability,
  };
}
export function unpackHit(m: Record<string, unknown>): HitInfo {
  return {
    amount: m.a as number, posture: m.p as number, dtype: m.d as HitInfo['dtype'], crit: !!m.c, dir: { x: m.x as number, z: m.z as number }, knock: (m.k as number) ?? 0,
    status: m.s as HitInfo['status'], statusDur: m.sd as number, statusMag: m.sm as number, power: (m.pw as number) ?? 0, sourceId: m.si as string, sourceName: m.sn as string,
    sourceKind: m.sk as HitInfo['sourceKind'], ranged: !!m.r, unblockable: !!m.ub, unparryable: !!m.up, level: (m.l as number) ?? 1, pvp: !!m.pv, ability: m.ab as string,
  };
}
