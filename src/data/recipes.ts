/** Crafting recipes. Stations live in the Agora (and a few hidden ones out in the world). */
export type Station = 'forge' | 'workbench' | 'jeweler' | 'alchemy';
export interface RecipeDef {
  id: string;
  out: string;
  qty?: number;
  station: Station;
  level: number;
  inputs: [string, number][];
  gold?: number;
  /** learned from a recipe scroll instead of by level */
  scroll?: boolean;
}

const R = (id: string, out: string, station: Station, level: number, inputs: [string, number][], o: Partial<RecipeDef> = {}): RecipeDef =>
  ({ id, out, station, level, inputs, ...o });

export const RECIPES: RecipeDef[] = [
  // alchemy
  R('r_potion_small', 'c_potion_small', 'alchemy', 1, [['mat_herb', 2]], { qty: 2 }),
  R('r_stamina', 'c_stamina', 'alchemy', 3, [['mat_herb', 1], ['mat_honey', 1]], { qty: 2 }),
  R('r_potion', 'c_potion', 'alchemy', 12, [['mat_herb', 3], ['mat_olive', 2]], { qty: 2 }),
  R('r_mana', 'c_mana', 'alchemy', 10, [['mat_herb', 2], ['mat_scale', 1]], { qty: 2 }),
  R('r_moly_tea', 'c_moly_tea', 'alchemy', 20, [['mat_moly', 1], ['mat_herb', 2]]),
  R('r_nectar', 'c_potion_divine', 'alchemy', 40, [['mat_moly', 2], ['mat_honey', 3], ['mat_ambrosia', 1]], { scroll: true }),
  // taming bait
  R('r_bait_honey', 'bait_honey', 'alchemy', 1, [['mat_honey', 2], ['mat_herb', 1]], { qty: 2 }),
  R('r_bait_olive', 'bait_olive', 'alchemy', 10, [['mat_olive', 3], ['mat_honey', 1]], { qty: 2 }),
  R('r_bait_ambrosia', 'bait_ambrosia', 'alchemy', 40, [['mat_ambrosia', 1], ['mat_honey', 3], ['mat_moly', 1]], { scroll: true }),
  // forge: weapons
  ...(['sword', 'spear', 'greatsword', 'daggers'] as const).flatMap((w) => [
    R(`r_${w}_bronze`, `w_${w}_bronze`, 'forge', 10, [['mat_bronze', 6], ['mat_wood', 3]], { gold: 40 }),
    R(`r_${w}_iron`, `w_${w}_iron`, 'forge', 25, [['mat_iron', 8], ['mat_olivewood', 3], ['mat_hide', 2]], { gold: 120 }),
    R(`r_${w}_orichalcum`, `w_${w}_orichalcum`, 'forge', 45, [['mat_orichalcum', 8], ['mat_iron', 4], ['mat_ember', 3]], { gold: 400 }),
    R(`r_${w}_starmetal`, `w_${w}_starmetal`, 'forge', 70, [['mat_starmetal', 8], ['mat_orichalcum', 4], ['bm_storm_heart', 1]], { gold: 1200 }),
  ]),
  // workbench: ranged / magic weapons
  ...(['bow', 'staff', 'orb'] as const).flatMap((w) => [
    R(`r_${w}_bronze`, `w_${w}_bronze`, 'workbench', 10, [['mat_olivewood', 4], ['mat_bronze', 2]], { gold: 40 }),
    R(`r_${w}_iron`, `w_${w}_iron`, 'workbench', 25, [['mat_olivewood', 6], ['mat_iron', 4], ['mat_feather', 1]], { gold: 120 }),
    R(`r_${w}_orichalcum`, `w_${w}_orichalcum`, 'workbench', 45, [['bm_heartwood', 1], ['mat_orichalcum', 6], ['mat_scale', 3]], { gold: 400 }),
    R(`r_${w}_starmetal`, `w_${w}_starmetal`, 'workbench', 70, [['mat_starmetal', 6], ['bm_siren_scale', 1], ['mat_feather', 4]], { gold: 1200 }),
  ]),
  // forge: offhands
  ...(['shield', 'quiver', 'tome', 'runestone', 'astrolabe'] as const).flatMap((o) => [
    R(`r_o_${o}_bronze`, `o_${o}_bronze`, o === 'shield' ? 'forge' : 'workbench', 10, [['mat_bronze', 4], ['mat_hide', 2]], { gold: 40 }),
    R(`r_o_${o}_iron`, `o_${o}_iron`, o === 'shield' ? 'forge' : 'workbench', 25, [['mat_iron', 6], ['mat_hide', 3], ['mat_bone', 2]], { gold: 120 }),
    R(`r_o_${o}_orichalcum`, `o_${o}_orichalcum`, o === 'shield' ? 'forge' : 'workbench', 45, [['mat_orichalcum', 6], ['mat_ember', 3], ['bm_herald_bone', 1]], { gold: 400 }),
    R(`r_o_${o}_starmetal`, `o_${o}_starmetal`, o === 'shield' ? 'forge' : 'workbench', 70, [['mat_starmetal', 6], ['bm_ember_core', 1]], { gold: 1200 }),
  ]),
  // armor (one recipe per style and tier for all three slots, picked in the UI)
  ...(['bronze', 'hunter', 'robe'] as const).flatMap((st) => (['helmet', 'chest', 'legs'] as const).flatMap((slot) => [
    R(`r_a_${st}_${slot}_bronze`, `a_${st}_${slot}_bronze`, st === 'bronze' ? 'forge' : 'workbench', 10, st === 'bronze' ? [['mat_bronze', 5], ['mat_hide', 2]] : st === 'hunter' ? [['mat_hide', 5], ['mat_linen', 2]] : [['mat_linen', 5], ['mat_herb', 2]], { gold: 30 }),
    R(`r_a_${st}_${slot}_iron`, `a_${st}_${slot}_iron`, st === 'bronze' ? 'forge' : 'workbench', 25, st === 'bronze' ? [['mat_iron', 6], ['mat_hide', 3]] : st === 'hunter' ? [['mat_hide', 8], ['mat_iron', 2]] : [['mat_linen', 8], ['mat_moly', 1]], { gold: 100 }),
    R(`r_a_${st}_${slot}_orichalcum`, `a_${st}_${slot}_orichalcum`, st === 'bronze' ? 'forge' : 'workbench', 45, [['mat_orichalcum', 5], [st === 'robe' ? 'mat_scale' : 'mat_hide', 4], ['mat_ember', 2]], { gold: 350 }),
    R(`r_a_${st}_${slot}_starmetal`, `a_${st}_${slot}_starmetal`, st === 'bronze' ? 'forge' : 'workbench', 70, [['mat_starmetal', 5], ['mat_feather', 3], ['bm_minotaur_horn', 1]], { gold: 1000 }),
  ])),
  // jeweler: trinkets
  R('r_shell_ring', 't_shell_ring', 'jeweler', 1, [['mat_marble', 2], ['mat_scale', 1]]),
  R('r_olive_charm', 't_olive_charm', 'jeweler', 8, [['mat_olivewood', 2], ['mat_olive', 4]], { gold: 30 }),
  R('r_bronze_ring', 't_bronze_ring', 'jeweler', 12, [['mat_bronze', 4]], { gold: 40 }),
  R('r_owl_pendant', 't_owl_pendant', 'jeweler', 22, [['mat_feather', 2], ['mat_iron', 2], ['g_pearl_1', 1]], { gold: 120 }),
  R('r_iron_ring', 't_iron_ring', 'jeweler', 28, [['mat_iron', 6], ['g_onyx_1', 1]], { gold: 150 }),
  R('r_ember_band', 't_ember_band', 'jeweler', 45, [['mat_ember', 6], ['mat_orichalcum', 3], ['g_ruby_2', 1]], { gold: 500, scroll: true }),
  R('r_moon_locket', 't_moon_locket', 'jeweler', 50, [['mat_moly', 3], ['mat_orichalcum', 3], ['g_pearl_2', 1]], { gold: 600, scroll: true }),
  R('r_star_ring', 't_star_ring', 'jeweler', 70, [['mat_starmetal', 4], ['g_sapphire_3', 1], ['bm_storm_heart', 1]], { gold: 1500, scroll: true }),
  R('r_war_torc', 't_war_torc', 'jeweler', 72, [['mat_starmetal', 4], ['g_ruby_3', 1], ['bm_ember_core', 1]], { gold: 1500, scroll: true }),
];

/** Gems: combine 3 of a tier into 1 of the next at the Jeweler. Unsocketing costs gold. */
export const JEWELER = { combineCount: 3, unsocketGold: (tier: number): number => 20 * tier * tier, socketGold: 5 };
