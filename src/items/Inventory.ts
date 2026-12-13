import { ITEM_DEFS, ITEM_PASSIVES, MINOR_PASSIVES, RARITY_INFO, itemDef } from '../data/items';
import { LOOT, type LootEntry } from '../data/loot';
import { RARITIES, type ClassId, type EquipSlot, type ItemDef, type ItemInstance, type Rarity } from '../data/types';
import type { CharacterSave } from '../progression/save';

export const BAG_SIZE = 60;
export const BANK_SIZE = 120;

let uidCounter = 0;
export function newUid(): string {
  uidCounter = (uidCounter + 1) % 1e6;
  return `${Date.now().toString(36)}${uidCounter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

const rnd = (a: number, b: number): number => a + Math.random() * (b - a);
const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

/** Create an item instance, rolling stats inside the def's ranges and scaling by rarity. */
export function rollItem(defId: string, rarity?: Rarity, qty = 1): ItemInstance | null {
  const def = itemDef(defId);
  if (!def) return null;
  const r = rarity ?? def.rarity;
  const info = RARITY_INFO[r];
  const stats: Record<string, number> = {};
  if (def.damage) stats.damage = Math.round(rnd(def.damage[0], def.damage[1]) * (r === def.rarity ? 1 : info.mult / RARITY_INFO[def.rarity].mult));
  if (def.armor) stats.armor = Math.round(rnd(def.armor[0], def.armor[1]) * (r === def.rarity ? 1 : info.mult / RARITY_INFO[def.rarity].mult));
  if (def.stats) {
    const keys = Object.keys(def.stats);
    const lines = Math.min(keys.length, Math.max(1, info.statLines));
    for (const k of keys.slice(0, lines)) {
      const [a, b] = def.stats[k];
      stats[k] = Math.max(1, Math.round(rnd(a, b) * (def.kind === 'weapon' || def.kind === 'armor' || def.kind === 'offhand' || def.kind === 'trinket' ? info.mult / RARITY_INFO[def.rarity].mult : 1)));
    }
  }
  const equip = !!def.slot;
  const sockets: (string | null)[] = [];
  if (equip) {
    const [lo, hi] = info.sockets;
    const n = lo + Math.floor(Math.random() * (hi - lo + 1));
    for (let i = 0; i < n; i++) sockets.push(null);
  }
  let passive = def.passive;
  if (equip && !passive && Math.random() < info.passiveChance) passive = pick(MINOR_PASSIVES);
  return { uid: newUid(), def: defId, rarity: r, qty: def.stack ? qty : 1, stats, sockets, passive, location: 'bag' };
}

/** Pick a random equippable item near a level (for `gear: true` loot entries). */
export function randomGear(level: number, rarity?: Rarity, cls?: ClassId | null): ItemInstance | null {
  const pool = Object.values(ITEM_DEFS).filter((d) =>
    (d.kind === 'weapon' || d.kind === 'armor' || d.kind === 'offhand' || d.kind === 'trinket') && !d.bossOnly &&
    d.level <= level + 4 && d.level >= Math.max(1, level - 22) && (!d.classLock || !cls || d.classLock.includes(cls)));
  if (!pool.length) return null;
  // prefer items usable by this class
  const def = pick(pool);
  let r: Rarity = rarity ?? def.rarity;
  if (!rarity) {
    const roll = Math.random();
    const idx = RARITIES.indexOf(def.rarity);
    if (roll < 0.06) r = RARITIES[Math.min(4, idx + 2)];
    else if (roll < 0.25) r = RARITIES[Math.min(4, idx + 1)];
  }
  return rollItem(def.id, r);
}

export interface LootDrop { item: ItemInstance; }

/** Roll a loot table. `luck` adds to the chance of an extra roll. */
export function rollLoot(tableId: string, level: number, cls: ClassId | null, luck = 0): ItemInstance[] {
  const t = LOOT[tableId];
  if (!t) return [];
  const out: ItemInstance[] = [];
  const give = (e: LootEntry): void => {
    if (e.chance !== undefined && Math.random() > e.chance) return;
    const qty = e.qty ? Math.round(rnd(e.qty[0], e.qty[1])) : 1;
    const it = e.gear ? randomGear(level, e.rarity, cls) : e.item ? rollItem(e.item, undefined, qty) : null;
    if (it) out.push(it);
  };
  const rolls = t.rolls + (Math.random() < luck ? 1 : 0);
  const total = t.entries.reduce((s, e) => s + e.weight, 0) + t.nothing;
  for (let i = 0; i < rolls; i++) {
    let r = Math.random() * total;
    if (r < t.nothing) continue;
    r -= t.nothing;
    for (const e of t.entries) { r -= e.weight; if (r <= 0) { give(e); break; } }
  }
  for (const e of t.always ?? []) give(e);
  return out;
}

export function itemName(it: ItemInstance): string { return itemDef(it.def)?.name ?? it.def; }

/** Bag/bank/equipment operations on a save. All item state lives in save.items. */
export class Inventory {
  onChange: (() => void) | null = null;
  constructor(public save: CharacterSave) {}

  get items(): ItemInstance[] { return this.save.items; }
  bag(): ItemInstance[] { return this.items.filter((i) => i.location === 'bag'); }
  bank(): ItemInstance[] { return this.items.filter((i) => i.location === 'bank'); }
  equipped(slot: EquipSlot): ItemInstance | undefined { return this.items.find((i) => i.location === 'equipped' && i.slot === slot); }
  allEquipped(): ItemInstance[] { return this.items.filter((i) => i.location === 'equipped'); }

  count(defId: string, where: 'bag' | 'all' = 'bag'): number {
    return this.items.filter((i) => i.def === defId && (where === 'all' ? i.location !== 'equipped' : i.location === 'bag')).reduce((s, i) => s + i.qty, 0);
  }

  bagFull(): boolean { return this.bag().length >= BAG_SIZE; }

  /** Add to the bag (stacks merge). Returns false if the bag is full. */
  add(it: ItemInstance): boolean {
    const def = itemDef(it.def);
    if (!def) return false;
    if (def.stack) {
      const s = this.items.find((i) => i.def === it.def && i.location === 'bag' && i.qty < (def.stack ?? 1));
      if (s) { s.qty += it.qty; this.onChange?.(); return true; }
    }
    if (this.bagFull()) return false;
    it.location = 'bag';
    it.slot = undefined;
    this.items.push(it);
    this.onChange?.();
    return true;
  }

  addById(defId: string, qty = 1, rarity?: Rarity): ItemInstance | null {
    const it = rollItem(defId, rarity, qty);
    if (!it) return null;
    return this.add(it) ? it : null;
  }

  /** Remove `qty` of a stackable def from the bag (and bank if allowed). */
  take(defId: string, qty: number, includeBank = false): boolean {
    if (this.count(defId, includeBank ? 'all' : 'bag') < qty) return false;
    let left = qty;
    for (const loc of includeBank ? ['bag', 'bank'] : ['bag']) {
      for (const it of this.items.filter((i) => i.def === defId && i.location === loc)) {
        const n = Math.min(left, it.qty);
        it.qty -= n;
        left -= n;
        if (left <= 0) break;
      }
      if (left <= 0) break;
    }
    this.save.items = this.items.filter((i) => i.qty > 0);
    this.onChange?.();
    return true;
  }

  removeUid(uid: string): ItemInstance | null {
    const i = this.items.findIndex((x) => x.uid === uid);
    if (i < 0) return null;
    const [it] = this.items.splice(i, 1);
    this.onChange?.();
    return it;
  }

  canEquip(it: ItemInstance, cls: ClassId | null, level: number): string | null {
    const def = itemDef(it.def);
    if (!def?.slot) return 'That cannot be equipped.';
    if (def.level > level + 0) return `Requires level ${def.level}.`;
    if (def.classLock && (!cls || !def.classLock.includes(cls))) return `Only a ${def.classLock.map((c) => c[0].toUpperCase() + c.slice(1)).join(' or ')} can use this.`;
    return null;
  }

  equip(uid: string, cls: ClassId | null, level: number, weapons: string[]): string | null {
    const it = this.items.find((i) => i.uid === uid);
    if (!it) return 'Item not found.';
    const err = this.canEquip(it, cls, level);
    if (err) return err;
    const def = itemDef(it.def)!;
    if (def.kind === 'weapon' && def.weaponType && cls && !weapons.includes(def.weaponType)) return `Your class cannot wield a ${def.weaponType}.`;
    let slot: EquipSlot = def.slot === 'trinket' ? (this.equipped('trinket1') ? (this.equipped('trinket2') ? 'trinket1' : 'trinket2') : 'trinket1') : def.slot as EquipSlot;
    if (def.slot === 'trinket' && it.slot === 'trinket1') slot = 'trinket2';
    const cur = this.equipped(slot);
    if (cur) { cur.location = 'bag'; cur.slot = undefined; }
    it.location = 'equipped';
    it.slot = slot;
    this.onChange?.();
    return null;
  }

  unequip(slot: EquipSlot): string | null {
    const cur = this.equipped(slot);
    if (!cur) return null;
    if (this.bagFull()) return 'Your bag is full.';
    cur.location = 'bag';
    cur.slot = undefined;
    this.onChange?.();
    return null;
  }

  toBank(uid: string): string | null {
    const it = this.items.find((i) => i.uid === uid);
    if (!it || it.location !== 'bag') return null;
    if (this.bank().length >= BANK_SIZE) return 'The bank is full.';
    const def = itemDef(it.def);
    if (def?.stack) {
      const s = this.items.find((i) => i.def === it.def && i.location === 'bank');
      if (s) { s.qty += it.qty; this.save.items = this.items.filter((x) => x !== it); this.onChange?.(); return null; }
    }
    it.location = 'bank';
    this.onChange?.();
    return null;
  }

  fromBank(uid: string): string | null {
    const it = this.items.find((i) => i.uid === uid);
    if (!it || it.location !== 'bank') return null;
    if (this.bagFull()) return 'Your bag is full.';
    const def = itemDef(it.def);
    if (def?.stack) {
      const s = this.items.find((i) => i.def === it.def && i.location === 'bag');
      if (s) { s.qty += it.qty; this.save.items = this.items.filter((x) => x !== it); this.onChange?.(); return null; }
    }
    it.location = 'bag';
    this.onChange?.();
    return null;
  }

  socket(itemUid: string, gemUid: string): string | null {
    const it = this.items.find((i) => i.uid === itemUid);
    const gem = this.items.find((i) => i.uid === gemUid);
    if (!it || !gem) return 'Missing item.';
    const idx = it.sockets.indexOf(null);
    if (idx < 0) return 'No empty socket.';
    if (!itemDef(gem.def)?.gem) return 'That is not a gem.';
    it.sockets[idx] = gem.def;
    if (gem.qty > 1) gem.qty--; else this.save.items = this.items.filter((x) => x !== gem);
    this.onChange?.();
    return null;
  }

  unsocket(itemUid: string, index: number): string | null {
    const it = this.items.find((i) => i.uid === itemUid);
    if (!it || !it.sockets[index]) return 'Nothing there.';
    const gemId = it.sockets[index]!;
    it.sockets[index] = null;
    this.addById(gemId, 1);
    this.onChange?.();
    return null;
  }
}

/** Short description lines for tooltips. */
export function describeItem(it: ItemInstance): { name: string; color: string; lines: string[]; def: ItemDef | undefined } {
  const def = itemDef(it.def);
  const lines: string[] = [];
  if (!def) return { name: it.def, color: '#fff', lines, def };
  const kindLabel = def.kind === 'weapon' ? `${cap(def.weaponType ?? 'weapon')}` : def.kind === 'armor' ? cap(def.slot ?? 'armor') : def.kind === 'offhand' ? `Offhand · ${cap(def.offhandType ?? '')}` : cap(def.kind);
  lines.push(`${cap(it.rarity)} ${kindLabel}${def.level > 1 ? ` · Level ${def.level}` : ''}`);
  if (it.stats.damage) lines.push(`Damage ${it.stats.damage}`);
  if (it.stats.armor) lines.push(`Armor ${it.stats.armor}`);
  for (const [k, v] of Object.entries(it.stats)) if (k !== 'damage' && k !== 'armor') lines.push(`+${v} ${cap(k)}`);
  if (it.passive && ITEM_PASSIVES[it.passive]) lines.push(`◆ ${ITEM_PASSIVES[it.passive].name}: ${ITEM_PASSIVES[it.passive].desc}`);
  if (it.sockets.length) lines.push(`Sockets: ${it.sockets.map((s) => (s ? itemDef(s)?.name ?? s : 'empty')).join(', ')}`);
  if (def.classLock) lines.push(`Class: ${def.classLock.map(cap).join(', ')}`);
  if (def.desc) lines.push(def.desc);
  if (def.value) lines.push(`Sells for ${Math.max(1, Math.round(def.value * 0.4))} gold`);
  return { name: def.name, color: rarityColor(it.rarity), lines, def };
}

export const cap = (s: string): string => (s ? s[0].toUpperCase() + s.slice(1).replace(/_/g, ' ') : s);
export function rarityColor(r: Rarity): string {
  return { common: '#cfc6b8', uncommon: '#8fd06a', rare: '#62aef0', epic: '#be8af2', legendary: '#f5ad48', mythic: '#ff5f52' }[r];
}
