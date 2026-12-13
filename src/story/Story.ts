import { Color3, Ray, StandardMaterial, Vector3, type InstancedMesh, type Mesh, type ParticleSystem } from '@babylonjs/core';
import type { Game } from '../core/Game';
import type { NetSession } from '../net/NetSession';
import { CharacterModel } from '../entities/CharacterModel';
import { CharacterAnimator } from '../entities/CharacterAnimator';
import { APPEARANCES, PENTARCHY, type Appearance } from '../data/appearances';
import { DIALOGUE, NPCS, type Cond, type DAction, type NpcDef } from '../data/npcs';
import { QUESTS, QUEST_BY_ID, type QuestDef, type QuestStep } from '../data/quests';
import { SECRETS, SECRET_BY_ID, type SecretDef } from '../data/secrets';
import { SHRINES, type ShrineDef } from '../data/shrines';
import { NODE_SPAWNS, STATIONS, VAULT } from '../data/gathering';
import { NODES, GEM_NODE_TIER, type NodeDef } from '../data/loot';
import { BOSSES } from '../data/bosses';
import { CLASSES } from '../data/classes';
import { SHRINE_OF_FIVE_FLAMES, WORLD } from '../data/world';
import { zoneById, zoneLevel, SURFACE_ZONES } from '../data/zones';
import type { ClassId } from '../data/types';
import { PropBuilder, vertexColorMaterial } from '../world/meshKit';
import { Colliders } from '../world/Colliders';
import { createFlame } from '../world/fx';
import { rollLoot } from '../items/Inventory';
import { VAULT_Y } from '../ai/EnemyManager';
import type { QuestState } from '../progression/save';
import type { Actor, HitInfo, HitResult } from '../combat/Actor';
import { StatusSet } from '../combat/Actor';
import { TrainingDummy, DriftwoodHusk } from '../entities/Targets';
import type { RGB } from '../data/zones';

function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FOG_N = 64;
const FOG_SIZE = WORLD.terrainSize;

interface NpcRuntime { def: NpcDef; model: CharacterModel | null; anim: CharacterAnimator | null; pos: Vector3; t: number; visible: boolean }
interface NodeRuntime { idx: number; def: NodeDef; pos: Vector3; inst: InstancedMesh; hits: number; until: number; zone: string }

/** A training dummy you can hit (never dies). */
class DummyActor implements Actor {
  readonly kind = 'dummy' as const;
  team: Actor['team'] = 'enemies';
  level = 1;
  readonly position: Vector3;
  readonly aimPoint: Vector3;
  radius = 0.5;
  yaw = 0;
  alive = true;
  hp = 1000; maxHp = 1000; posture = 0; maxPosture = 100; armor = 0;
  statuses = new StatusSet();
  readonly local = true;
  targetable = true;
  constructor(readonly id: string, public name: string, private d: TrainingDummy) {
    this.position = d.node.position.clone();
    this.aimPoint = d.aimPoint;
  }
  receive(hit: HitInfo): HitResult {
    this.d.onHit(new Vector3(hit.dir.x, 0, hit.dir.z));
    this.hp = this.maxHp;
    return { kind: 'hit', dealt: hit.amount, killed: false };
  }
}

/** Story, quests, dialogue, NPCs, shrines, secrets, gathering nodes, crafting stations and the Titan's Vault. */
export class Story {
  private npcs: NpcRuntime[] = [];
  private nodes: NodeRuntime[] = [];
  private checkT = 0;
  private fogT = 0;
  private fog: Uint8Array = new Uint8Array(FOG_N * FOG_N);
  private shrineFlames = new Map<string, ParticleSystem>();
  private secretMeshes = new Map<string, Mesh>();
  private brazierLit = new Map<string, { lit: Set<number>; t: number; flames: ParticleSystem[] }>();
  private net: NetSession | null = null;
  private nodeHitCd = 0;
  private stuckT = new Map<string, number>();
  private mat: StandardMaterial;
  shrineTop = 0;
  /** compass hint direction when stuck in a quest area */
  compass: { x: number; z: number } | null = null;

  constructor(private game: Game) {
    this.mat = vertexColorMaterial(game.scene);
    this.loadFog();
    this.buildNpcs();
    this.buildShrines();
    this.buildAltars();
    this.buildSecrets();
    this.buildNodes();
    this.buildStations();
    this.buildVault();
    this.adoptTargets();
  }

  private get save() { return this.game.save; }

  // ================================================================== ground probe
  /** Ground height including props (temple steps, platforms), falling back to the heightmap. */
  groundY(x: number, z: number, fromY?: number): number {
    const hm = this.game.world.hm.getHeight(x, z);
    const top = (fromY ?? hm) + 30;
    const ray = new Ray(new Vector3(x, top, z), new Vector3(0, -1, 0), 60);
    const pick = this.game.scene.pickWithRay(ray, (m) => m.isEnabled() && m.isVisible && !m.name.startsWith('en_') && m.name !== 'ocean' && !m.name.startsWith('npc') && m.getTotalVertices() > 0 && m.name !== 'beam', true);
    if (pick?.hit && pick.pickedPoint) return Math.max(hm, pick.pickedPoint.y);
    return hm;
  }

  // ================================================================== quests
  q(id: string): QuestState | undefined { return this.save.data.quests[id]; }
  active(id: string): boolean { const s = this.q(id); return !!s && !s.done; }

  begin(): void {
    if (!this.q('q_wake') && !this.save.cls) this.start('q_wake', true);
    // characters created with a dev class skip the opening
    if (this.save.cls && !this.q('q_wake')) { this.save.data.quests.q_wake = { step: 5, done: true }; this.start('q_agora', true); }
    this.refreshNpcs();
  }

  start(id: string, silent = false): void {
    const def = QUEST_BY_ID[id];
    if (!def || this.q(id)) return;
    this.save.data.quests[id] = { step: 0, done: false, counts: {}, startedAt: Date.now() };
    if (!silent) { this.game.toasts.show(`New quest: ${def.name}`, 'quest', 4500); this.game.audio.quest(); }
    this.check();
    this.game.ui?.refresh();
  }

  advance(id: string): void {
    const s = this.q(id);
    const def = QUEST_BY_ID[id];
    if (!s || s.done || !def) return;
    s.step++;
    s.counts = {};
    this.stuckT.delete(id);
    if (s.step >= def.steps.length) this.complete(def, s);
    else { this.game.toasts.show(`${def.name}: ${def.steps[s.step].text}`, 'quest', 4200); this.check(); }
    this.refreshNpcs();
    this.game.ui?.refresh();
  }

  private complete(def: QuestDef, s: QuestState): void {
    s.done = true;
    const r = def.rewards;
    this.game.toasts.show(`Quest complete: ${def.name}`, 'quest', 5000);
    this.game.audio.quest();
    if (r.gold) this.save.gold += r.gold;
    for (const [id, n] of r.items ?? []) this.game.give(id, n);
    if (r.unlock) this.unlock(r.unlock, 'quest');
    if (r.flag) this.setFlag(r.flag);
    if (r.xp) this.game.gainXp(r.xp, this.game.player.position);
    if (def.next) this.start(def.next);
    if (def.id === 'q_agora') this.start('q_road');
    void this.game.store.save(this.save);
  }

  unlock(id: string, source: string): void {
    if (this.save.unlocks.some((u) => u.id === id)) return;
    this.save.unlocks.push({ id, source });
    this.game.toasts.show('New ability unlocked: check the Relics tab (K)', 'good', 4500);
    this.game.cs.recompute();
  }

  setFlag(f: string, v: number | string | boolean = true): void {
    if (this.save.flags[f] === v) return;
    this.save.flags[f] = v;
    this.onFlag(f);
  }

  private stepDone(def: QuestDef, s: QuestState, st: QuestStep): boolean {
    const p = this.game.player.position;
    if ('kill' in st) return (s.counts?.kill ?? 0) >= st.count;
    if ('collect' in st) return this.game.cs.inv.count(st.collect) >= st.count;
    if ('flag' in st) return !!this.save.flags[st.flag];
    if ('reach' in st) return Math.hypot(p.x - st.reach[0], p.z - st.reach[1]) < st.reach[2];
    if ('level' in st) return this.save.level >= st.level;
    if ('shrines' in st) return this.save.data.shrines.length >= st.shrines;
    if ('secrets' in st) return this.secretCount(st.kind) >= st.secrets;
    void def;
    return false;
  }

  secretCount(kind?: string): number {
    return this.save.secrets.filter((id) => !kind || SECRET_BY_ID[id]?.kind === kind).length;
  }

  /** Auto-advance steps whose conditions are met. */
  check(): void {
    if (!this.save) return;
    for (const def of QUESTS) {
      const s = this.q(def.id);
      if (!s || s.done) continue;
      let guard = 0;
      while (!s.done && guard++ < 8) {
        const st = def.steps[s.step];
        if (!st || 'talk' in st || !this.stepDone(def, s, st)) break;
        this.advance(def.id);
      }
    }
  }

  onKill(defId: string): void {
    for (const def of QUESTS) {
      const s = this.q(def.id);
      if (!s || s.done) continue;
      const st = def.steps[s.step];
      if (st && 'kill' in st && st.kill.includes(defId)) {
        s.counts = s.counts ?? {};
        s.counts.kill = (s.counts.kill ?? 0) + 1;
        this.game.toasts.show(`${st.text.replace(/\s*\(\d+\)$/, '')}: ${Math.min(st.count, s.counts.kill)}/${st.count}`, 'quest', 1800);
      }
    }
    this.check();
  }
  onItem(_id: string): void { this.check(); }
  onInventory(): void { this.checkT = Math.min(this.checkT, 0.1); }
  onLevel(_lv: number): void { this.check(); }
  onZone(zone: string): void {
    const z = zoneById(zone);
    if (z && !this.save.flags[`visited_${zone}`]) {
      this.save.flags[`visited_${zone}`] = true;
      if (zone !== 'shipwreck_shore') this.game.gainXp(50 + zoneLevel(zone) * 25);
    }
  }
  onFlag(f: string): void {
    if (f === 'chose_class') this.check();
    if (f.startsWith('boss_')) this.check();
    if (f === 'tamed_pet' || f === 'won_duel' || f === 'erased_all') this.check();
    this.refreshNpcs();
    this.game.cs?.recompute();
  }

  /** HUD tracker: the main quest and up to two side quests. */
  tracker(): { title: string; lines: string[] }[] {
    const out: { title: string; lines: string[] }[] = [];
    const act = QUESTS.filter((d) => this.active(d.id));
    const main = act.filter((d) => d.kind === 'main').slice(0, 1);
    const side = act.filter((d) => d.kind === 'side' && this.save.data.quests[d.id]).slice(-2);
    for (const d of [...main, ...side]) {
      const s = this.q(d.id)!;
      const st = d.steps[s.step];
      if (!st) continue;
      let line = st.text;
      if ('kill' in st) line = `${st.text.replace(/\s*\(\d+\)$/, '')} ${s.counts?.kill ?? 0}/${st.count}`;
      if ('collect' in st) line = `${st.text.replace(/\s*\(\d+\)$/, '')} ${Math.min(st.count, this.game.cs.inv.count(st.collect))}/${st.count}`;
      if ('secrets' in st) line = `${st.text.replace(/\s*\(\d+\)$/, '')} ${this.secretCount(st.kind)}/${st.secrets}`;
      if ('shrines' in st) line = `${st.text.replace(/\s*\(\d+\)$/, '')} ${this.save.data.shrines.length}/${st.shrines}`;
      if ('level' in st) line = `${st.text} (now ${this.save.level})`;
      out.push({ title: d.name, lines: [line, `↳ ${st.hint}`] });
    }
    return out;
  }

  // ================================================================== conditions & dialogue
  cond(c: Cond | null | undefined): boolean {
    if (!c) return true;
    const s = this.save;
    if (!this.game.cs.meets(c)) return false;
    if (c.questAt) { const q = this.q(c.questAt[0]); if (!q || q.done || q.step !== c.questAt[1]) return false; }
    if (c.questActive && !this.active(c.questActive)) return false;
    if (c.questDone && !this.q(c.questDone)?.done) return false;
    if (c.questNotStarted && this.q(c.questNotStarted)) return false;
    if (c.hasItem && this.game.cs.inv.count(c.hasItem[0]) < c.hasItem[1]) return false;
    if (c.minGold !== undefined && s.gold < c.minGold) return false;
    if (c.night && this.game.tod.night < 0.5) return false;
    if (c.flags && !c.flags.every((f) => s.flags[f])) return false;
    if (c.notClass && s.cls === c.notClass) return false;
    return true;
  }

  talk(npcId: string): void {
    const n = NPCS.find((x) => x.id === npcId);
    if (!n) return;
    const entry = n.talk.find(([c]) => this.cond(c));
    if (!entry) return;
    this.showNode(n, entry[1]);
  }

  private showNode(n: NpcDef, nodeId: string): void {
    const node = DIALOGUE[nodeId];
    if (!node) { this.game.ui.closeDialogue(); return; }
    const lines = Array.isArray(node.text) ? node.text : [node.text];
    const opts = node.options.filter((o) => !o.cond || this.cond(o.cond) || (o.cond.hasItem && !o.cond.minLevel));
    this.game.ui.dialogue(n.name, n.title, lines, opts.map((o) => ({
      text: o.text,
      enabled: !o.cond || this.cond(o.cond),
      pick: () => {
        for (const a of o.actions ?? []) this.act(a);
        if (o.next) this.showNode(n, o.next);
        else if (!o.actions?.some((a) => 'open' in a || 'shop' in a)) this.game.ui.closeDialogue();
      },
    })));
  }

  private act(a: DAction): void {
    const g = this.game;
    if ('setFlag' in a) this.setFlag(a.setFlag, a.value ?? true);
    else if ('startQuest' in a) this.start(a.startQuest);
    else if ('advance' in a) this.advance(a.advance);
    else if ('give' in a) g.give(a.give[0], a.give[1]);
    else if ('take' in a) g.cs.inv.take(a.take[0], a.take[1]);
    else if ('gold' in a) { this.save.gold = Math.max(0, this.save.gold + a.gold); }
    else if ('xp' in a) g.gainXp(a.xp, g.player.position);
    else if ('unlock' in a) this.unlock(a.unlock, 'story');
    else if ('teleport' in a) { if (a.teleport === 'vault') this.enterVault(); else g.travel(new Vector3(0, 26, -20)); }
    else if ('shop' in a) { g.ui.closeDialogue(); g.ui.open('shop', a.shop); }
    else if ('open' in a) {
      g.ui.closeDialogue();
      const o = a.open;
      if (o === 'forge' || o === 'workbench' || o === 'jeweler' || o === 'alchemy') g.ui.open('craft', o);
      else if (o === 'glory') g.ui.open('shop', 'glory');
      else if (o === 'respec') { g.cs.respec(); g.toasts.show('Your stat points have been returned', 'good'); g.ui.open('character'); }
      else if (o === 'skills') g.ui.open('skills');
      else g.ui.open(o);
    }
  }

  // ================================================================== NPCs
  private buildNpcs(): void {
    for (const def of NPCS) {
      const y = def.y ?? this.groundY(def.x, def.z);
      this.npcs.push({ def, model: null, anim: null, pos: new Vector3(def.x, y, def.z), t: Math.random() * 10, visible: false });
      this.game.interact.add({
        id: `npc_${def.id}`, pos: new Vector3(def.x, y, def.z), radius: 3.2, height: 2.1,
        label: () => (def.id === 'lykos_wanted' ? 'Read the poster' : `Talk to ${def.name}`),
        enabled: () => this.npcVisible(def),
        act: () => this.talk(def.id),
      });
    }
  }

  private npcVisible(def: NpcDef): boolean { return !def.appear || this.cond(def.appear); }

  refreshNpcs(): void {
    for (const n of this.npcs) {
      const v = this.npcVisible(n.def);
      if (!v && n.model) this.disposeNpc(n);
    }
  }

  private disposeNpc(n: NpcRuntime): void {
    if (!n.model) return;
    this.game.renderer.removeShadowCasters(n.model.meshes);
    n.model.dispose();
    n.model = null;
    n.anim = null;
    this.game.overlay.remove(`npc_${n.def.id}`);
  }

  private makeNpc(n: NpcRuntime): void {
    const look: Appearance = { ...APPEARANCES.castaway, weapon: 'none', offhand: 'none', ...n.def.look } as Appearance;
    const m = new CharacterModel(this.game.scene, look, `npc_${n.def.id}`);
    m.root.position.copyFrom(n.pos);
    m.root.rotation.y = n.def.yaw;
    if (n.def.ghost) {
      for (const mesh of m.meshes) { mesh.visibility = 0.72; }
      m.material.emissiveColor = new Color3(0.25, 0.35, 0.45);
    }
    this.game.renderer.addShadowCasters(m.meshes);
    n.model = m;
    n.anim = new CharacterAnimator(m);
    this.game.overlay.add(`npc_${n.def.id}`, n.def.name, 'npc', { sub: n.def.title, range: 30 });
  }

  // ================================================================== shrines & altars
  private buildShrines(): void {
    const hm = this.game.world.hm;
    const { x: cx, z: cz } = SHRINE_OF_FIVE_FLAMES;
    let top = -Infinity;
    for (let a = 0; a < 16; a++) for (const r of [0, 6, 12]) top = Math.max(top, hm.getHeight(cx + Math.cos(a) * r, cz + Math.sin(a) * r));
    this.shrineTop = top + 0.6;
    const b = new PropBuilder(this.game.scene);
    const col = new Colliders(this.game.scene, 'shrineFT');
    for (const sh of SHRINES) {
      let y: number;
      let flamePos: Vector3;
      if (sh.id === 'sh_five') { y = this.shrineTop + 0.4; flamePos = new Vector3(sh.x + 4, y + 1.2, sh.z + 4); }
      else {
        y = this.groundY(sh.x, sh.z);
        b.cyl([0.86, 0.84, 0.78], 0.5, 2.6, 2.9, 10, { pos: [sh.x, y + 0.1, sh.z] });
        b.cyl([0.78, 0.76, 0.7], 1.1, 0.9, 1.1, 8, { pos: [sh.x, y + 0.9, sh.z] });
        b.cyl([0.7, 0.5, 0.25], 0.35, 1.5, 0.9, 12, { pos: [sh.x, y + 1.6, sh.z] });
        b.torus([0.95, 0.8, 0.4], 1.5, 0.08, 16, { pos: [sh.x, y + 1.78, sh.z] });
        col.cylinder(sh.x, y, sh.z, 1.8, 0.7);
        flamePos = new Vector3(sh.x, y + 1.9, sh.z);
      }
      const ix = sh.id === 'sh_five' ? sh.x + 4 : sh.x, iz = sh.id === 'sh_five' ? sh.z + 4 : sh.z;
      this.game.interact.add({
        id: `shrine_${sh.id}`, pos: new Vector3(ix, y, iz), radius: 3.5, height: 2,
        label: () => (this.save.data.shrines.includes(sh.id) ? `${sh.name}: travel` : `Light ${sh.name}`),
        act: () => this.useShrine(sh, flamePos),
      });
      if (this.save.data.shrines.includes(sh.id)) this.lightShrine(sh.id, flamePos);
    }
    b.build('shrines', this.mat).receiveShadows = true;
    col.finish();
  }

  private lightShrine(id: string, pos: Vector3): void {
    if (this.shrineFlames.has(id)) return;
    this.shrineFlames.set(id, createFlame(this.game.scene, pos, [0.45, 0.8, 1.0], 0.8, 40));
  }

  private useShrine(sh: ShrineDef, flamePos: Vector3): void {
    const s = this.save;
    if (!s.data.shrines.includes(sh.id)) {
      s.data.shrines.push(sh.id);
      s.data.lastShrine = sh.id;
      this.lightShrine(sh.id, flamePos);
      this.game.toasts.show(`${sh.name} lit. You will return here if you fall.`, 'good', 5000);
      this.game.audio.magic();
      this.game.combat.vfx.ring(flamePos, 4, [0.5, 0.85, 1.3], 0.8, 0.2);
      this.setFlag(`shrine_${sh.id}`);
      this.game.gainXp(40 + zoneLevel(sh.zone) * 30, flamePos);
      this.check();
      return;
    }
    s.data.lastShrine = sh.id;
    this.game.ui.open('travel');
  }

  /** Fast travel to a lit shrine. */
  travelTo(id: string): void {
    const sh = SHRINES.find((x) => x.id === id);
    if (!sh || !this.save.data.shrines.includes(id)) return;
    if (this.game.player.statuses.has('mark') || this.game.inCombat()) { this.game.toasts.show('You cannot travel while in combat', 'warn'); return; }
    const y = sh.id === 'sh_five' ? this.shrineTop + 0.6 : this.groundY(sh.x + 3, sh.z + 3) + 0.2;
    this.game.travel(new Vector3(sh.x + (sh.id === 'sh_five' ? 6 : 3), y, sh.z + 3));
    this.save.data.lastShrine = id;
  }

  private buildAltars(): void {
    const { x: cx, z: cz } = SHRINE_OF_FIVE_FLAMES;
    PENTARCHY.forEach((god, i) => {
      const a = -Math.PI / 2 + (i / 5) * Math.PI * 2;
      const x = cx + Math.cos(a) * 7, z = cz + Math.sin(a) * 7;
      const cls = god.classId as ClassId;
      this.game.interact.add({
        id: `altar_${god.id}`, pos: new Vector3(x, this.shrineTop + 0.4, z), radius: 2.8, height: 2.2,
        label: () => (this.save.cls ? `Altar of ${god.name}` : `Touch the altar of ${god.name}`),
        act: () => {
          if (this.save.cls) { this.game.toasts.show(this.save.cls === cls ? `${god.name} watches over you.` : `${god.name} is silent. You already belong to another god.`, 'info'); return; }
          this.game.ui.classPreview(cls, () => {
            this.game.chooseClass(cls);
            this.setFlag('chose_class');
            if (!this.save.data.shrines.includes('sh_five')) { this.save.data.shrines.push('sh_five'); this.save.data.lastShrine = 'sh_five'; }
          });
          this.demoAbility(cls, new Vector3(x, this.shrineTop + 2, z));
        },
      });
    });
  }

  /** a short visual demo of the class's signature ability at the altar */
  private demoAbility(cls: ClassId, pos: Vector3): void {
    const c = CLASSES[cls];
    const vfx = this.game.combat.vfx;
    vfx.burst(pos, c.fx[0], 50, { speed: 4, up: 3, life: 1.2, size: 0.5 });
    vfx.ring(pos.add(new Vector3(0, -1.4, 0)), 5, c.fx[1], 1, 0.3);
    this.game.audio.magic();
  }

  // ================================================================== secrets
  private placeY(def: SecretDef): Vector3 {
    let x = def.x, z = def.z;
    if (def.zone === 'titans_vault') return new Vector3(x, VAULT_Y, z);
    const zc = zoneById(def.zone).center;
    for (let i = 0; i < 30 && this.game.world.hm.getHeight(x, z) < 1.5; i++) { x += (zc[0] - x) * 0.08; z += (zc[1] - z) * 0.08; }
    return new Vector3(x, this.groundY(x, z), z);
  }

  private buildSecrets(): void {
    const scene = this.game.scene;
    for (const s of SECRETS) {
      const p = this.placeY(s);
      const b = new PropBuilder(scene);
      const found = (): boolean => this.save.secrets.includes(s.id);
      switch (s.kind) {
        case 'tablet':
          b.box([0.72, 0.68, 0.6], 1.2, 1.6, 0.25, { pos: [0, 0.8, 0], rot: [-0.12, 0, 0] });
          b.box([0.5, 0.85, 1.2], 0.8, 0.08, 0.05, { pos: [0, 1.15, -0.14], colorVar: 0 });
          b.box([0.5, 0.85, 1.2], 0.6, 0.08, 0.05, { pos: [0, 0.9, -0.14], colorVar: 0 });
          b.box([0.62, 0.58, 0.52], 1.6, 0.25, 0.7, { pos: [0, 0.1, 0] });
          break;
        case 'erased':
          b.box([0.92, 0.92, 0.94], 1.0, 1.9, 0.3, { pos: [0, 0.95, 0] });
          b.box([0.15, 0.13, 0.18], 0.8, 0.3, 0.05, { pos: [0, 1.4, -0.16], colorVar: 0 });
          b.box([0.92, 0.9, 0.85], 1.4, 0.3, 0.8, { pos: [0, 0.12, 0] });
          break;
        case 'chest':
          b.box([0.5, 0.32, 0.16], 1.2, 0.7, 0.8, { pos: [0, 0.35, 0] });
          b.box([0.55, 0.36, 0.18], 1.22, 0.3, 0.82, { pos: [0, 0.82, 0] });
          b.box([0.9, 0.72, 0.3], 1.26, 0.1, 0.1, { pos: [0, 0.6, -0.36], colorVar: 0 });
          b.box([0.95, 0.8, 0.35], 0.2, 0.25, 0.06, { pos: [0, 0.62, -0.42], colorVar: 0 });
          break;
        case 'shrine':
        case 'constellation':
          b.cyl([0.86, 0.84, 0.8], 1.0, 1.4, 1.7, 8, { pos: [0, 0.5, 0] });
          b.cyl(s.kind === 'shrine' ? [0.4, 0.75, 0.95] : [0.95, 0.85, 0.4], 0.12, 1.5, 1.5, 16, { pos: [0, 1.06, 0], colorVar: 0 });
          for (let i = 0; i < 4; i++) b.cyl([0.86, 0.84, 0.8], 2.6, 0.3, 0.36, 8, { pos: [Math.cos(i * 1.57) * 2, 1.3, Math.sin(i * 1.57) * 2] });
          break;
        case 'scroll':
          b.cyl([0.8, 0.78, 0.72], 1.0, 0.5, 0.7, 8, { pos: [0, 0.5, 0] });
          b.cyl([0.95, 0.88, 0.7], 0.6, 0.16, 0.16, 8, { pos: [0, 1.1, 0], rot: [0, 0, Math.PI / 2] });
          b.box([0.8, 0.2, 0.15], 0.1, 0.18, 0.05, { pos: [0, 1.1, 0], colorVar: 0 });
          break;
        case 'node':
          b.ico([0.35, 0.33, 0.36], 1.1, 1, { scale: [1, 0.7, 1] });
          b.ico(s.reward.item?.[0] === 'mat_starmetal' ? [0.7, 0.85, 1.4] : s.reward.item?.[0] === 'mat_moly' ? [0.95, 0.95, 1.1] : [1.2, 0.8, 0.3], 0.35, 0, { pos: [0.4, 0.6, 0], colorVar: 0 });
          b.ico([1.1, 0.9, 0.4], 0.28, 0, { pos: [-0.3, 0.55, 0.3], colorVar: 0 });
          break;
        case 'puzzle':
          b.box([0.5, 0.32, 0.16], 1.2, 0.7, 0.8, { pos: [0, 0.35, 0] });
          b.box([0.9, 0.72, 0.3], 1.26, 0.1, 0.1, { pos: [0, 0.6, -0.36], colorVar: 0 });
          break;
      }
      const mesh = b.build(`secret_${s.id}`, this.mat);
      mesh.position.copyFrom(p);
      mesh.rotation.y = (s.x * 13 + s.z * 7) % 6.28;
      mesh.renderOutline = true;
      mesh.outlineWidth = 0.03;
      mesh.outlineColor = new Color3(0.12, 0.08, 0.05);
      this.secretMeshes.set(s.id, mesh);
      if (found() && (s.kind === 'chest' || s.kind === 'scroll' || s.kind === 'node' || s.kind === 'puzzle')) mesh.setEnabled(false);
      if (s.kind === 'shrine' && found()) createFlame(scene, p.add(new Vector3(0, 1.4, 0)), [0.5, 0.85, 1], 0.6, 25);
      this.game.interact.add({
        id: `secret_${s.id}`, pos: p, radius: 2.8, height: 1.6,
        label: () => this.secretLabel(s),
        enabled: () => !(found() && (s.kind === 'chest' || s.kind === 'scroll' || s.kind === 'node' || s.kind === 'puzzle')),
        act: () => this.useSecret(s, p),
      });
      if (s.braziers) {
        const st = { lit: new Set<number>(), t: 0, flames: [] as ParticleSystem[] };
        this.brazierLit.set(s.id, st);
        const bb = new PropBuilder(scene);
        s.braziers.forEach(([bx, bz], i) => {
          const by = this.groundY(bx, bz);
          bb.cyl([0.55, 0.42, 0.24], 1.2, 0.3, 0.5, 8, { pos: [bx, by + 0.6, bz] });
          bb.cyl([0.75, 0.55, 0.28], 0.35, 1.0, 0.5, 12, { pos: [bx, by + 1.3, bz] });
          this.game.interact.add({
            id: `brazier_${s.id}_${i}`, pos: new Vector3(bx, by, bz), radius: 2.4, height: 1.6,
            label: 'Light the brazier',
            enabled: () => !found() && !st.lit.has(i),
            act: () => {
              st.lit.add(i);
              st.flames.push(createFlame(scene, new Vector3(bx, by + 1.6, bz), [1, 0.6, 0.25], 0.6, 30));
              this.game.audio.magic();
              if (st.lit.size === 1) { st.t = 60; this.game.toasts.show('A brazier flares. The others must burn too, and quickly.', 'info'); }
              if (st.lit.size === s.braziers!.length) { this.game.toasts.show('Stone grinds. Something opened.', 'good'); this.reward(s, p); }
            },
          });
        });
        bb.build(`braziers_${s.id}`, this.mat);
      }
    }
  }

  private secretLabel(s: SecretDef): string {
    const found = this.save.secrets.includes(s.id);
    switch (s.kind) {
      case 'tablet': case 'erased': return found ? `Read again: ${s.name}` : 'Read the tablet';
      case 'chest': return 'Open the chest';
      case 'scroll': return 'Take the scroll';
      case 'node': return `Gather: ${s.name}`;
      case 'shrine': return found ? s.name : 'Pray at the hidden shrine';
      case 'constellation': return found ? s.name : 'Look up at the stars';
      case 'puzzle': return 'Sealed chest';
    }
  }

  private isDusk(): boolean { const t = this.game.tod.t; return (t > 0.68 && t < 0.82) || (t > 0.18 && t < 0.3); }

  private useSecret(s: SecretDef, p: Vector3): void {
    const found = this.save.secrets.includes(s.id);
    if (found) { if (s.text) this.game.ui.lore(s.name, s.text); return; }
    if (s.night && this.game.tod.night < 0.5) { this.game.toasts.show(s.kind === 'constellation' ? 'The sky is too bright. Come back at night.' : 'Nothing happens. Perhaps at night…', 'info'); return; }
    if (s.dusk && !this.isDusk()) { this.game.toasts.show('The roots stir, but do not open. Perhaps at dusk or dawn…', 'info'); return; }
    if (s.kind === 'puzzle') { this.game.toasts.show(`Sealed. ${s.braziers?.length ?? 0} braziers stand nearby.`, 'info'); return; }
    this.reward(s, p);
  }

  private reward(s: SecretDef, p: Vector3): void {
    if (this.save.secrets.includes(s.id)) return;
    this.save.secrets.push(s.id);
    const r = s.reward;
    this.game.audio.quest();
    this.game.combat.vfx.burst(p.add(new Vector3(0, 1.2, 0)), [1.4, 1.2, 0.5], 40, { speed: 3, up: 2.5, life: 1 });
    if (r.gold) this.save.gold += r.gold;
    if (r.item) this.game.give(r.item[0], r.item[1]);
    if (r.loot) {
      const items = rollLoot(r.loot, Math.max(r.level ?? 1, this.save.level - 2), this.save.cls, 0.1);
      this.game.drops.spawn(p, items, 0);
    }
    if (r.xp) this.game.gainXp(r.xp, p);
    if (s.kind === 'chest' || s.kind === 'scroll' || s.kind === 'node' || s.kind === 'puzzle') this.secretMeshes.get(s.id)?.setEnabled(false);
    if (s.kind === 'shrine') createFlame(this.game.scene, p.add(new Vector3(0, 1.4, 0)), [0.5, 0.85, 1], 0.6, 25);
    if (s.text) this.game.ui.lore(s.name, s.text);
    const zone = zoneById(s.zone);
    const total = SECRETS.filter((x) => x.zone === s.zone).length;
    const have = SECRETS.filter((x) => x.zone === s.zone && this.save.secrets.includes(x.id)).length;
    this.game.toasts.show(`Secret found: ${s.name} (${zone.name} ${have}/${total})`, 'good', 4500);
    if (this.secretCount('erased') >= 5) this.setFlag('erased_all');
    this.check();
    this.game.cs.recompute();
    void this.game.store.save(this.save);
  }

  // ================================================================== gathering nodes
  private buildNodes(): void {
    const scene = this.game.scene;
    const hm = this.game.world.hm;
    const templates = new Map<string, Mesh>();
    const tpl = (id: string): Mesh => {
      let m = templates.get(id);
      if (m) return m;
      const b = new PropBuilder(scene);
      const rock = (vein: RGB): void => {
        b.ico([0.52, 0.5, 0.48], 0.9, 1, { scale: [1.2, 0.75, 1] });
        b.ico([0.46, 0.44, 0.42], 0.6, 1, { pos: [0.7, 0.1, 0.3] });
        for (let i = 0; i < 4; i++) b.ico(vein, 0.22, 0, { pos: [Math.cos(i * 1.7) * 0.6, 0.45 + (i % 2) * 0.2, Math.sin(i * 1.7) * 0.5], colorVar: 0 });
      };
      switch (id) {
        case 'tree': b.cyl([0.45, 0.32, 0.2], 3.2, 0.5, 0.6, 8, { rot: [0, 0, Math.PI / 2], pos: [0, 0.3, 0] }); b.cyl([0.75, 0.62, 0.42], 0.05, 0.5, 0.5, 8, { rot: [0, 0, Math.PI / 2], pos: [1.6, 0.3, 0], colorVar: 0 }); break;
        case 'olive_tree':
          b.cyl([0.42, 0.34, 0.26], 2.2, 0.35, 0.6, 7, { pos: [0, 1.1, 0], rot: [0.1, 0, 0.12] });
          b.sphere([0.42, 0.52, 0.28], 2.6, 7, { pos: [0, 2.6, 0], scale: [1, 0.6, 1] });
          for (let i = 0; i < 6; i++) b.sphere([0.25, 0.2, 0.3], 0.2, 4, { pos: [Math.cos(i) * 1.1, 2.3 + (i % 2) * 0.3, Math.sin(i) * 1.1], colorVar: 0 });
          break;
        case 'herb': for (let i = 0; i < 5; i++) b.sphere([0.45, 0.62, 0.42], 0.45, 5, { pos: [Math.cos(i * 1.3) * 0.3, 0.2, Math.sin(i * 1.3) * 0.3], scale: [1, 1.4, 1] }); b.sphere([0.7, 0.6, 0.9], 0.16, 4, { pos: [0, 0.5, 0], colorVar: 0 }); break;
        case 'moly': for (let i = 0; i < 4; i++) b.sphere([0.3, 0.5, 0.35], 0.35, 5, { pos: [Math.cos(i * 1.6) * 0.25, 0.2, Math.sin(i * 1.6) * 0.25] }); for (let i = 0; i < 3; i++) b.sphere([1.2, 1.2, 1.25], 0.22, 5, { pos: [Math.cos(i * 2) * 0.2, 0.55, Math.sin(i * 2) * 0.2], colorVar: 0 }); break;
        case 'hive': b.cyl([0.4, 0.3, 0.2], 1.2, 0.2, 0.25, 6, { pos: [0, 0.6, 0] }); b.lathe([0.9, 0.7, 0.3], [[0, 0], [0.3, 0.05], [0.42, 0.3], [0.35, 0.6], [0.15, 0.78], [0, 0.8]], 10, { pos: [0, 1.0, 0] }); break;
        case 'marble': rock([0.95, 0.94, 0.9]); break;
        case 'bronze': rock([0.95, 0.6, 0.25]); break;
        case 'iron': rock([0.4, 0.42, 0.48]); break;
        case 'orichalcum': rock([1.2, 0.55, 0.25]); break;
        case 'starmetal': rock([0.7, 0.85, 1.5]); break;
        case 'gem': rock([1.0, 0.3, 0.9]); break;
        case 'amphora': b.lathe([0.78, 0.44, 0.24], [[0, 0], [0.22, 0.06], [0.32, 0.35], [0.18, 0.72], [0.12, 0.85], [0.16, 0.92], [0, 0.93]], 12); b.torus([0.15, 0.1, 0.08], 0.5, 0.05, 12, { pos: [0, 0.45, 0] }); break;
        case 'crate': b.box([0.62, 0.45, 0.26], 0.9, 0.9, 0.9, { pos: [0, 0.45, 0] }); b.box([0.48, 0.33, 0.18], 0.94, 0.12, 0.94, { pos: [0, 0.45, 0] }); break;
      }
      m = b.build(`node_${id}`, this.mat);
      m.isVisible = false;
      m.isPickable = false;
      templates.set(id, m);
      return m;
    };
    let idx = 0;
    const avoid = [...Object.values(BOSSES).map((b) => [b.arena[0], b.arena[1], b.arenaRadius + 6]), ...SHRINES.map((s) => [s.x, s.z, 10])];
    for (const zs of NODE_SPAWNS) {
      const zone = zoneById(zs.zone);
      const rnd = mulberry(zs.seed * 7919);
      for (const [nodeId, count] of zs.nodes) {
        const def = NODES[nodeId];
        if (!def) continue;
        let placed = 0;
        for (let tries = 0; placed < count && tries < count * 60; tries++) {
          const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * zone.radius;
          const x = zone.center[0] + Math.cos(a) * r, z = zone.center[1] + Math.sin(a) * r;
          if (hm.zoneAt(x, z).id !== zs.zone) continue;
          const y = hm.getHeight(x, z);
          if (y < 1.5 || hm.getSlope(x, z) > 0.45) continue;
          if (zs.zone === 'agora' && (Math.hypot(x, z) < 28 || Math.hypot(x, z) > 76)) continue;
          if (zs.zone !== 'agora' && Math.hypot(x, z) < 92) continue;
          if (avoid.some(([ax, az, ar]) => Math.hypot(x - ax, z - az) < ar)) continue;
          const inst = tpl(nodeId).createInstance(`n${idx}`);
          inst.position.set(x, y - 0.05, z);
          inst.rotation.y = rnd() * 6.28;
          const sc = 0.85 + rnd() * 0.35;
          inst.scaling.setAll(sc);
          inst.isPickable = false;
          inst.freezeWorldMatrix();
          const n: NodeRuntime = { idx, def, pos: new Vector3(x, y, z), inst, hits: 0, until: 0, zone: zs.zone };
          this.nodes.push(n);
          this.game.interact.add({
            id: `node_${idx}`, pos: n.pos, radius: def.tool === 'chop' ? 3.2 : 2.6, height: 1.2,
            label: () => `${def.tool === 'mine' ? 'Mine' : def.tool === 'chop' ? 'Chop' : def.tool === 'break' ? 'Smash' : 'Gather'}: ${def.name}${def.hits > 1 ? ` (${n.hits}/${def.hits})` : ''}`,
            enabled: () => n.until <= this.game.combat.time,
            act: () => this.hitNode(n),
          });
          idx++;
          placed++;
        }
      }
    }
  }

  private hitNode(n: NodeRuntime): void {
    if (this.nodeHitCd > 0) return;
    this.nodeHitCd = 0.35;
    const g = this.game;
    g.combat.vfx.burst(n.pos.add(new Vector3(0, 0.6, 0)), n.def.tool === 'chop' ? [0.6, 0.45, 0.25] : n.def.tool === 'pick' ? [0.5, 0.9, 0.4] : [0.8, 0.78, 0.7], 10, { speed: 2.5, up: 2, life: 0.5, size: 0.2 });
    g.combat.onSound?.(n.def.tool === 'break' ? 'boom' : 'hit', n.pos);
    n.hits++;
    if (n.hits < n.def.hits) return;
    n.hits = 0;
    const qty = n.def.qty[0] + Math.floor(Math.random() * (n.def.qty[1] - n.def.qty[0] + 1));
    let item = n.def.item;
    if (n.def.id === 'gem') {
      const fams = ['ruby', 'sapphire', 'emerald', 'topaz', 'onyx', 'pearl'];
      const tier = Math.min(3, (GEM_NODE_TIER[n.zone] ?? 1) + (Math.random() < 0.08 ? 1 : 0));
      item = `g_${fams[Math.floor(Math.random() * fams.length)]}_${tier}`;
    }
    g.give(item, qty);
    if (n.def.bonus && Math.random() < n.def.bonus.chance) g.give(n.def.bonus.item, 1);
    if (n.def.tool === 'break' && Math.random() < 0.35) {
      const extra = rollLoot('breakable', this.save.level, this.save.cls, 0);
      if (extra.length) g.drops.spawn(n.pos, extra, Math.round(Math.random() * 6));
    }
    g.gainXp(Math.round(n.def.xp * (1 + this.save.level * 0.15)));
    this.deplete(n.idx, n.def.respawn);
    this.net?.send({ t: 'node', i: n.idx, r: n.def.respawn });
    this.check();
  }

  private deplete(idx: number, sec: number): void {
    const n = this.nodes[idx];
    if (!n) return;
    n.until = this.game.combat.time + sec;
    n.inst.setEnabled(false);
  }

  // ================================================================== stations
  private buildStations(): void {
    const b = new PropBuilder(this.game.scene);
    const col = new Colliders(this.game.scene, 'stations');
    for (const st of STATIONS) {
      const y = this.groundY(st.x, st.z);
      const x = st.x, z = st.z;
      switch (st.station) {
        case 'forge':
          b.box([0.45, 0.4, 0.38], 2.4, 1.2, 1.8, { pos: [x, y + 0.6, z] });
          b.box([1.3, 0.5, 0.15], 1.6, 0.1, 1.2, { pos: [x, y + 1.22, z], colorVar: 0 });
          b.box([0.3, 0.3, 0.32], 0.9, 0.5, 0.45, { pos: [x + 1.8, y + 0.75, z] });
          b.box([0.3, 0.3, 0.32], 0.5, 0.5, 0.3, { pos: [x + 1.8, y + 0.25, z] });
          createFlame(this.game.scene, new Vector3(x, y + 1.4, z), [1, 0.5, 0.2], 0.6, 30);
          break;
        case 'workbench':
          b.box([0.6, 0.42, 0.24], 2.4, 0.15, 1.1, { pos: [x, y + 1.0, z] });
          for (const [dx, dz] of [[-1.1, -0.45], [1.1, -0.45], [-1.1, 0.45], [1.1, 0.45]]) b.box([0.5, 0.35, 0.2], 0.12, 1.0, 0.12, { pos: [x + dx, y + 0.5, z + dz] });
          b.box([0.75, 0.75, 0.78], 0.5, 0.08, 0.15, { pos: [x - 0.5, y + 1.12, z] });
          break;
        case 'jeweler':
          b.box([0.4, 0.22, 0.3], 1.8, 1.0, 0.9, { pos: [x, y + 0.5, z] });
          b.sphere([0.4, 0.6, 1.4], 0.25, 8, { pos: [x - 0.4, y + 1.15, z], colorVar: 0 });
          b.sphere([1.4, 0.3, 0.4], 0.2, 8, { pos: [x + 0.3, y + 1.12, z], colorVar: 0 });
          b.cyl([0.9, 0.75, 0.35], 0.3, 0.3, 0.4, 10, { pos: [x, y + 1.15, z + 0.2] });
          break;
        case 'alchemy':
          b.box([0.5, 0.36, 0.22], 2.0, 0.9, 1.0, { pos: [x, y + 0.45, z] });
          b.lathe([0.4, 0.75, 0.6], [[0, 0], [0.2, 0.05], [0.25, 0.25], [0.08, 0.45], [0.08, 0.6], [0, 0.6]], 10, { pos: [x - 0.5, y + 0.9, z], colorVar: 0 });
          b.lathe([0.85, 0.4, 0.85], [[0, 0], [0.15, 0.05], [0.18, 0.2], [0.06, 0.35], [0, 0.36]], 10, { pos: [x + 0.4, y + 0.9, z], colorVar: 0 });
          break;
      }
      col.box(x, y + 0.6, z, 2.2, 1.2, 1.1);
      this.game.interact.add({ id: st.id, pos: new Vector3(x, y, z), radius: 3.2, height: 1.4, label: `Use the ${st.name.toLowerCase()}`, act: () => this.game.ui.open('craft', st.station) });
    }
    b.build('stations', this.mat).receiveShadows = true;
    col.finish();
  }

  // ================================================================== Titan's Vault
  private buildVault(): void {
    const scene = this.game.scene;
    const Y = VAULT_Y;
    const R = VAULT.floorRadius;
    const b = new PropBuilder(scene);
    const col = new Colliders(scene, 'vault');
    const STONE: RGB = [0.36, 0.32, 0.36], DARK: RGB = [0.22, 0.2, 0.24], GOLD: RGB = [0.85, 0.62, 0.3];
    b.cyl(STONE, 2, R * 2, R * 2, 48, { pos: [0, Y - 1, 40] });
    col.box(0, Y - 1, 40, R * 2.2, 2, R * 2.2);
    // rings of the seal
    b.torus(GOLD, 96, 0.5, 64, { pos: [0, Y + 0.05, 0] });
    b.torus([0.6, 0.25, 0.2], 60, 0.4, 64, { pos: [0, Y + 0.05, 0] });
    b.torus(GOLD, 64, 0.4, 64, { pos: [0, Y + 0.05, 150] });
    // outer wall
    b.lathe(DARK, [[R, -2], [R + 10, -2], [R + 10, 60], [R, 60]], 48, { pos: [0, Y, 40] });
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      col.box(Math.cos(a) * (R + 3), Y + 20, 40 + Math.sin(a) * (R + 3), 6, 44, (2 * Math.PI * R) / 36 + 2, -a);
    }
    // ceiling (blocks the sky; not a shadow caster)
    b.cyl([0.16, 0.14, 0.17], 4, R * 2 + 24, R * 2 + 24, 48, { pos: [0, Y + 62, 40] });
    // great chained pillars
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.3;
      const px = Math.cos(a) * 62, pz = Math.sin(a) * 62;
      b.cyl(STONE, 58, 5, 6, 10, { pos: [px, Y + 29, pz] });
      b.torus(GOLD, 6.4, 0.35, 16, { pos: [px, Y + 8, pz] });
      b.torus(GOLD, 6.2, 0.35, 16, { pos: [px, Y + 40, pz] });
      col.cylinder(px, Y, pz, 58, 3);
      createFlame(scene, new Vector3(px * 0.86, Y + 3, pz * 0.86), [1.0, 0.45, 0.2], 1.2, 30);
      b.cyl([0.5, 0.4, 0.3], 3, 1.2, 0.8, 8, { pos: [px * 0.86, Y + 1.5, pz * 0.86] });
    }
    // entry stair landing + exit portal
    const ax = VAULT.arrive.x, az = VAULT.arrive.z;
    b.box(STONE, 14, 1, 10, { pos: [ax, Y + 0.5, az - 8] });
    b.torus([0.5, 0.8, 1.2], 5, 0.35, 24, { pos: [VAULT.exit.x, Y + 3, VAULT.exit.z], rot: [Math.PI / 2, 0, 0], colorVar: 0 });
    createFlame(scene, new Vector3(VAULT.exit.x, Y + 1, VAULT.exit.z), [0.4, 0.75, 1.0], 1.2, 40);
    // altar of the erased
    const sa = VAULT.sixthAltar;
    b.box([0.94, 0.94, 0.96], 4, 1.2, 2, { pos: [sa.x, Y + 0.6, sa.z] });
    for (let i = 0; i < 5; i++) b.box([0.94, 0.94, 0.96], 0.8, 2.2, 0.25, { pos: [sa.x - 1.6 + i * 0.8, Y + 2.3, sa.z], colorVar: 0 });
    col.box(sa.x, Y + 0.6, sa.z, 4, 1.2, 2);
    const mesh = b.build('vault', this.mat);
    mesh.receiveShadows = true;
    col.finish();
    // door in the temple and the way back
    const dy = this.groundY(VAULT.door.x, VAULT.door.z);
    const db = new PropBuilder(scene);
    db.box([0.2, 0.16, 0.14], 4, 5, 0.4, { pos: [VAULT.door.x, dy + 2.5, VAULT.door.z] });
    db.box(GOLD, 4.4, 0.3, 0.5, { pos: [VAULT.door.x, dy + 5.1, VAULT.door.z] });
    db.torus(GOLD, 1.6, 0.12, 20, { pos: [VAULT.door.x, dy + 2.8, VAULT.door.z - 0.25], rot: [Math.PI / 2, 0, 0], colorVar: 0 });
    db.build('vaultDoor', this.mat);
    this.game.interact.add({
      id: 'vault_door', pos: new Vector3(VAULT.door.x, dy, VAULT.door.z - 1), radius: 3.5, height: 2.5,
      label: () => (this.save.flags.vault_open ? 'Descend into the Titan’s Vault' : 'A sealed door'),
      act: () => {
        if (!this.save.flags.vault_open && this.game.cs.inv.count('k_vault') === 0) { this.game.toasts.show('The door is sealed by five flames. Not all of them burn yet.', 'info'); return; }
        this.enterVault();
      },
    });
    this.game.interact.add({
      id: 'vault_exit', pos: new Vector3(VAULT.exit.x, Y, VAULT.exit.z), radius: 4, height: 3,
      label: 'Return to the Agora', act: () => this.game.travel(new Vector3(VAULT.door.x, dy + 0.3, VAULT.door.z - 4), Math.PI),
    });
    this.game.interact.add({
      id: 'sixth_altar', pos: new Vector3(sa.x, Y, sa.z - 1.5), radius: 4, height: 2,
      label: () => (this.save.flags.erased_all ? 'Speak the blank name' : 'An altar with five empty slots'),
      act: () => {
        if (!this.save.flags.erased_all) { this.game.toasts.show(`Five slots, shaped like tablets. You carry ${this.game.cs.inv.count('k_erased')}.`, 'info'); return; }
        this.game.enemies?.awakenHidden('boss_forgotten_sixth');
        this.game.toasts.show('The blank name echoes. Something remembers it.', 'boss', 6000);
      },
    });
  }

  enterVault(): void {
    this.setFlag('entered_vault');
    this.game.travel(new Vector3(VAULT.arrive.x, VAULT_Y + 1.2, VAULT.arrive.z), 0);
  }

  // ================================================================== old M1 targets
  private adoptTargets(): void {
    let i = 0;
    for (const t of this.game.world.targets) {
      if (t instanceof TrainingDummy) this.game.combat.add(new DummyActor(`dummy_${i++}`, 'Training Dummy', t));
      else if (t instanceof DriftwoodHusk) t.model.dispose();
    }
  }

  // ================================================================== fog of war
  private loadFog(): void {
    const s = this.game.save?.data.fog ?? '';
    for (let i = 0; i < s.length && i * 4 < this.fog.length; i++) {
      const v = parseInt(s[i], 16);
      for (let b = 0; b < 4; b++) this.fog[i * 4 + b] = (v >> b) & 1;
    }
  }

  private saveFog(): void {
    let out = '';
    for (let i = 0; i < this.fog.length; i += 4) out += ((this.fog[i] | (this.fog[i + 1] << 1) | (this.fog[i + 2] << 2) | (this.fog[i + 3] << 3)) & 15).toString(16);
    this.save.data.fog = out;
  }

  fogAt(x: number, z: number): boolean {
    const i = Math.floor(((x + FOG_SIZE / 2) / FOG_SIZE) * FOG_N), j = Math.floor(((z + FOG_SIZE / 2) / FOG_SIZE) * FOG_N);
    if (i < 0 || j < 0 || i >= FOG_N || j >= FOG_N) return false;
    return this.fog[j * FOG_N + i] === 1;
  }
  get fogGrid(): Uint8Array { return this.fog; }
  get fogN(): number { return FOG_N; }

  revealZone(zoneId: string): void {
    const z = zoneById(zoneId);
    this.reveal(z.center[0], z.center[1], z.radius);
  }

  private reveal(x: number, z: number, r: number): boolean {
    const cell = FOG_SIZE / FOG_N;
    let changed = false;
    const n = Math.ceil(r / cell);
    const ci = Math.floor((x + FOG_SIZE / 2) / cell), cj = Math.floor((z + FOG_SIZE / 2) / cell);
    for (let dj = -n; dj <= n; dj++) for (let di = -n; di <= n; di++) {
      const i = ci + di, j = cj + dj;
      if (i < 0 || j < 0 || i >= FOG_N || j >= FOG_N) continue;
      if (Math.hypot(di, dj) * cell > r) continue;
      if (!this.fog[j * FOG_N + i]) { this.fog[j * FOG_N + i] = 1; changed = true; }
    }
    if (changed) this.saveFog();
    return changed;
  }

  // ================================================================== net & update
  wire(net: NetSession): void {
    this.net = net;
    net.on('node', (m) => this.deplete(m.i as number, m.r as number));
  }

  update(dt: number): void {
    const g = this.game;
    const p = g.player.position;
    this.nodeHitCd -= dt;
    this.checkT -= dt;
    if (this.checkT <= 0) { this.checkT = 0.5; this.check(); this.updateCompass(0.5); }
    this.fogT -= dt;
    if (this.fogT <= 0) { this.fogT = 1; if (p.y > -60) this.reveal(p.x, p.z, 60); }
    // node respawns
    const now = g.combat.time;
    for (const n of this.nodes) if (n.until > 0 && now >= n.until) { n.until = 0; n.inst.setEnabled(true); }
    // brazier puzzles reset if too slow
    for (const [id, st] of this.brazierLit) {
      if (st.lit.size === 0 || this.save.secrets.includes(id)) continue;
      st.t -= dt;
      if (st.t <= 0) { st.lit.clear(); for (const f of st.flames) f.dispose(); st.flames = []; g.toasts.show('The braziers gutter out.', 'info'); }
    }
    // NPC streaming & animation
    const cam = g.camera.position;
    for (const n of this.npcs) {
      const d = Math.hypot(cam.x - n.pos.x, cam.z - n.pos.z) + Math.abs(cam.y - n.pos.y) * 0.5;
      const want = d < 90 && this.npcVisible(n.def);
      if (want && !n.model) this.makeNpc(n);
      else if (!want && n.model && d > 110) this.disposeNpc(n);
      else if (!want && n.model && !this.npcVisible(n.def)) this.disposeNpc(n);
      if (!n.model || !n.anim) continue;
      n.t += dt;
      // face the player when close
      const dp = Math.hypot(p.x - n.pos.x, p.z - n.pos.z);
      const targetYaw = dp < 6 ? Math.atan2(p.x - n.pos.x, p.z - n.pos.z) : n.def.yaw;
      let dy = targetYaw - n.model.root.rotation.y;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      n.model.root.rotation.y += dy * Math.min(1, dt * 4);
      if (n.def.ghost) n.model.root.position.y = n.pos.y + 0.15 + Math.sin(n.t * 1.6) * 0.12;
      n.anim.update(dt, { speed: 0, localMove: { x: 0, z: 0 }, grounded: true, verticalVel: 0, sprinting: false, action: 'none', actionT: 0 });
      n.model.update(dt);
      g.overlay.set(`npc_${n.def.id}`, n.pos.add(new Vector3(0, 2.35, 0)), dp < 26);
    }
  }

  /** After five minutes in a quest's area without progress, point a compass hint toward it. */
  private updateCompass(dt: number): void {
    this.compass = null;
    const p = this.game.player.position;
    for (const d of QUESTS) {
      if (!this.active(d.id) || !d.area) continue;
      const dist = Math.hypot(p.x - d.area[0], p.z - d.area[1]);
      const inArea = dist < 200;
      const t = (this.stuckT.get(d.id) ?? 0) + (inArea ? dt : 0);
      this.stuckT.set(d.id, t);
      if (t > 300 && d.kind === 'main') { this.compass = { x: d.area[0], z: d.area[1] }; break; }
    }
  }

  /** zone ids with secrets, for the map */
  secretsByZone(): { zone: string; name: string; found: number; total: number }[] {
    return SURFACE_ZONES.concat([zoneById('titans_vault')]).map((z) => ({
      zone: z.id, name: z.name,
      found: SECRETS.filter((s) => s.zone === z.id && this.save.secrets.includes(s.id)).length,
      total: SECRETS.filter((s) => s.zone === z.id).length,
    })).filter((r) => r.total > 0);
  }
}
