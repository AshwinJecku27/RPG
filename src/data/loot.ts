import type { Rarity } from './types';

/**
 * Loot tables. Each kill rolls `rolls` times from `entries` (weights), plus everything in `always`.
 * `gear: true` entries pick a random weapon/armor/offhand/trinket near the enemy's level (see items/Loot.ts).
 * Loot is personal: each player who helped rolls their own.
 */
export interface LootEntry { item?: string; gear?: boolean; weight: number; qty?: [number, number]; rarity?: Rarity; chance?: number }
export interface LootTable { rolls: number; nothing: number; entries: LootEntry[]; always?: LootEntry[] }

const T = (rolls: number, nothing: number, entries: LootEntry[], always?: LootEntry[]): LootTable => ({ rolls, nothing, entries, always });
const gear = (weight: number, rarity?: Rarity): LootEntry => ({ gear: true, weight, rarity });

export const LOOT: Record<string, LootTable> = {
  none: T(0, 1, []),
  husk: T(1, 3, [{ item: 'mat_wood', weight: 4, qty: [1, 2] }, { item: 'mat_linen', weight: 2 }, { item: 'c_potion_small', weight: 1 }]),
  crab: T(1, 2, [{ item: 'mat_scale', weight: 2 }, { item: 'mat_hide', weight: 1 }]),
  sailor: T(1, 2, [{ item: 'mat_linen', weight: 3, qty: [1, 2] }, { item: 'mat_wood', weight: 2 }, gear(1, 'common'), { item: 'c_potion_small', weight: 1 }]),
  animal: T(1, 1, [{ item: 'mat_hide', weight: 3 }, { item: 'mat_honey', weight: 1 }]),
  beast: T(1, 1, [{ item: 'mat_hide', weight: 4, qty: [1, 2] }, { item: 'mat_bone', weight: 1 }, gear(0.4)]),
  bandit: T(2, 2, [{ item: 'mat_linen', weight: 2 }, { item: 'mat_bronze', weight: 2 }, { item: 'c_potion_small', weight: 2 }, { item: 'mat_olive', weight: 2, qty: [1, 3] }, gear(1.2), { item: 'g_ruby_1', weight: 0.3 }, { item: 'g_emerald_1', weight: 0.3 }, { item: 'g_topaz_1', weight: 0.3 }]),
  dryad: T(1, 1, [{ item: 'mat_olivewood', weight: 3 }, { item: 'mat_herb', weight: 3, qty: [1, 3] }, { item: 'mat_moly', weight: 0.3 }, gear(0.6)]),
  elite_bandit: T(3, 0, [gear(2, 'rare'), { item: 'g_ruby_1', weight: 1 }, { item: 'g_emerald_1', weight: 1 }, { item: 'g_sapphire_1', weight: 1 }, { item: 'c_potion', weight: 1 }], [{ item: 'mat_bronze', weight: 1, qty: [3, 6] }]),
  undead: T(1, 1, [{ item: 'mat_bone', weight: 4, qty: [1, 2] }, { item: 'mat_iron', weight: 1.5 }, gear(0.8), { item: 'g_onyx_1', weight: 0.25 }]),
  shade: T(1, 1, [{ item: 'mat_bone', weight: 2 }, { item: 'mat_moly', weight: 0.4 }, { item: 'c_mana', weight: 1 }, gear(0.6), { item: 'g_pearl_1', weight: 0.25 }]),
  elite_undead: T(3, 0, [gear(2, 'rare'), gear(1, 'epic'), { item: 'g_onyx_1', weight: 1 }, { item: 'g_pearl_1', weight: 1 }, { item: 'g_onyx_2', weight: 0.3 }], [{ item: 'mat_iron', weight: 1, qty: [3, 6] }]),
  drowned: T(1, 1, [{ item: 'mat_scale', weight: 3, qty: [1, 2] }, { item: 'mat_orichalcum', weight: 0.8 }, { item: 'c_mana', weight: 1 }, gear(0.9), { item: 'g_sapphire_1', weight: 0.3 }, { item: 'g_pearl_1', weight: 0.3 }]),
  serpent: T(1, 1, [{ item: 'mat_scale', weight: 4, qty: [1, 3] }, gear(0.5)]),
  elite_drowned: T(3, 0, [gear(2, 'epic'), { item: 'g_sapphire_2', weight: 0.5 }, { item: 'g_pearl_2', weight: 0.5 }, { item: 'g_rune_chill', weight: 0.15 }], [{ item: 'mat_orichalcum', weight: 1, qty: [2, 4] }]),
  ember: T(1, 1, [{ item: 'mat_ember', weight: 3, qty: [1, 2] }, { item: 'mat_orichalcum', weight: 1 }, gear(0.9), { item: 'g_ruby_2', weight: 0.15 }]),
  golem: T(2, 1, [{ item: 'mat_ember', weight: 2 }, { item: 'mat_iron', weight: 2, qty: [2, 4] }, { item: 'mat_orichalcum', weight: 1.5 }, { item: 'g_onyx_2', weight: 0.2 }, gear(0.5)]),
  elite_ember: T(3, 0, [gear(2, 'epic'), { item: 'g_ruby_2', weight: 0.6 }, { item: 'g_rune_burn', weight: 0.2 }, { item: 'rs_ember_band', weight: 0.15 }], [{ item: 'mat_ember', weight: 1, qty: [3, 6] }]),
  maze: T(1, 1, [{ item: 'mat_bronze', weight: 2, qty: [2, 4] }, { item: 'mat_orichalcum', weight: 1.5 }, { item: 'mat_bone', weight: 1 }, gear(1), { item: 'g_emerald_2', weight: 0.15 }]),
  automaton: T(2, 1, [{ item: 'mat_bronze', weight: 3, qty: [3, 6] }, { item: 'mat_orichalcum', weight: 2 }, { item: 'g_topaz_2', weight: 0.2 }, gear(0.8)]),
  elite_maze: T(3, 0, [gear(2, 'epic'), gear(0.5, 'legendary'), { item: 'g_emerald_2', weight: 0.6 }, { item: 'g_rune_swift', weight: 0.2 }, { item: 'rs_moon_locket', weight: 0.15 }]),
  storm: T(1, 1, [{ item: 'mat_feather', weight: 3, qty: [1, 2] }, { item: 'mat_starmetal', weight: 0.6 }, gear(1), { item: 'g_sapphire_2', weight: 0.2 }]),
  elite_storm: T(3, 0, [gear(2, 'epic'), gear(1, 'legendary'), { item: 'g_sapphire_3', weight: 0.15 }, { item: 'g_rune_focus', weight: 0.2 }, { item: 'rs_star_ring', weight: 0.15 }], [{ item: 'mat_starmetal', weight: 1, qty: [2, 4] }]),
  vault: T(2, 0, [gear(2, 'legendary'), { item: 'mat_starmetal', weight: 2, qty: [2, 4] }, { item: 'g_ruby_3', weight: 0.1 }, { item: 'g_topaz_3', weight: 0.1 }, { item: 'g_rune_lifesteal', weight: 0.2 }]),
  chest_small: T(2, 0, [gear(2), { item: 'c_potion_small', weight: 2, qty: [1, 2] }, { item: 'mat_bronze', weight: 1, qty: [2, 4] }, { item: 'g_topaz_1', weight: 0.5 }]),
  chest_rare: T(3, 0, [gear(2, 'rare'), gear(1, 'epic'), { item: 'c_potion', weight: 1, qty: [1, 2] }, { item: 'g_ruby_2', weight: 0.4 }, { item: 'g_sapphire_2', weight: 0.4 }]),
  breakable: T(1, 2, [{ item: 'mat_olive', weight: 3, qty: [1, 2] }, { item: 'mat_linen', weight: 2 }, { item: 'mat_honey', weight: 1 }, { item: 'mat_marble', weight: 1 }, { item: 'c_potion_small', weight: 0.6 }, { item: 'g_topaz_1', weight: 0.1 }]),
  statue: T(2, 0, [{ item: 'mat_marble', weight: 4, qty: [2, 4] }, { item: 'g_pearl_1', weight: 0.4 }, { item: 'g_onyx_1', weight: 0.4 }]),

  // ---------------------------------------------------------------- bosses (Mythics are boss-only)
  boss_grove: T(3, 0, [{ item: 'm_grove_staff', weight: 1 }, { item: 'm_bramble_mail', weight: 1 }, gear(3, 'epic'), gear(1, 'legendary'), { item: 'g_emerald_2', weight: 1 }, { item: 's_root_snare', weight: 0.6 }],
    [{ item: 'bm_heartwood', weight: 1, qty: [1, 2] }, { item: 'mat_olivewood', weight: 1, qty: [4, 8] }]),
  boss_herald: T(3, 0, [{ item: 'm_herald_blade', weight: 1 }, { item: 'm_deathless_helm', weight: 1 }, gear(3, 'epic'), gear(1, 'legendary'), { item: 'g_onyx_2', weight: 1 }, { item: 's_grave_call', weight: 0.6 }],
    [{ item: 'bm_herald_bone', weight: 1, qty: [1, 2] }, { item: 'mat_iron', weight: 1, qty: [4, 8] }]),
  boss_siren: T(3, 0, [{ item: 'm_siren_orb', weight: 1 }, { item: 'm_tide_legs', weight: 1 }, gear(3, 'epic'), gear(1.5, 'legendary'), { item: 'g_pearl_2', weight: 1 }, { item: 'g_rune_chill', weight: 0.5 }, { item: 's_magma_fist', weight: 0.5 }],
    [{ item: 'bm_siren_scale', weight: 1, qty: [1, 2] }, { item: 'mat_orichalcum', weight: 1, qty: [3, 6] }]),
  boss_pyrrhos: T(3, 0, [{ item: 'm_magma_maul', weight: 1 }, { item: 'm_colossus_plate', weight: 1 }, gear(2, 'epic'), gear(2, 'legendary'), { item: 'g_ruby_3', weight: 0.4 }, { item: 'g_rune_burn', weight: 0.6 }, { item: 's_bull_rush', weight: 0.5 }],
    [{ item: 'bm_ember_core', weight: 1 }, { item: 'mat_ember', weight: 1, qty: [5, 10] }]),
  boss_minotaur: T(3, 0, [{ item: 'm_bull_axe', weight: 1 }, { item: 'm_maze_circlet', weight: 1 }, gear(2, 'epic'), gear(2, 'legendary'), { item: 'g_topaz_3', weight: 0.4 }, { item: 'g_rune_swift', weight: 0.6 }, { item: 's_tempest', weight: 0.5 }],
    [{ item: 'bm_minotaur_horn', weight: 1 }, { item: 'mat_orichalcum', weight: 1, qty: [4, 8] }]),
  boss_aetheros: T(3, 0, [{ item: 'm_storm_bow', weight: 1 }, { item: 'm_feather_cloak', weight: 1 }, gear(2, 'legendary'), { item: 'g_sapphire_3', weight: 0.5 }, { item: 'g_rune_focus', weight: 0.6 }, { item: 's_titan_grip', weight: 0.3 }],
    [{ item: 'bm_storm_heart', weight: 1 }, { item: 'mat_starmetal', weight: 1, qty: [4, 8] }]),
  boss_kronaxis: T(3, 0, [{ item: 'm_titan_sword', weight: 1 }, { item: 'm_titan_ring', weight: 1 }, { item: 'm_titan_staff', weight: 1 }, gear(3, 'legendary'), { item: 'g_rune_lifesteal', weight: 1 }, { item: 's_titan_grip', weight: 0.6 }],
    [{ item: 'bm_titan_shard', weight: 1 }, { item: 'mat_starmetal', weight: 1, qty: [6, 10] }]),
  boss_sixth: T(3, 0, [{ item: 'm_sixth_blade', weight: 1 }, { item: 'm_sixth_bow', weight: 1 }, { item: 'm_sixth_crown', weight: 1 }, gear(2, 'legendary'), { item: 'g_topaz_3', weight: 1 }, { item: 'g_sapphire_3', weight: 1 }],
    [{ item: 'bm_erased_ash', weight: 1 }]),
};

/** Gathering nodes and what they give. Nodes respawn on shared timers. */
export interface NodeDef { id: string; name: string; tool: 'mine' | 'chop' | 'pick' | 'break'; item: string; qty: [number, number]; respawn: number; bonus?: { item: string; chance: number }; hits: number; xp: number }
export const NODES: Record<string, NodeDef> = {
  tree: { id: 'tree', name: 'Fallen log', tool: 'chop', item: 'mat_wood', qty: [2, 4], respawn: 240, hits: 3, xp: 4, bonus: { item: 'mat_olivewood', chance: 0.25 } },
  olive_tree: { id: 'olive_tree', name: 'Old olive tree', tool: 'chop', item: 'mat_olivewood', qty: [1, 3], respawn: 300, hits: 3, xp: 6, bonus: { item: 'mat_olive', chance: 0.6 } },
  herb: { id: 'herb', name: 'Sage', tool: 'pick', item: 'mat_herb', qty: [1, 3], respawn: 180, hits: 1, xp: 3, bonus: { item: 'mat_moly', chance: 0.05 } },
  moly: { id: 'moly', name: 'Moly flower', tool: 'pick', item: 'mat_moly', qty: [1, 2], respawn: 600, hits: 1, xp: 15 },
  hive: { id: 'hive', name: 'Wild hive', tool: 'pick', item: 'mat_honey', qty: [1, 3], respawn: 300, hits: 1, xp: 4 },
  marble: { id: 'marble', name: 'Marble outcrop', tool: 'mine', item: 'mat_marble', qty: [2, 4], respawn: 240, hits: 3, xp: 4 },
  bronze: { id: 'bronze', name: 'Bronze vein', tool: 'mine', item: 'mat_bronze', qty: [2, 4], respawn: 300, hits: 3, xp: 6 },
  iron: { id: 'iron', name: 'Iron vein', tool: 'mine', item: 'mat_iron', qty: [2, 3], respawn: 360, hits: 4, xp: 10 },
  orichalcum: { id: 'orichalcum', name: 'Orichalcum vein', tool: 'mine', item: 'mat_orichalcum', qty: [1, 3], respawn: 480, hits: 4, xp: 18 },
  starmetal: { id: 'starmetal', name: 'Starmetal crater', tool: 'mine', item: 'mat_starmetal', qty: [1, 2], respawn: 600, hits: 5, xp: 30 },
  gem: { id: 'gem', name: 'Gem node', tool: 'mine', item: 'g_topaz_1', qty: [1, 1], respawn: 600, hits: 4, xp: 20 },
  amphora: { id: 'amphora', name: 'Amphora', tool: 'break', item: 'mat_olive', qty: [1, 2], respawn: 300, hits: 1, xp: 2 },
  crate: { id: 'crate', name: 'Crate', tool: 'break', item: 'mat_linen', qty: [1, 2], respawn: 300, hits: 1, xp: 2 },
};

/** Gem node results by zone (random family, tier by zone level). */
export const GEM_NODE_TIER: Record<string, number> = {
  shipwreck_shore: 1, olive_groves: 1, necropolis: 1, sunken_temple: 2, ember_caldera: 2, labyrinth: 2, stormspire: 3, agora: 1, titans_vault: 3,
};
