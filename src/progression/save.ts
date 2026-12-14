import type { ClassId, ItemInstance, StatId } from '../data/types';

/** Ability loadout: 4 actives, 1 ultimate, 3 swappable passives. */
export interface Loadout {
  actives: (string | null)[];
  ultimate: string | null;
  passives: (string | null)[];
}

export interface QuestState {
  step: number;
  done: boolean;
  counts?: Record<string, number>;
  startedAt?: number;
}

export interface PetSave {
  uid: string;
  def: string;
  name: string;
  level: number;
  xp: number;
  active: boolean;
}

export interface SavedPosition { x: number; y: number; z: number; yaw: number }

/** Everything persisted for one character. Mirrors the Supabase tables; extra state lives in `data`. */
export interface CharacterSave {
  id: string | null;
  name: string;
  cls: ClassId | null;
  path: string | null;
  level: number;
  xp: number;
  /** points the player allocated (class growth is computed, not stored) */
  stats: Record<StatId, number>;
  flags: Record<string, number | string | boolean>;
  pos: SavedPosition | null;
  secrets: string[];
  presets: Loadout[];
  glory: number;
  gold: number;
  items: ItemInstance[];
  unlocks: { id: string; source: string }[];
  pets: PetSave[];
  bossKills: Record<string, { count: number; last: string | null }>;
  data: {
    choices: string[];
    loadout: Loadout;
    quests: Record<string, QuestState>;
    shrines: string[];
    lastShrine: string | null;
    recipes: string[];
    fog: string;
    seenLoot: string[];
    pvp: boolean;
    streak: number;
    playtime: number;
    savedAt: number;
    hotbar: (string | null)[];
    /** layout version of the island the position/fog were saved on */
    world?: number;
  };
}

/**
 * Bump when the island layout changes. Older saves forget their position (they wake at their last lit shrine,
 * or the beach) because an old spot can land inside a building on the new map; v1 saves also lose their fog of war.
 */
export const WORLD_VERSION = 3;

export function emptyLoadout(): Loadout {
  return { actives: [null, null, null, null], ultimate: null, passives: [null, null, null] };
}

export function newCharacter(name: string): CharacterSave {
  return {
    id: null, name, cls: null, path: null, level: 1, xp: 0,
    stats: { vigor: 0, might: 0, arcana: 0, finesse: 0, fortitude: 0, spirit: 0 },
    flags: {}, pos: null, secrets: [], presets: [emptyLoadout(), emptyLoadout(), emptyLoadout()],
    glory: 0, gold: 25, items: [], unlocks: [], pets: [], bossKills: {},
    data: {
      choices: [], loadout: emptyLoadout(), quests: {}, shrines: [], lastShrine: null, recipes: [], fog: '',
      seenLoot: [], pvp: true, streak: 0, playtime: 0, savedAt: 0, hotbar: [null, null], world: WORLD_VERSION,
    },
  };
}

/** Fill any fields missing from an older save. */
export function migrateSave(raw: Partial<CharacterSave>): CharacterSave {
  const base = newCharacter(raw.name ?? 'Castaway');
  const out = { ...base, ...raw } as CharacterSave;
  out.stats = { ...base.stats, ...(raw.stats ?? {}) };
  out.data = { ...base.data, ...(raw.data ?? {}) };
  out.data.loadout = { ...emptyLoadout(), ...(out.data.loadout ?? {}) };
  if (!out.presets || out.presets.length < 3) out.presets = [emptyLoadout(), emptyLoadout(), emptyLoadout()];
  const world = out.data.world ?? 1;
  if (world < WORLD_VERSION) {
    // v1 → v2 halved the island; v2 → v3 stops trusting scaled positions. The vault (y < -60) never moved.
    if (out.pos && out.pos.y > -60) out.pos = null;
    if (world < 2) out.data.fog = '';
    out.data.world = WORLD_VERSION;
  }
  return out;
}
