import type { Station } from './recipes';

/** How many gathering nodes of each kind are scattered per zone (seeded, deterministic for every client). */
export const NODE_SPAWNS: { zone: string; seed: number; nodes: [string, number][] }[] = [
  { zone: 'shipwreck_shore', seed: 11, nodes: [['tree', 10], ['herb', 10], ['crate', 12], ['amphora', 10], ['marble', 4]] },
  { zone: 'agora', seed: 12, nodes: [['amphora', 10], ['crate', 8]] },
  { zone: 'olive_groves', seed: 13, nodes: [['olive_tree', 22], ['herb', 16], ['hive', 8], ['bronze', 12], ['marble', 8], ['amphora', 10], ['gem', 3]] },
  { zone: 'necropolis', seed: 14, nodes: [['herb', 10], ['iron', 10], ['marble', 10], ['amphora', 12], ['moly', 3], ['gem', 4]] },
  { zone: 'sunken_temple', seed: 15, nodes: [['iron', 10], ['orichalcum', 5], ['amphora', 12], ['herb', 8], ['gem', 5]] },
  { zone: 'ember_caldera', seed: 16, nodes: [['iron', 12], ['orichalcum', 8], ['crate', 8], ['gem', 6]] },
  { zone: 'labyrinth', seed: 17, nodes: [['bronze', 10], ['orichalcum', 6], ['amphora', 14], ['crate', 10], ['gem', 5]] },
  { zone: 'stormspire', seed: 18, nodes: [['starmetal', 6], ['orichalcum', 6], ['tree', 10], ['herb', 8], ['gem', 6]] },
];

/** Crafting stations: the Agora set plus a few hidden ones out in the world. */
export const STATIONS: { id: string; station: Station; name: string; x: number; z: number }[] = [
  { id: 'st_forge', station: 'forge', name: 'Forge', x: 76, z: -30 },
  { id: 'st_bench', station: 'workbench', name: 'Workbench', x: 76, z: -14 },
  { id: 'st_jeweler', station: 'jeweler', name: 'Jeweler’s bench', x: 76, z: 26 },
  { id: 'st_alchemy', station: 'alchemy', name: 'Alchemy table', x: 24, z: -64 },
  { id: 'st_forge_caldera', station: 'forge', name: 'Hephaestean anvil', x: 520, z: 480 },
  { id: 'st_alchemy_necro', station: 'alchemy', name: 'Witch’s cauldron', x: -500, z: 520 },
  { id: 'st_bench_storm', station: 'workbench', name: 'Fletcher’s bench', x: 40, z: 640 },
];

/** Under-temple door that leads to the Titan's Vault, and where you arrive. */
export const VAULT = { door: { x: 0, z: 96 }, arrive: { x: 0, z: -70 }, exit: { x: 0, z: -84 }, floorRadius: 175, sixthAltar: { x: 0, z: 118 } };
