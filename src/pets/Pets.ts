import { Vector3 } from '@babylonjs/core';
import type { Game } from '../core/Game';
import type { NetSession } from '../net/NetSession';
import { PETS, PET_MAX_LEVEL, petXpToNext, type PetDef } from '../data/pets';
import { ENEMIES } from '../data/enemies';
import { itemDef } from '../data/items';
import { MOVEMENT } from '../data/movement';
import { specialCount } from '../combat/damage';
import type { Enemy } from '../entities/Enemy';
import { BeastModel } from '../entities/BeastModel';
import { newUid } from '../items/Inventory';
import type { PetSave } from '../progression/save';

export type PetMode = 'follow' | 'attack' | 'stay' | 'passive';
const RARITY_POWER: Record<PetDef['rarity'], number> = { common: 1, uncommon: 1.12, rare: 1.25, epic: 1.4, legendary: 1.6, mythic: 1.8 };

interface Out { save: PetSave; def: PetDef; actor: Enemy | null; koUntil: number; cd: number }

/** Taming, companions (1 out, 2 for Beastmasters), pet commands, levels, abilities and rideable mounts. */
export class Pets {
  mode: PetMode = 'follow';
  private out: Out[] = [];
  private channel: { target: Enemy; t: number; bait: string } | null = null;
  private candidate: Enemy | null = null;
  private time = 0;
  private mount: BeastModel | null = null;
  private net: NetSession | null = null;

  constructor(private game: Game) {
    game.interact.add({
      id: 'tame', pos: new Vector3(), radius: 4.5, height: 1.2,
      label: () => (this.channel ? `Taming… ${Math.round((1 - this.channel.t / 3) * 100)}%` : `Tame ${this.candidate?.name ?? ''} (needs bait)`),
      enabled: () => !!this.candidate || !!this.channel,
      act: () => this.startTaming(),
    });
  }

  private get save() { return this.game.save; }
  get beastmaster(): boolean { return this.save.path === 'beastmaster'; }
  get maxOut(): number { return this.beastmaster ? 2 : 1; }
  get activeDef(): string | null { return this.out[0]?.def.id ?? null; }
  get lootLuck(): number { return this.out.some((o) => o.def.utility === 'find_loot') ? 0.12 : 0; }
  get list(): PetSave[] { return this.save.pets; }

  wire(net: NetSession): void {
    this.net = net;
    net.on('tamed', (m) => {
      if (!net.isAuthority) return;
      const e = this.game.enemies?.byId.get(m.id as string);
      if (e && e.alive) { e.alive = false; e.hp = 0; e.respawnAt = 0; e.deadT = 5; }
    });
    for (const p of this.save.pets.filter((x) => x.active).slice(0, this.maxOut)) this.summon(p);
    this.applyMods();
  }

  // ------------------------------------------------------------------ taming
  private findCandidate(): Enemy | null {
    const em = this.game.enemies;
    if (!em || this.channel) return this.channel?.target ?? null;
    const p = this.game.player;
    let best: Enemy | null = null, bd = 4.5;
    for (const e of em.enemies) {
      if (!e.alive || e.owner || !(e.def as { tame?: string }).tame) continue;
      const d = Vector3.Distance(e.position, p.position);
      if (d < bd && e.hp / e.maxHp <= 0.3) { bd = d; best = e; }
    }
    return best;
  }

  private bestBait(min: number): string | null {
    const baits = ['bait_ambrosia', 'bait_olive', 'bait_honey'];
    for (const id of baits) {
      const q = itemDef(id)?.use?.bait ?? 0;
      if (q >= min && this.game.cs.inv.count(id) > 0) return id;
    }
    return null;
  }

  private startTaming(): void {
    const e = this.candidate;
    if (!e || this.channel) return;
    const petId = (e.def as { tame?: string }).tame!;
    const def = PETS[petId];
    if (!def) return;
    if (def.id === 'pet_pegasus' && !this.save.flags.pegasus_quest) { this.game.toasts.show('The foal shies away. It does not know you yet.', 'info'); return; }
    if (this.save.pets.length >= 12) { this.game.toasts.show('Your stable is full (12). Release a pet at Pyrrha’s stable.', 'warn'); return; }
    const bait = this.bestBait(def.minBait);
    if (!bait) { this.game.toasts.show(def.minBait > 1.5 ? 'This animal only cares for Ambrosia Cake.' : def.minBait > 1 ? 'You need Olive Bait or better.' : 'You need taming bait (Honey Cake).', 'warn'); return; }
    this.channel = { target: e, t: 3, bait };
    this.game.toasts.show(`Offering ${itemDef(bait)!.name}… stay still.`, 'info', 2500);
  }

  interrupt(): void {
    if (!this.channel) return;
    this.channel = null;
    this.game.toasts.show('Taming interrupted', 'warn', 1800);
  }

  private finishTaming(): void {
    const ch = this.channel!;
    this.channel = null;
    const e = ch.target;
    if (!e.alive) return;
    const def = PETS[(e.def as { tame?: string }).tame!];
    this.game.cs.inv.take(ch.bait, 1);
    const baitQ = itemDef(ch.bait)?.use?.bait ?? 1;
    const lvl = Math.max(0.5, Math.min(1.3, 1 + (this.save.level - e.level) * 0.03));
    let chance = def.tameChance * (0.75 + 0.25 * (baitQ / def.minBait)) * lvl * (this.beastmaster ? 1.5 : 1);
    chance = Math.min(0.95, chance);
    if (Math.random() > chance) {
      this.game.toasts.show(`${e.name} snaps the bait and bolts! (${Math.round(chance * 100)}% chance)`, 'warn', 3500);
      e.statuses.clear();
      return;
    }
    const ps: PetSave = { uid: newUid(), def: def.id, name: def.name, level: Math.max(1, Math.min(PET_MAX_LEVEL, Math.round(e.level * 0.5))), xp: 0, active: false };
    this.save.pets.push(ps);
    if (this.game.net?.isAuthority) { e.alive = false; e.hp = 0; e.respawnAt = 0; e.deadT = 5; } else this.net?.toAuthority({ t: 'tamed', id: e.id });
    e.alive = false;
    this.game.toasts.show(`You tamed a ${def.name}! Manage it at the stable or in the pet menu (F to use its ability).`, 'good', 6000);
    this.game.audio.levelUp();
    this.game.combat.vfx.burst(e.position.add(new Vector3(0, 1, 0)), [1.4, 1.1, 0.6], 50, { speed: 3, up: 2.5, life: 1.2 });
    this.game.story.setFlag('tamed_pet');
    this.game.story.setFlag(`tamed_${def.id}`);
    if (def.id === 'pet_pegasus') this.game.story.setFlag('tamed_pet_pegasus');
    if (this.out.length < this.maxOut) this.setActive(ps.uid, true);
  }

  // ------------------------------------------------------------------ companions
  private power(p: PetSave, def: PetDef): number {
    const pp = 1 + specialCount(this.game.cs.mods, 'pet_power') * 0.25 + (this.beastmaster ? 0.25 : 0);
    return this.game.cs.power * (0.28 + p.level * 0.006) * RARITY_POWER[def.rarity] * pp;
  }

  private summon(p: PetSave): void {
    const def = PETS[p.def];
    if (!def || !this.game.enemies) return;
    const slot = this.out.length;
    const actor = this.game.enemies.spawnPet(this.game.player, def.enemy, `${this.game.player.id}#pet${slot}`, p.name, Math.max(1, p.level * 2), this.power(p, def), 0.45 + p.level * 0.01);
    this.out.push({ save: p, def, actor, koUntil: 0, cd: 0 });
  }

  setActive(uid: string, on: boolean): void {
    const p = this.save.pets.find((x) => x.uid === uid);
    if (!p) return;
    if (this.mount) this.dismount();
    if (on) {
      if (this.out.some((o) => o.save.uid === uid)) return;
      if (this.out.length >= this.maxOut) this.setActive(this.out[0].save.uid, false);
      p.active = true;
      this.summon(p);
    } else {
      p.active = false;
      const i = this.out.findIndex((o) => o.save.uid === uid);
      if (i >= 0) { const o = this.out[i]; if (o.actor) this.game.enemies?.despawn(o.actor.id); this.out.splice(i, 1); }
    }
    this.applyMods();
  }

  rename(uid: string, name: string): void {
    const p = this.save.pets.find((x) => x.uid === uid);
    if (!p) return;
    p.name = name.slice(0, 20) || PETS[p.def]?.name || 'Pet';
    const o = this.out.find((x) => x.save.uid === uid);
    if (o?.actor) { o.actor.name = p.name; this.game.overlay.rename(`e_${o.actor.id}`, p.name); }
  }

  release(uid: string): void {
    this.setActive(uid, false);
    this.save.pets = this.save.pets.filter((x) => x.uid !== uid);
  }

  private applyMods(): void { this.game.cs.setPet(this.out[0]?.def.id ?? null); }

  /** F: the first pet's highest unlocked ability. */
  useAbility(): void {
    const o = this.out.find((x) => x.actor && x.actor.alive && x.cd <= 0);
    if (!o || !o.actor) { if (this.out.length) this.game.toasts.show('Your pet is not ready', 'info', 1200); return; }
    const ab = [...o.def.abilities].reverse().find((a) => a.level <= o.save.level) ?? o.def.abilities[0];
    const p = this.game.player;
    const tgt = p.lockTarget ?? p.softTarget ?? this.game.combat.nearestHostile(o.actor, o.actor.position, 14);
    if (tgt) { o.actor.target = tgt; o.actor.yaw = Math.atan2(tgt.position.x - o.actor.position.x, tgt.position.z - o.actor.position.z); }
    o.cd = ab.cooldown;
    this.game.combat.cast(o.actor.caster, ab.effects, {});
    this.game.combat.vfx.ring(o.actor.position, 2.5, [1.2, 1.0, 0.5], 0.4, 0.15);
  }

  addXp(xp: number): void {
    for (const o of this.out) {
      const p = o.save;
      if (p.level >= PET_MAX_LEVEL) continue;
      p.xp += xp;
      while (p.level < PET_MAX_LEVEL && p.xp >= petXpToNext(p.level)) {
        p.xp -= petXpToNext(p.level);
        p.level++;
        this.game.toasts.show(`${p.name} reached level ${p.level}`, 'good', 2500);
        const unlocked = o.def.abilities.find((a) => a.level === p.level);
        if (unlocked) this.game.toasts.show(`${p.name} learned ${unlocked.name}`, 'good', 3500);
        if (o.actor) { o.actor.power = this.power(p, o.def); o.actor.level = p.level * 2; }
      }
    }
  }
  onKill(_level: number): void { /* xp comes through addXp */ }

  // ------------------------------------------------------------------ mounts
  toggleMount(): void {
    if (this.mount) { this.dismount(); return; }
    const o = this.out.find((x) => x.def.rideable);
    const p = this.game.player;
    if (!o) { this.game.toasts.show('You need a rideable companion (Silver Stag or Golden Pegasus Foal)', 'info'); return; }
    if (this.game.inCombat()) { this.game.toasts.show('You cannot mount in combat', 'warn'); return; }
    const ed = ENEMIES[o.def.enemy];
    if (!ed || ed.model.kind !== 'beast') return;
    if (o.actor) { this.game.enemies?.despawn(o.actor.id); o.actor = null; }
    const m = ed.model;
    this.mount = new BeastModel(this.game.scene, m.beast, m.color, m.accent, m.glow, Math.max(1.15, m.scale), 'mount');
    this.mount.root.parent = p.model.root;
    this.mount.root.position.set(0, -0.9, -0.15);
    this.game.renderer.addShadowCasters(this.mount.meshes);
    p.mounted = true;
    p.mountSpeed = MOVEMENT.runSpeed * o.def.rideable!.speed;
    this.game.toasts.show(`Riding ${o.save.name}. Press G to dismount.`, 'info', 2500);
  }

  dismount(): void {
    if (!this.mount) return;
    const p = this.game.player;
    this.game.renderer.removeShadowCasters(this.mount.meshes);
    this.mount.dispose();
    this.mount = null;
    p.mounted = false;
    for (const o of this.out) if (!o.actor) { const i = this.out.indexOf(o); this.out.splice(i, 1); this.summon(o.save); }
  }

  get riding(): boolean { return !!this.mount; }

  // ------------------------------------------------------------------ frame
  update(dt: number): void {
    this.time += dt;
    const g = this.game;
    const p = g.player;
    this.candidate = this.findCandidate();
    const ti = g.interact.get('tame');
    if (ti && this.candidate) ti.pos.copyFrom(this.candidate.position);
    if (this.channel) {
      this.channel.t -= dt;
      if (!this.channel.target.alive || Vector3.Distance(this.channel.target.position, p.position) > 6 || !p.alive) this.interrupt();
      else if (this.channel.t <= 0) this.finishTaming();
    }
    if (this.mount) {
      this.mount.animate(dt, p.speed, 'none', 0, 0);
      if (!p.alive) this.dismount();
    }
    const safe = g.world.hm.zoneAt(p.position.x, p.position.z).safe;
    for (const o of this.out) {
      o.cd = Math.max(0, o.cd - dt);
      if (this.mount && o.def.rideable) continue;
      // knocked out?
      if (o.actor && !g.enemies?.byId.has(o.actor.id)) {
        o.actor = null;
        o.koUntil = this.time + 60;
        g.toasts.show(`${o.save.name} was knocked out. It recovers in 60 s (instantly in town).`, 'warn', 3500);
      }
      if (!o.actor && !this.mount && (this.time >= o.koUntil || safe)) {
        const idx = this.out.indexOf(o);
        const actor = g.enemies?.spawnPet(p, o.def.enemy, `${p.id}#pet${idx}`, o.save.name, Math.max(1, o.save.level * 2), this.power(o.save, o.def), 0.45 + o.save.level * 0.01) ?? null;
        o.actor = actor;
      }
      const a = o.actor;
      if (!a) continue;
      a.anchor = this.mode === 'stay' ? (a.anchor ?? a.position.clone()) : null;
      if (this.mode === 'passive') { a.target = null; a.cur = null; }
      else if (this.mode === 'attack' && p.lockTarget && p.lockTarget.alive && g.isHostile(p, p.lockTarget)) a.target = p.lockTarget;
      // pets never pick fights with passive wildlife on their own
      if (a.target && (a.target as Enemy).def && ((a.target as Enemy).def as { passive?: boolean }).passive && a.target !== p.lockTarget && !(a.target as Enemy).target) a.target = null;
    }
  }

  setMode(m: PetMode): void {
    this.mode = m;
    for (const o of this.out) if (o.actor) { o.actor.anchor = null; if (m === 'passive') o.actor.target = null; }
    this.game.toasts.show(`Pets: ${m}`, 'info', 1400);
  }

  frame(): { name: string; hp: number; maxHp: number; cd: number; cdMax: number; ability: string } | null {
    const o = this.out[0];
    if (!o) return null;
    const ab = [...o.def.abilities].reverse().find((a) => a.level <= o.save.level) ?? o.def.abilities[0];
    if (!o.actor) return { name: `${o.save.name} (knocked out)`, hp: 0, maxHp: 1, cd: Math.max(0, o.koUntil - this.time), cdMax: 60, ability: ab.name };
    return { name: `${o.save.name} · Lv ${o.save.level}`, hp: o.actor.hp, maxHp: o.actor.maxHp, cd: o.cd, cdMax: ab.cooldown, ability: ab.name };
  }

  persist(): void { /* pets live in save.pets already */ }
}
