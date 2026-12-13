import { getSupabase } from './supabaseClient';
import { migrateSave, type CharacterSave } from '../progression/save';
import type { ItemInstance, Rarity, EquipSlot } from '../data/types';

export interface SaveStore {
  readonly online: boolean;
  load(): Promise<CharacterSave | null>;
  save(c: CharacterSave): Promise<void>;
  /** best effort synchronous backup for page unload */
  backup(c: CharacterSave): void;
}

const LOCAL_PREFIX = 'ithera.save.v1.';

function readLocal(key: string): CharacterSave | null {
  try {
    const raw = localStorage.getItem(LOCAL_PREFIX + key);
    return raw ? migrateSave(JSON.parse(raw) as Partial<CharacterSave>) : null;
  } catch { return null; }
}
function writeLocal(key: string, c: CharacterSave): void {
  try { localStorage.setItem(LOCAL_PREFIX + key, JSON.stringify(c)); } catch { /* quota */ }
}

/** Offline / local-test saves in localStorage. */
export class LocalSaveStore implements SaveStore {
  readonly online = false;
  constructor(private slot = 'offline') {}
  async load(): Promise<CharacterSave | null> { return readLocal(this.slot); }
  async save(c: CharacterSave): Promise<void> { c.data.savedAt = Date.now(); writeLocal(this.slot, c); }
  backup(c: CharacterSave): void { c.data.savedAt = Date.now(); writeLocal(this.slot, c); }
}

/** Supabase saves: one atomic `save_character` RPC; RLS limits every row to its owner. */
export class SupabaseSaveStore implements SaveStore {
  readonly online = true;
  private saving: Promise<void> | null = null;
  private queued: CharacterSave | null = null;
  constructor(private userId: string) {}

  async load(): Promise<CharacterSave | null> {
    const sb = await getSupabase();
    const { data: rows, error } = await sb.from('characters').select('*').eq('user_id', this.userId).order('created_at').limit(1);
    if (error) throw new Error(error.message);
    const backup = readLocal(`backup.${this.userId}`);
    const row = rows?.[0] as Record<string, unknown> | undefined;
    if (!row) return backup;
    const id = row.id as string;
    const [items, unlocks, pets, kills] = await Promise.all([
      sb.from('inventory_items').select('*').eq('character_id', id),
      sb.from('unlocks').select('*').eq('character_id', id),
      sb.from('pets').select('*').eq('character_id', id),
      sb.from('boss_kills').select('*').eq('character_id', id),
    ]);
    const data = (row.data ?? {}) as CharacterSave['data'];
    const save = migrateSave({
      id,
      name: row.name as string,
      cls: (row.class as CharacterSave['cls']) ?? null,
      path: (row.path as string | null) ?? null,
      level: row.level as number,
      xp: Number(row.xp),
      stats: row.stats as CharacterSave['stats'],
      flags: (row.story_flags ?? {}) as CharacterSave['flags'],
      pos: (row.position ?? null) as CharacterSave['pos'],
      secrets: (row.discovered_secrets ?? []) as string[],
      presets: (row.loadout_presets ?? []) as CharacterSave['presets'],
      glory: row.glory as number,
      gold: row.gold as number,
      data,
      items: ((items.data ?? []) as Record<string, unknown>[]).map((r) => {
        const rs = (r.rolled_stats ?? {}) as Record<string, number> & { _uid?: string; _passive?: string };
        const inst: ItemInstance = {
          uid: (r.id as string), def: r.item_def_id as string, rarity: r.rarity as Rarity, qty: r.qty as number,
          stats: { ...rs }, sockets: (r.sockets ?? []) as (string | null)[], location: r.location as ItemInstance['location'],
          slot: (r.slot as EquipSlot | null) ?? undefined,
        };
        const meta = (rs as Record<string, unknown>);
        if (typeof meta._passive === 'string') inst.passive = meta._passive as string;
        delete (inst.stats as Record<string, unknown>)._passive;
        return inst;
      }),
      unlocks: ((unlocks.data ?? []) as { unlock_id: string; source: string }[]).map((u) => ({ id: u.unlock_id, source: u.source })),
      pets: ((pets.data ?? []) as Record<string, unknown>[]).map((p) => ({
        uid: p.id as string, def: p.pet_def_id as string, name: p.name as string, level: p.level as number, xp: p.xp as number, active: p.is_active as boolean,
      })),
      bossKills: Object.fromEntries(((kills.data ?? []) as Record<string, unknown>[]).map((k) => [k.boss_id as string, { count: k.count as number, last: (k.last_killed_at as string | null) ?? null }])),
    });
    // a newer local backup (written during an unclean exit) wins
    if (backup && backup.id === id && backup.data.savedAt > (save.data.savedAt || 0) + 5000) return backup;
    return save;
  }

  async save(c: CharacterSave): Promise<void> {
    if (this.saving) { this.queued = c; return this.saving; }
    this.saving = this.doSave(c).finally(() => {
      this.saving = null;
      if (this.queued) { const q = this.queued; this.queued = null; void this.save(q); }
    });
    return this.saving;
  }

  private async doSave(c: CharacterSave): Promise<void> {
    c.data.savedAt = Date.now();
    const sb = await getSupabase();
    const character = {
      id: c.id, name: c.name, class: c.cls, path: c.path, level: c.level, xp: Math.floor(c.xp), stats: c.stats,
      story_flags: c.flags, position: c.pos, discovered_secrets: c.secrets, loadout_presets: c.presets,
      glory: c.glory, gold: c.gold, data: c.data,
    };
    const items = c.items.map((i) => ({
      item_def_id: i.def, rarity: i.rarity, qty: i.qty, rolled_stats: { ...i.stats, ...(i.passive ? { _passive: i.passive } : {}) },
      sockets: i.sockets, location: i.location, slot: i.slot ?? null,
    }));
    const unlocks = c.unlocks.map((u) => ({ unlock_id: u.id, source: u.source }));
    const pets = c.pets.map((p) => ({ pet_def_id: p.def, name: p.name, level: p.level, xp: p.xp, is_active: p.active }));
    const kills = Object.entries(c.bossKills).map(([boss_id, k]) => ({ boss_id, count: k.count, last_killed_at: k.last }));
    const { data, error } = await sb.rpc('save_character', { p_character: character, p_items: items, p_unlocks: unlocks, p_pets: pets, p_boss_kills: kills });
    if (error) { console.warn('[save] failed', error.message); this.backup(c); return; }
    if (data && !c.id) c.id = data as string;
  }

  backup(c: CharacterSave): void { c.data.savedAt = Date.now(); writeLocal(`backup.${this.userId}`, c); }
}
