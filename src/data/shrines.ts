/** Fast-travel shrines: one per zone (must be discovered and activated). Safe radius protects from PvP. */
export interface ShrineDef { id: string; name: string; zone: string; x: number; z: number; safeRadius: number }

export const SHRINES: ShrineDef[] = [
  { id: 'sh_agora', name: 'Agora Hearth', zone: 'agora', x: 8, z: -8, safeRadius: 12 },
  { id: 'sh_shore', name: 'Wreck Bonfire', zone: 'shipwreck_shore', x: 29, z: -492, safeRadius: 12 },
  { id: 'sh_five', name: 'Shrine of Five Flames', zone: 'shipwreck_shore', x: 61, z: -320, safeRadius: 16 },
  { id: 'sh_groves', name: 'Grove Altar', zone: 'olive_groves', x: 240, z: -75, safeRadius: 12 },
  { id: 'sh_necro', name: 'Gate of Whispers', zone: 'necropolis', x: -210, z: 190, safeRadius: 12 },
  { id: 'sh_sunken', name: 'Tidewatch Shrine', zone: 'sunken_temple', x: -260, z: -280, safeRadius: 12 },
  { id: 'sh_caldera', name: 'Ashen Steps', zone: 'ember_caldera', x: 235, z: 210, safeRadius: 12 },
  { id: 'sh_maze', name: 'Maze Gate', zone: 'labyrinth', x: -310, z: -30, safeRadius: 12 },
  { id: 'sh_storm', name: 'Windward Shrine', zone: 'stormspire', x: 10, z: 320, safeRadius: 12 },
];

/** World events that pull everyone together. The authority rolls them; they show on every map. */
export interface WorldEventDef { id: string; name: string; desc: string; zone: string; x: number; z: number; enemies: [string, number][]; duration: number; weight: number; minLevel: number; reward: { xp: number; gold: number; loot: string } }
export const WORLD_EVENTS: WorldEventDef[] = [
  { id: 'ev_raid', name: 'Bandit raid on the Agora gate', desc: 'Lykos’ bandits are storming the southern gate.', zone: 'agora', x: 0, z: -88, enemies: [['bandit_cutthroat', 4], ['bandit_archer', 3], ['bandit_captain', 1]], duration: 360, weight: 3, minLevel: 6, reward: { xp: 900, gold: 120, loot: 'chest_rare' } },
  { id: 'ev_elite_wolf', name: 'The Pale Alpha roams', desc: 'A huge wolf pack hunts in the Olive Groves.', zone: 'olive_groves', x: 350, z: -130, enemies: [['grove_wolf', 5], ['cloud_wolf', 1]], duration: 420, weight: 2, minLevel: 8, reward: { xp: 1400, gold: 100, loot: 'chest_rare' } },
  { id: 'ev_tremor', name: 'Titan tremor', desc: 'The ground split near the Necropolis. Something climbed out.', zone: 'necropolis', x: -250, z: 280, enemies: [['titan_spawn', 1], ['skeleton_hoplite', 3]], duration: 420, weight: 2, minLevel: 18, reward: { xp: 4000, gold: 300, loot: 'chest_rare' } },
  { id: 'ev_cult', name: 'Cinder ritual', desc: 'Cultists are feeding the Caldera.', zone: 'ember_caldera', x: 280, z: 235, enemies: [['fire_cultist', 4], ['caldera_brute', 1]], duration: 420, weight: 1, minLevel: 35, reward: { xp: 9000, gold: 600, loot: 'chest_rare' } },
];

/** The five sacred flames (relit by defeating the first six guardians). */
export const FLAMES = [
  { id: 'flame_areon', god: 'areon', boss: 'grove_mother' },
  { id: 'flame_lyssa', god: 'lyssa', boss: 'thanatos_herald' },
  { id: 'flame_theonis', god: 'theonis', boss: 'drowned_siren' },
  { id: 'flame_kharon', god: 'kharon_vel', boss: 'pyrrhos' },
  { id: 'flame_astraia', god: 'astraia', boss: 'minotaur_king' },
];
