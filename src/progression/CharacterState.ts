import { CLASSES, POINTS_PER_LEVEL } from '../data/classes';
import { ABILITIES } from '../data/abilities';
import { MINOR_NODES, PATHS } from '../data/paths';
import { ITEM_PASSIVES, itemDef, weaponPower } from '../data/items';
import { VITALS, COMBAT } from '../data/combat';
import { MAX_LEVEL, xpToNext, TIER_LEVELS } from '../data/xpCurve';
import { CLASS_WEAPON, OAR, WEAPON_TYPES, type WeaponTypeDef } from '../data/weapons';
import { PETS } from '../data/pets';
import { STAT_IDS, type AbilityDef, type ClassId, type Mods, type OffhandType, type StatId, type UnlockRule, type WeaponType, type AttackDef } from '../data/types';
import { sumMods } from '../combat/damage';
import type { CharacterSave } from './save';
import { Inventory } from '../items/Inventory';
import type { Appearance } from '../data/appearances';

const MAIN_STAT: Record<ClassId, StatId[]> = {
  myrmidon: ['might'], stalker: ['finesse'], magus: ['arcana'], runeblade: ['might', 'arcana'], starcaller: ['arcana'],
};

export interface Moveset { light: AttackDef[]; heavy: AttackDef; ranged: boolean; canBlock: boolean; model: NonNullable<Appearance['weapon']>; finisherName?: string; heavyName?: string }

/**
 * Everything derived from a save: stats, vitals, passives and gear modifiers, weapon moveset, unlocked abilities.
 * Call `recompute()` whenever level, gear, loadout or choices change.
 */
export class CharacterState {
  readonly inv: Inventory;
  stats: Record<StatId, number> = { vigor: 0, might: 0, arcana: 0, finesse: 0, fortitude: 0, spirit: 0 };
  mods: Mods = {};
  maxHp = 100;
  maxMana = 60;
  manaRegen = 3;
  maxStamina = 100;
  maxPosture = 100;
  armor = 0;
  power = 10;
  weaponType: WeaponType | null = null;
  offhand: OffhandType | null = null;
  moveset: Moveset = this.makeMoveset(null);
  /** passives that are always on: base, signature, tier choices, items */
  activePassives: string[] = [];
  onChange: (() => void) | null = null;
  /** extra mods from the active pet */
  petMods: Mods | undefined;

  constructor(public save: CharacterSave) {
    this.inv = new Inventory(save);
    this.recompute();
  }

  get cls(): ClassId | null { return this.save.cls; }
  get level(): number { return this.save.level; }
  get classDef() { return this.save.cls ? CLASSES[this.save.cls] : null; }

  pointsSpent(): number { return STAT_IDS.reduce((s, k) => s + (this.save.stats[k] ?? 0), 0); }
  pointsFree(): number { return Math.max(0, (this.save.level - 1) * POINTS_PER_LEVEL - this.pointsSpent()); }

  // ------------------------------------------------------------------ unlocks
  hasFlag(f: string): boolean { return !!this.save.flags[f]; }
  hasUnlock(id: string): boolean { return this.save.unlocks.some((u) => u.id === id); }

  meets(rule: UnlockRule | undefined): boolean {
    if (!rule) return true;
    const s = this.save;
    if (rule.class) { const list = Array.isArray(rule.class) ? rule.class : [rule.class]; if (!s.cls || !list.includes(s.cls)) return false; }
    if (rule.path && s.path !== rule.path) return false;
    if (rule.minLevel && s.level < rule.minLevel) return false;
    if (rule.requiresChoice && !s.data.choices.includes(rule.requiresChoice)) return false;
    if (rule.requiresFlag && !s.flags[rule.requiresFlag]) return false;
    if (rule.forbidsFlag && s.flags[rule.forbidsFlag]) return false;
    if (rule.requiresSecret && !s.secrets.includes(rule.requiresSecret) && !s.flags[rule.requiresSecret]) return false;
    if (rule.requiresUnlock && !this.hasUnlock(rule.requiresUnlock)) return false;
    if (rule.requiresQuest && !s.data.quests[rule.requiresQuest]?.done) return false;
    return true;
  }

  unlocked(a: AbilityDef): boolean { return this.meets(a.unlock); }

  /** Abilities that are part of the class kit / path / relics and currently unlocked. */
  available(kind: AbilityDef['kind']): AbilityDef[] {
    return Object.values(ABILITIES).filter((a) => a.kind === kind && (!a.cls || a.cls === this.save.cls) && this.unlocked(a));
  }

  /** Passives that are always active (not slotted). */
  private alwaysOn(): string[] {
    const out: string[] = [];
    const c = this.classDef;
    if (c) out.push(c.basePassive);
    const p = this.save.path ? PATHS[this.save.path] : null;
    if (p && this.save.level >= 20) out.push(p.signature);
    for (const choice of this.save.data.choices) {
      const a = ABILITIES[choice];
      if (a && a.kind === 'passive' && a.source === 'tier') out.push(choice);
    }
    return out;
  }

  /** Passives that may go into the three loadout slots. */
  slottablePassives(): AbilityDef[] {
    const always = new Set(this.alwaysOn());
    return this.available('passive').filter((p) => !always.has(p.id));
  }

  // ------------------------------------------------------------------ derived
  recompute(): void {
    const s = this.save;
    const c = this.classDef;
    const st: Record<StatId, number> = { vigor: 5, might: 5, arcana: 5, finesse: 5, fortitude: 5, spirit: 5 };
    if (c) for (const k of STAT_IDS) st[k] = c.base[k] + c.growth[k] * (s.level - 1);
    for (const k of STAT_IDS) st[k] += s.stats[k] ?? 0;
    // minor nodes
    for (const [lv, node] of Object.entries(MINOR_NODES)) {
      if (s.level < +lv) continue;
      if (node.stat === 'class') { for (const m of c ? MAIN_STAT[c.id] : ['vigor' as StatId]) st[m] += node.amount / (c && MAIN_STAT[c.id].length > 1 ? 2 : 1); }
      else st[node.stat] += node.amount;
    }
    // passives
    this.activePassives = this.alwaysOn();
    const slotted = s.data.loadout.passives.filter((p): p is string => !!p && !!ABILITIES[p] && this.unlocked(ABILITIES[p]));
    const passiveIds = [...new Set([...this.activePassives, ...slotted])];
    const modList: (Mods | undefined)[] = passiveIds.map((id) => ABILITIES[id]?.mods);
    // gear
    let armor = 0;
    let weapon: WeaponType | null = null;
    let off: OffhandType | null = null;
    let power = weaponPower(s.level) * 0.55;
    let gemCount = 0;
    for (const it of this.inv.allEquipped()) {
      const def = itemDef(it.def);
      if (!def) continue;
      for (const [k, v] of Object.entries(it.stats)) {
        if (k === 'damage') power = v;
        else if (k === 'armor') armor += v;
        else if (k in st) st[k as StatId] += v;
      }
      if (def.kind === 'weapon' && def.weaponType) weapon = def.weaponType;
      if (def.kind === 'offhand' && def.offhandType) off = def.offhandType;
      if (it.passive && ITEM_PASSIVES[it.passive]) modList.push(ITEM_PASSIVES[it.passive].mods);
      for (const g of it.sockets) {
        if (!g) continue;
        const gd = itemDef(g)?.gem;
        if (!gd) continue;
        gemCount++;
        if (gd.stat && gd.amount) st[gd.stat] += gd.amount;
        if (gd.passive && ITEM_PASSIVES[gd.passive]) modList.push(ITEM_PASSIVES[gd.passive].mods);
      }
    }
    modList.push(this.petMods);
    const mods = sumMods(modList);
    for (const [k, v] of Object.entries(mods.stats ?? {})) st[k as StatId] += v ?? 0;
    if (mods.special?.includes('gem_crit')) mods.critChance = (mods.critChance ?? 0) + gemCount;
    if (mods.special?.includes('spellsteel') || s.cls === 'runeblade') { /* hybrid scaling handled by AttackerStats.hybrid */ }
    for (const k of STAT_IDS) st[k] = Math.round(st[k]);
    this.stats = st;
    this.mods = mods;
    this.maxHp = Math.round(VITALS.hp(s.level, st.vigor) * (1 + (mods.maxHpPct ?? 0) / 100));
    this.maxMana = VITALS.mana(s.level, st.spirit, st.arcana);
    this.manaRegen = VITALS.manaRegen(st.spirit) * (1 + (mods.manaRegenPct ?? 0) / 100);
    this.maxStamina = VITALS.stamina(st.fortitude);
    this.maxPosture = VITALS.posture(st.fortitude);
    this.armor = armor + VITALS.armorFromFortitude(st.fortitude);
    this.power = power;
    this.weaponType = weapon;
    this.offhand = off;
    this.moveset = this.makeMoveset(weapon);
    this.onChange?.();
  }

  private makeMoveset(w: WeaponType | null): Moveset {
    const base: WeaponTypeDef = w ? WEAPON_TYPES[w] : OAR;
    const layer = w && this.save?.cls ? CLASS_WEAPON[this.save.cls]?.[w] : undefined;
    const light = layer?.light ? [...layer.light] : [...base.light];
    if (layer?.finisher) light[light.length - 1] = layer.finisher;
    return {
      light, heavy: layer?.heavy ?? base.heavy, ranged: base.ranged, canBlock: base.canBlock || this.save?.cls === 'myrmidon',
      model: layer?.model ?? base.model, finisherName: layer?.finisher?.name, heavyName: layer?.heavy?.name,
    };
  }

  /** Attack speed multiplier from mods. */
  get attackSpeed(): number { return 1 + (this.mods.attackSpeedPct ?? 0) / 100; }
  get moveSpeedMul(): number { return 1 + (this.mods.moveSpeedPct ?? 0) / 100; }
  get cdrMul(): number { return Math.max(0.4, 1 - (this.mods.cdrPct ?? 0) / 100); }
  get hybrid(): boolean { return this.save.cls === 'runeblade' || !!this.mods.special?.includes('spellsteel'); }

  // ------------------------------------------------------------------ progression
  xpNeeded(): number { return xpToNext(this.save.level); }

  /** Returns the number of levels gained. */
  addXp(amount: number): number {
    const s = this.save;
    if (s.level >= MAX_LEVEL) return 0;
    s.xp += Math.round(amount * (1 + (this.mods.xpPct ?? 0) / 100));
    let gained = 0;
    while (s.level < MAX_LEVEL && s.xp >= xpToNext(s.level)) {
      s.xp -= xpToNext(s.level);
      s.level++;
      gained++;
    }
    if (s.level >= MAX_LEVEL) s.xp = 0;
    if (gained) { this.autoLoadout(); this.recompute(); }
    return gained;
  }

  allocate(stat: StatId, n = 1): boolean {
    if (this.pointsFree() < n) return false;
    this.save.stats[stat] = (this.save.stats[stat] ?? 0) + n;
    this.recompute();
    return true;
  }

  respec(): void {
    for (const k of STAT_IDS) this.save.stats[k] = 0;
    this.recompute();
  }

  chooseClass(cls: ClassId): void {
    const s = this.save;
    s.cls = cls;
    this.autoLoadout(true);
    this.recompute();
  }

  choosePath(path: string): boolean {
    const p = PATHS[path];
    if (!p || p.cls !== this.save.cls || this.save.level < 20 || this.save.path) return false;
    this.save.path = path;
    this.save.data.choices.push(path);
    this.autoLoadout();
    this.recompute();
    return true;
  }

  /** Tier choice pending at the current level (first unchosen tier at or below level). */
  pendingTier(): { level: number; options: string[] } | null {
    const p = this.save.path ? PATHS[this.save.path] : null;
    if (!p) return null;
    for (const t of p.tiers) {
      if (t.level > this.save.level) break;
      if (!t.options.some((o) => this.save.data.choices.includes(o))) return t;
    }
    return null;
  }

  chooseTier(option: string): boolean {
    const t = this.pendingTier();
    if (!t || !t.options.includes(option)) return false;
    this.save.data.choices.push(option);
    this.autoLoadout();
    this.recompute();
    return true;
  }

  pathPending(): boolean { return !!this.save.cls && this.save.level >= 20 && !this.save.path; }

  /** Fill empty loadout slots with newly unlocked abilities (players can rearrange later). */
  autoLoadout(reset = false): void {
    const lo = this.save.data.loadout;
    if (reset) { lo.actives = [null, null, null, null]; lo.ultimate = null; lo.passives = [null, null, null]; }
    const actives = this.available('active').filter((a) => a.source === 'class' || a.source === 'path' || a.source === 'tier');
    for (const a of actives) {
      if (lo.actives.includes(a.id)) continue;
      const i = lo.actives.indexOf(null);
      if (i < 0) break;
      lo.actives[i] = a.id;
    }
    if (!lo.ultimate) lo.ultimate = this.available('ultimate').find((u) => u.source === 'path')?.id ?? null;
    const pas = this.slottablePassives();
    for (const p of pas) {
      if (lo.passives.includes(p.id)) continue;
      const i = lo.passives.indexOf(null);
      if (i < 0) break;
      lo.passives[i] = p.id;
    }
    // drop anything no longer valid
    lo.actives = lo.actives.map((id) => (id && ABILITIES[id] && this.unlocked(ABILITIES[id]) ? id : null));
    lo.passives = lo.passives.map((id) => (id && ABILITIES[id] && this.unlocked(ABILITIES[id]) ? id : null));
    if (lo.ultimate && !(ABILITIES[lo.ultimate] && this.unlocked(ABILITIES[lo.ultimate]))) lo.ultimate = null;
  }

  /** Pet passive mods from the active pet. */
  setPet(defId: string | null): void {
    this.petMods = defId ? PETS[defId]?.passive.mods : undefined;
    this.recompute();
  }

  static tierLevels = TIER_LEVELS;
  static runeMax = COMBAT.runeMax;
}
