/**
 * Enemy spawn tables per zone. Camps are scattered deterministically (seeded) inside the zone, away from
 * roads, water and steep slopes, so every client builds the same enemy list with the same ids.
 */
export interface SpawnGroup { enemies: [string, number][]; camps: number; spread: number; respawn: number; minDist?: number; maxDist?: number; night?: boolean; rare?: number }
export interface ZoneSpawns { zone: string; seed: number; groups: SpawnGroup[] }

export const SPAWNS: ZoneSpawns[] = [
  { zone: 'shipwreck_shore', seed: 11, groups: [
    { enemies: [['driftwood_husk', 2]], camps: 7, spread: 6, respawn: 60, maxDist: 220 },
    { enemies: [['shore_crab', 2]], camps: 5, spread: 5, respawn: 60 },
    { enemies: [['drowned_sailor', 1], ['driftwood_husk', 1]], camps: 4, spread: 6, respawn: 90, minDist: 120 },
    { enemies: [['island_goat', 2]], camps: 3, spread: 8, respawn: 120, minDist: 140 },
  ] },
  { zone: 'olive_groves', seed: 21, groups: [
    { enemies: [['grove_wolf', 3]], camps: 6, spread: 8, respawn: 90 },
    { enemies: [['bandit_cutthroat', 2], ['bandit_archer', 1]], camps: 6, spread: 7, respawn: 120 },
    { enemies: [['dryad_thrall', 2]], camps: 4, spread: 6, respawn: 120, maxDist: 160 },
    { enemies: [['wild_boar', 1]], camps: 5, spread: 6, respawn: 150 },
    { enemies: [['grove_fox', 1]], camps: 4, spread: 4, respawn: 150 },
    { enemies: [['island_goat', 2]], camps: 3, spread: 8, respawn: 150 },
    { enemies: [['bandit_captain', 1], ['bandit_cutthroat', 2]], camps: 1, spread: 6, respawn: 600, minDist: 120 },
  ] },
  { zone: 'necropolis', seed: 31, groups: [
    { enemies: [['skeleton_hoplite', 2], ['skeleton_archer', 1]], camps: 8, spread: 7, respawn: 120 },
    { enemies: [['restless_shade', 2]], camps: 5, spread: 6, respawn: 120 },
    { enemies: [['grave_hound', 2]], camps: 4, spread: 7, respawn: 120 },
    { enemies: [['night_owl', 1]], camps: 3, spread: 4, respawn: 300, night: true },
    { enemies: [['crypt_warden', 1], ['skeleton_hoplite', 2]], camps: 1, spread: 6, respawn: 600, minDist: 80 },
  ] },
  { zone: 'sunken_temple', seed: 41, groups: [
    { enemies: [['drowned_priest', 1], ['merfolk_raider', 2]], camps: 7, spread: 7, respawn: 120 },
    { enemies: [['sea_serpent', 1]], camps: 5, spread: 5, respawn: 150 },
    { enemies: [['shore_crab', 3]], camps: 3, spread: 5, respawn: 90 },
    { enemies: [['tide_crab', 1]], camps: 1, spread: 4, respawn: 600, minDist: 60 },
  ] },
  { zone: 'ember_caldera', seed: 51, groups: [
    { enemies: [['magma_imp', 3]], camps: 6, spread: 7, respawn: 120, minDist: 70 },
    { enemies: [['fire_cultist', 2], ['magma_imp', 1]], camps: 5, spread: 6, respawn: 150, minDist: 70 },
    { enemies: [['obsidian_golem', 1]], camps: 4, spread: 4, respawn: 180, minDist: 70 },
    { enemies: [['ember_salamander', 1]], camps: 4, spread: 4, respawn: 180, minDist: 70 },
    { enemies: [['wild_boar', 2]], camps: 2, spread: 6, respawn: 150, minDist: 200 },
    { enemies: [['caldera_brute', 1], ['fire_cultist', 1]], camps: 1, spread: 6, respawn: 600, minDist: 90 },
  ] },
  { zone: 'labyrinth', seed: 61, groups: [
    { enemies: [['maze_stalker', 2]], camps: 5, spread: 5, respawn: 120, maxDist: 75 },
    { enemies: [['bronze_automaton', 1], ['cursed_hero', 1]], camps: 5, spread: 5, respawn: 150, maxDist: 75 },
    { enemies: [['cursed_hero', 2]], camps: 4, spread: 6, respawn: 150, minDist: 80 },
    { enemies: [['labyrinth_minotaur', 1]], camps: 1, spread: 3, respawn: 600, minDist: 80 },
  ] },
  { zone: 'stormspire', seed: 71, groups: [
    { enemies: [['storm_harpy', 2]], camps: 6, spread: 8, respawn: 150 },
    { enemies: [['cloud_wolf', 3]], camps: 5, spread: 8, respawn: 150 },
    { enemies: [['sky_knight', 2]], camps: 5, spread: 6, respawn: 150 },
    { enemies: [['storm_eagle', 1]], camps: 3, spread: 4, respawn: 300 },
    { enemies: [['silver_stag', 1]], camps: 1, spread: 4, respawn: 900, minDist: 150, rare: 0.5 },
    { enemies: [['tempest_elemental', 1]], camps: 1, spread: 4, respawn: 600, minDist: 60 },
  ] },
];

/** Fixed spawns (secret animals, vault guards). Coordinates are world x, z; y follows the ground unless set. */
export const FIXED_SPAWNS: { id: string; enemy: string; x: number; z: number; y?: number; respawn: number; requires?: string }[] = [
  { id: 'fx_nemean', enemy: 'nemean_cub', x: -910, z: 330, respawn: 1800 },
  { id: 'fx_pegasus', enemy: 'pegasus_foal', x: 30, z: 905, respawn: 1800, requires: 'pegasus_quest' },
  { id: 'fx_vault_1', enemy: 'titan_spawn', x: -22, z: -30, y: -160, respawn: 300 },
  { id: 'fx_vault_2', enemy: 'chained_shade', x: 24, z: -28, y: -160, respawn: 300 },
  { id: 'fx_vault_3', enemy: 'titan_spawn', x: 30, z: 70, y: -160, respawn: 300 },
];
