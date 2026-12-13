import type { Station } from './recipes';

/** How many gathering nodes of each kind are scattered per zone (seeded, deterministic for every client). */
export const NODE_SPAWNS: { zone: string; seed: number; nodes: [string, number][] }[] = [
  { zone: 'shipwreck_shore', seed: 11, nodes: [['tree', 6], ['herb', 6], ['crate', 8], ['amphora', 6], ['marble', 3]] },
  { zone: 'agora', seed: 12, nodes: [['amphora', 6], ['crate', 5]] },
  { zone: 'olive_groves', seed: 13, nodes: [['olive_tree', 14], ['herb', 10], ['hive', 5], ['bronze', 8], ['marble', 5], ['amphora', 6], ['gem', 2]] },
  { zone: 'necropolis', seed: 14, nodes: [['herb', 6], ['iron', 6], ['marble', 6], ['amphora', 8], ['moly', 2], ['gem', 3]] },
  { zone: 'sunken_temple', seed: 15, nodes: [['iron', 6], ['orichalcum', 3], ['amphora', 8], ['herb', 5], ['gem', 3]] },
  { zone: 'ember_caldera', seed: 16, nodes: [['iron', 8], ['orichalcum', 5], ['crate', 5], ['gem', 4]] },
  { zone: 'labyrinth', seed: 17, nodes: [['bronze', 6], ['orichalcum', 4], ['amphora', 9], ['crate', 6], ['gem', 3]] },
  { zone: 'stormspire', seed: 18, nodes: [['starmetal', 4], ['orichalcum', 4], ['tree', 6], ['herb', 5], ['gem', 4]] },
];

/** Crafting stations: the Agora set plus a few hidden ones out in the world. */
export const STATIONS: { id: string; station: Station; name: string; x: number; z: number }[] = [
  { id: 'st_forge', station: 'forge', name: 'Forge', x: 38, z: -15 },
  { id: 'st_bench', station: 'workbench', name: 'Workbench', x: 38, z: -7 },
  { id: 'st_jeweler', station: 'jeweler', name: 'Jeweler’s bench', x: 38, z: 13 },
  { id: 'st_alchemy', station: 'alchemy', name: 'Alchemy table', x: 12, z: -32 },
  { id: 'st_forge_caldera', station: 'forge', name: 'Hephaestean anvil', x: 260, z: 240 },
  { id: 'st_alchemy_necro', station: 'alchemy', name: 'Witch’s cauldron', x: -250, z: 260 },
  { id: 'st_bench_storm', station: 'workbench', name: 'Fletcher’s bench', x: 20, z: 320 },
];

/** Under-temple door that leads to the Titan's Vault, and where you arrive. */
export const VAULT = { door: { x: 0, z: 46.2 }, arrive: { x: 0, z: -70 }, exit: { x: 0, z: -84 }, floorRadius: 175, sixthAltar: { x: 0, z: 118 } };
