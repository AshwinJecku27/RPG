import type { EnemyAttack, EnemyDef } from './enemies';
import type { Appearance } from './appearances';

/** Named mechanics implemented in ai/BossBrain.ts. */
export type BossMechanic =
  | 'summon' | 'roots' | 'cursed_ground' | 'flood' | 'reverse_song' | 'lava_waves' | 'weak_back'
  | 'wall_charge' | 'wind_push' | 'lightning_field' | 'vanish' | 'titan_echo';

export interface BossPhase {
  /** enter this phase when HP fraction drops below `at` */
  at: number;
  name: string;
  line: string;
  attacks: EnemyAttack[];
  mechanics?: BossMechanic[];
  summon?: { enemy: string; count: number; every: number };
  speedMul?: number;
}

export interface BossDef extends Omit<EnemyDef, 'attacks'> {
  title: string;
  zone: string;
  /** arena centre (x, z); y comes from terrain unless `y` is set (underground arenas) */
  arena: [number, number];
  y?: number;
  arenaRadius: number;
  respawnMin: number;
  enrageSec: number;
  phases: BossPhase[];
  intro: string;
  /** story flag set when first defeated */
  flag: string;
  /** must have this flag (or key item) to summon/enter */
  requires?: string;
  scroll?: string;
  /** relights a flame */
  flame?: string;
  order: number;
}

const melee = (name: string, dmg: number, o: Partial<EnemyAttack> = {}): EnemyAttack => ({
  name, anim: 'attack1', dur: 1.1, hitAt: 0.55, range: 3.4, cooldown: 1.8, weight: 3,
  effects: [{ kind: 'melee', range: 3.8, arc: 90, damage: dmg, posture: 18 }], ...o,
});
const ground = (name: string, dmg: number, radius: number, o: Partial<EnemyAttack> & { at?: 'self' | 'target' | 'forward'; delay?: number; visual?: string; status?: string; statusDur?: number } = {}): EnemyAttack => ({
  name, anim: o.anim ?? 'slam', dur: o.dur ?? 1.8, hitAt: o.hitAt ?? 0.6, range: o.range ?? radius, cooldown: o.cooldown ?? 7, weight: o.weight ?? 1, telegraph: true, unparryable: true,
  effects: [{ kind: 'aoe', radius, damage: dmg, at: o.at ?? 'self', delay: o.delay, posture: 30, knock: 6, visual: (o.visual ?? 'earth') as never, status: o.status as never, statusDur: o.statusDur, offset: o.at === 'forward' ? radius : undefined }],
});
const bolt = (name: string, dmg: number, visual: string, o: Partial<EnemyAttack> & { count?: number; spread?: number; status?: string; statusDur?: number; aoe?: number } = {}): EnemyAttack => ({
  name, anim: 'cast', dur: 1.3, hitAt: 0.55, range: 40, minRange: 5, cooldown: o.cooldown ?? 4, weight: o.weight ?? 2, telegraph: o.telegraph,
  effects: [{ kind: 'projectile', speed: 28, range: 44, damage: dmg, radius: 0.7, visual: visual as never, count: o.count, spread: o.spread, status: o.status as never, statusDur: o.statusDur, aoe: o.aoe, dtype: 'magic' }],
});
const charge = (name: string, dmg: number, dist: number, o: Partial<EnemyAttack> = {}): EnemyAttack => ({
  name, anim: 'thrust', dur: 1.9, hitAt: 0.45, range: dist + 4, minRange: 5, cooldown: 8, weight: 1, lunge: dist, telegraph: true, unparryable: true,
  effects: [{ kind: 'melee', range: 3.4, arc: 90, damage: dmg, knock: 9, status: 'stun', statusDur: 1, posture: 40 }], ...o,
});
const L = (o: Partial<Appearance>): Appearance => ({
  skin: [0.7, 0.5, 0.36], hair: [0.15, 0.1, 0.07], eyes: [0.08, 0.06, 0.05], tunic: [0.4, 0.3, 0.2], tunicTrim: [0.6, 0.5, 0.3],
  belt: [0.3, 0.2, 0.12], boots: [0.3, 0.22, 0.14], hairStyle: 'short', build: 1, height: 1, weapon: 'none', offhand: 'none', helmet: 'none', ...o,
});

const B: BossDef[] = [
  {
    id: 'grove_mother', name: 'The Grove Mother', title: 'Corrupted Dryad of the Elder Olive', zone: 'olive_groves', order: 1,
    level: 15, hp: 5200, dmg: 18, speed: 3.6, radius: 1.4, posture: 700, aggro: 30, loot: 'boss_grove', gold: [150, 250],
    arena: [620, -176], arenaRadius: 34, respawnMin: 30, enrageSec: 360, flag: 'boss_grove', flame: 'flame_areon', scroll: 's_root_snare',
    intro: 'The oldest tree on Ithera remembers you. It does not forgive.',
    model: { kind: 'humanoid', look: L({ skin: [0.42, 0.5, 0.28], hair: [0.35, 0.62, 0.22], tunic: [0.3, 0.42, 0.18], tunicTrim: [0.62, 0.78, 0.3], hairStyle: 'long', weapon: 'staff', glowEyes: [0.75, 1, 0.35], build: 1.05 }), scale: 2.6 },
    phases: [
      { at: 1, name: 'Bark and Bramble', line: 'Little seed. You should have stayed in the sea.', attacks: [melee('Vine Whip', 1.1, { range: 6, effects: [{ kind: 'melee', range: 6.5, arc: 70, damage: 1.1, posture: 18 }] }), ground('Root Grab', 1.4, 3, { at: 'target', anim: 'cast', delay: 0.9, status: 'stun', statusDur: 1.4, range: 22 }), bolt('Thorn Spray', 0.7, 'bolt', { count: 5, spread: 50 })], mechanics: ['roots'] },
      { at: 0.55, name: 'The Grove Wakes', line: 'Children. Wake.', attacks: [melee('Vine Whip', 1.2, { range: 6, effects: [{ kind: 'melee', range: 6.5, arc: 90, damage: 1.2, posture: 18 }] }), ground('Root Grab', 1.5, 3.4, { at: 'target', anim: 'cast', delay: 0.8, status: 'stun', statusDur: 1.4, range: 22 }), ground('Bloom of Thorns', 1.8, 8, { cooldown: 12 })], summon: { enemy: 'sapling', count: 3, every: 22 }, mechanics: ['roots', 'summon'], speedMul: 1.1 },
    ],
  },
  {
    id: 'thanatos_herald', name: "Thanatos's Herald", title: 'General of the Restless Dead', zone: 'necropolis', order: 2,
    level: 25, hp: 9000, dmg: 26, speed: 4.0, radius: 1.1, posture: 900, aggro: 30, loot: 'boss_herald', gold: [250, 400],
    arena: [-528, 452], arenaRadius: 32, respawnMin: 35, enrageSec: 360, flag: 'boss_herald', flame: 'flame_lyssa', scroll: 's_grave_call',
    intro: 'He served Death faithfully. Now he serves something deeper.',
    model: { kind: 'humanoid', look: L({ skin: [0.82, 0.8, 0.72], tunic: [0.16, 0.14, 0.2], tunicTrim: [0.55, 0.35, 0.8], armor: [0.3, 0.27, 0.32], helmet: 'corinthian', crest: [0.45, 0.2, 0.7], weapon: 'greatsword', glowEyes: [0.7, 0.45, 1], hairStyle: 'bald', build: 1.2 }), scale: 2.2 },
    phases: [
      { at: 1, name: 'March of the Dead', line: 'Kneel. The dead have waited long enough.', attacks: [melee('Reaping Cut', 1.2, { anim: 'attack2', range: 4.5, effects: [{ kind: 'melee', range: 4.8, arc: 120, damage: 1.2, posture: 22 }] }), ground('Cursed Ground', 0.5, 4, { at: 'target', anim: 'cast', delay: 0.6, status: 'curse', statusDur: 6, visual: 'void', range: 25, cooldown: 9 }), melee('Overhead', 2.0, { anim: 'attack3', dur: 1.5, telegraph: true, cooldown: 6, weight: 1 })], summon: { enemy: 'summoned_skeleton', count: 2, every: 25 }, mechanics: ['summon', 'cursed_ground'] },
      { at: 0.5, name: 'Dark Lunge', line: 'Enough ceremony.', speedMul: 1.25, attacks: [charge('Dark Lunge', 1.8, 14, { cooldown: 5, weight: 2 }), melee('Reaping Combo', 0.8, { anim: 'attack2', dur: 0.8, cooldown: 1, range: 4.5, effects: [{ kind: 'melee', range: 4.8, arc: 120, damage: 0.8, posture: 15, hits: 3 }] }), ground('Grave Nova', 1.8, 9, { visual: 'void', cooldown: 14 })], summon: { enemy: 'summoned_skeleton', count: 3, every: 30 }, mechanics: ['summon', 'cursed_ground'] },
    ],
  },
  {
    id: 'drowned_siren', name: 'The Drowned Siren', title: 'Voice of the Sunken Temple', zone: 'sunken_temple', order: 3,
    level: 35, hp: 14000, dmg: 34, speed: 4.4, radius: 1.0, posture: 1000, aggro: 32, loot: 'boss_siren', gold: [400, 600], flying: true,
    arena: [-700, -700], arenaRadius: 32, respawnMin: 40, enrageSec: 420, flag: 'boss_siren', flame: 'flame_theonis', scroll: 's_magma_fist',
    intro: 'Her song drowned a city. Cover your ears; it will not help.',
    model: { kind: 'humanoid', look: L({ skin: [0.55, 0.78, 0.78], hair: [0.18, 0.55, 0.6], tunic: [0.12, 0.38, 0.45], tunicTrim: [0.95, 0.85, 0.5], hairStyle: 'long', weapon: 'orb', glowEyes: [0.5, 1, 1], build: 0.95 }), scale: 2.4 },
    phases: [
      { at: 1, name: 'Tidal Hymn', line: 'Come closer, sailor. The water is warm.', attacks: [bolt('Tide Bolts', 0.9, 'water', { count: 3, spread: 30 }), ground('Crashing Wave', 1.6, 6, { at: 'forward', anim: 'heavy', visual: 'water', range: 10 }), melee('Coral Claw', 1.2, { range: 3 })], mechanics: ['flood'] },
      { at: 0.6, name: 'Song of Reversal', line: 'Listen… listen… and forget which way is home.', attacks: [bolt('Tide Bolts', 1.0, 'water', { count: 5, spread: 45 }), ground('Whirlpool', 0.6, 7, { at: 'target', anim: 'channel', delay: 1, visual: 'water', range: 25, cooldown: 10 }), ground('Crashing Wave', 1.7, 6, { at: 'forward', anim: 'heavy', visual: 'water', range: 10 })], mechanics: ['flood', 'reverse_song'] },
      { at: 0.25, name: 'Drowning Deep', line: 'Then sink with me!', speedMul: 1.2, attacks: [bolt('Tide Storm', 1.1, 'water', { count: 7, spread: 70, cooldown: 3 }), ground('Maelstrom', 2.2, 10, { visual: 'water', cooldown: 12 })], mechanics: ['flood', 'reverse_song'] },
    ],
  },
  {
    id: 'pyrrhos', name: 'Pyrrhos, the Ember Colossus', title: 'Heart of the Caldera', zone: 'ember_caldera', order: 4,
    level: 50, hp: 26000, dmg: 46, speed: 2.8, radius: 2.4, posture: 1600, aggro: 36, loot: 'boss_pyrrhos', gold: [600, 900], immune: ['bleed', 'poison', 'burn'],
    arena: [640, 560], arenaRadius: 46, respawnMin: 45, enrageSec: 480, flag: 'boss_pyrrhos', flame: 'flame_kharon', scroll: 's_bull_rush',
    intro: 'A mountain that learned to hate. Its back still cracks where the gods struck it.',
    model: { kind: 'beast', beast: 'golem', color: [0.18, 0.12, 0.1], accent: [1, 0.45, 0.1], scale: 4.2, glow: [1, 0.55, 0.15] },
    phases: [
      { at: 1, name: 'Molten Wrath', line: 'BURN.', attacks: [melee('Magma Fist', 1.3, { anim: 'attack2', dur: 1.6, range: 7, effects: [{ kind: 'melee', range: 8, arc: 100, damage: 1.3, posture: 30, knock: 6, status: 'burn', statusDur: 4, dtype: 'fire' }] }), ground('Eruption', 1.6, 4, { at: 'target', anim: 'channel', delay: 1.1, visual: 'fire', status: 'burn', statusDur: 4, range: 30, cooldown: 6 }), ground('Quake', 1.8, 10, { visual: 'fire', cooldown: 12 })], mechanics: ['weak_back', 'lava_waves'] },
      { at: 0.5, name: 'Cracked Core', line: 'THE MOUNTAIN… BLEEDS…', speedMul: 1.2, attacks: [melee('Magma Fist', 1.4, { anim: 'attack2', dur: 1.4, range: 7, effects: [{ kind: 'melee', range: 8, arc: 120, damage: 1.4, posture: 30, knock: 6, status: 'burn', statusDur: 4, dtype: 'fire' }] }), bolt('Lava Spit', 1.2, 'fire', { count: 3, spread: 40, aoe: 3 }), ground('Supernova Quake', 2.4, 14, { visual: 'fire', cooldown: 15, dur: 2.4 })], mechanics: ['weak_back', 'lava_waves'] },
    ],
  },
  {
    id: 'minotaur_king', name: 'The Minotaur King', title: 'Lord of the Labyrinth', zone: 'labyrinth', order: 5,
    level: 60, hp: 34000, dmg: 56, speed: 4.6, radius: 1.6, posture: 1800, aggro: 34, loot: 'boss_minotaur', gold: [800, 1200],
    arena: [-760, -60], arenaRadius: 22, respawnMin: 45, enrageSec: 480, flag: 'boss_minotaur', flame: 'flame_astraia', scroll: 's_tempest',
    intro: 'He was sealed in the maze for so long the maze became his body.',
    model: { kind: 'beast', beast: 'bull', color: [0.36, 0.22, 0.16], accent: [0.95, 0.85, 0.55], scale: 2.6 },
    phases: [
      { at: 1, name: 'Horns Lowered', line: '*The King paws the ground.*', attacks: [melee('Axe Sweep', 1.3, { anim: 'attack2', dur: 1.3, range: 5, effects: [{ kind: 'melee', range: 5.5, arc: 140, damage: 1.3, posture: 25 }] }), charge('Wall-breaker Charge', 2.2, 18, { cooldown: 7 }), ground('Stomp', 1.6, 7)], mechanics: ['wall_charge'] },
      { at: 0.6, name: 'Bull Rage', line: '*Bronze rings echo through the maze.*', speedMul: 1.2, attacks: [melee('Axe Combo', 0.9, { anim: 'attack2', dur: 0.9, range: 5, cooldown: 1, effects: [{ kind: 'melee', range: 5.5, arc: 140, damage: 0.9, posture: 20, hits: 2 }] }), charge('Wall-breaker Charge', 2.4, 20, { cooldown: 5, weight: 2 }), ground('Earthsplitter', 2, 4, { at: 'forward', anim: 'heavy', range: 10 })], mechanics: ['wall_charge'] },
      { at: 0.25, name: 'The Maze Shifts', line: '*The walls themselves begin to move.*', speedMul: 1.35, attacks: [charge('Endless Charge', 2.4, 22, { cooldown: 3.5, weight: 3 }), ground('Stomp', 1.8, 8, { cooldown: 6 })], mechanics: ['wall_charge'] },
    ],
  },
  {
    id: 'aetheros', name: 'Aetheros, the Storm Harpy Queen', title: 'Sovereign of Stormspire', zone: 'stormspire', order: 6,
    level: 75, hp: 46000, dmg: 68, speed: 6, radius: 1.3, posture: 2000, aggro: 40, loot: 'boss_aetheros', gold: [1000, 1500], flying: true,
    arena: [0, 840], arenaRadius: 30, respawnMin: 50, enrageSec: 540, flag: 'boss_aetheros', flame: 'flame_final', scroll: 's_titan_grip',
    intro: 'She owns the sky above the island, and the lightning inside it.',
    model: { kind: 'humanoid', look: L({ skin: [0.72, 0.68, 0.82], hair: [0.82, 0.88, 1], tunic: [0.25, 0.32, 0.6], tunicTrim: [0.85, 0.9, 1], armor: [0.55, 0.6, 0.8], hairStyle: 'long', weapon: 'spear', glowEyes: [0.7, 0.9, 1] }), scale: 2.4 },
    phases: [
      { at: 1, name: 'Gale', line: 'You climbed all this way to fall.', attacks: [bolt('Feather Storm', 0.8, 'knife', { count: 7, spread: 60 }), ground('Lightning Strike', 1.6, 3.5, { at: 'target', anim: 'channel', delay: 0.9, visual: 'storm', range: 40, cooldown: 3, weight: 2 }), charge('Dive', 1.8, 16)], mechanics: ['wind_push'] },
      { at: 0.6, name: 'Thunderhead', line: 'Kneel to the storm!', speedMul: 1.15, attacks: [ground('Chain Lightning Field', 1.2, 5, { at: 'target', anim: 'channel', delay: 0.8, visual: 'storm', range: 40, cooldown: 2.5, weight: 3 }), bolt('Feather Storm', 0.9, 'knife', { count: 9, spread: 90 }), charge('Dive', 2.0, 18)], mechanics: ['wind_push', 'lightning_field'] },
      { at: 0.3, name: 'Eye of the Storm', line: 'I AM the storm.', speedMul: 1.3, attacks: [ground('Thunder Nova', 2.6, 12, { visual: 'storm', cooldown: 10, dur: 2.2 }), ground('Lightning Strike', 1.7, 4, { at: 'target', anim: 'channel', delay: 0.7, visual: 'storm', range: 40, cooldown: 2, weight: 3 })], mechanics: ['wind_push', 'lightning_field'] },
    ],
  },
  {
    id: 'kronaxis', name: 'Kronaxis, the Sealed Titan', title: 'What Sleeps Beneath Ithera', zone: 'titans_vault', order: 7,
    level: 90, hp: 90000, dmg: 82, speed: 3.4, radius: 3.2, posture: 3200, aggro: 60, loot: 'boss_kronaxis', gold: [2500, 4000], immune: ['stun', 'freeze'],
    arena: [0, 0], y: -160, arenaRadius: 48, respawnMin: 60, enrageSec: 720, flag: 'boss_kronaxis', requires: 'vault_open',
    intro: 'Five flames held it. You lit them again, and still it woke.',
    model: { kind: 'humanoid', look: L({ skin: [0.42, 0.33, 0.26], hair: [1, 0.65, 0.25], tunic: [0.3, 0.2, 0.12], tunicTrim: [1, 0.7, 0.3], armor: [0.5, 0.36, 0.2], helmet: 'corinthian', crest: [1, 0.55, 0.15], weapon: 'greatsword', glowEyes: [1, 0.75, 0.3], hairStyle: 'long', build: 1.3, material: 'marble' }), scale: 5.2 },
    phases: [
      { at: 1, name: 'The Seal Cracks', line: 'GODS. I REMEMBER YOUR SMELL.', attacks: [melee('Titan Sweep', 1.2, { anim: 'heavy', dur: 1.8, range: 10, telegraph: true, effects: [{ kind: 'melee', range: 11, arc: 160, damage: 1.2, posture: 30, knock: 8 }] }), ground('Root of the World', 1.4, 3.5, { at: 'target', anim: 'cast', delay: 0.9, status: 'stun', statusDur: 1.2, range: 40, cooldown: 6 }), bolt('Herald Bolts', 1.0, 'void', { count: 5, spread: 60 })], summon: { enemy: 'titan_spawn', count: 2, every: 40 }, mechanics: ['titan_echo', 'summon', 'roots'] },
      { at: 0.75, name: 'Tide and Flame', line: 'THE SEA AND THE FIRE WERE MINE FIRST.', attacks: [ground('Lava Wave', 1.6, 12, { visual: 'fire', cooldown: 10 }), ground('Tidal Crash', 1.6, 8, { at: 'forward', anim: 'heavy', visual: 'water', range: 14 }), melee('Titan Sweep', 1.3, { anim: 'heavy', dur: 1.8, range: 10, telegraph: true, effects: [{ kind: 'melee', range: 11, arc: 160, damage: 1.3, posture: 30, knock: 8 }] })], mechanics: ['titan_echo', 'flood', 'lava_waves', 'reverse_song'] },
      { at: 0.5, name: 'The Maze and the Storm', line: 'RUN. I WILL BREAK EVERY WALL YOU HIDE BEHIND.', speedMul: 1.2, attacks: [charge('Titan Charge', 2.2, 26, { cooldown: 7 }), ground('Lightning of Aetheros', 1.6, 4, { at: 'target', anim: 'channel', delay: 0.8, visual: 'storm', range: 50, cooldown: 2.2, weight: 3 })], mechanics: ['titan_echo', 'wind_push', 'lightning_field'] },
      { at: 0.2, name: 'Unbound', line: 'NO MORE SEALS.', speedMul: 1.35, attacks: [ground('World Breaker', 2.8, 18, { visual: 'earth', cooldown: 12, dur: 2.6 }), charge('Titan Charge', 2.4, 26, { cooldown: 5 }), bolt('Starfall of the Gods', 1.2, 'star', { count: 9, spread: 120, cooldown: 4, aoe: 3 })], summon: { enemy: 'chained_shade', count: 2, every: 30 }, mechanics: ['titan_echo', 'summon', 'lightning_field', 'lava_waves'] },
    ],
  },
  {
    id: 'forgotten_sixth', name: 'The Forgotten Sixth', title: 'The God Erased from History', zone: 'titans_vault', order: 8,
    level: 100, hp: 130000, dmg: 96, speed: 5.4, radius: 1.2, posture: 4000, aggro: 60, loot: 'boss_sixth', gold: [5000, 8000], immune: ['stun', 'freeze', 'taunt'],
    arena: [0, 150], y: -160, arenaRadius: 32, respawnMin: 60, enrageSec: 720, flag: 'boss_sixth', requires: 'erased_all',
    intro: 'There were six. The other five carved out its name. It remembers every chisel stroke.',
    model: { kind: 'humanoid', look: L({ skin: [0.92, 0.92, 0.96], hair: [0.98, 0.98, 1], tunic: [0.9, 0.9, 0.95], tunicTrim: [0.7, 0.7, 0.8], hairStyle: 'long', weapon: 'sword', offhand: 'astrolabe', glowEyes: [0.2, 0.2, 0.25], material: 'marble', build: 1.0 }), scale: 2.2 },
    phases: [
      { at: 1, name: 'Unwritten', line: '…', attacks: [melee('Erasure', 1.2, { dur: 0.8, cooldown: 1, range: 4 }), bolt('Blank Stars', 1.0, 'holy', { count: 6, spread: 360, cooldown: 3 }), charge('Unseen Step', 1.6, 14, { cooldown: 5 })], mechanics: ['vanish'] },
      { at: 0.6, name: 'All Six Names', line: 'You know their names. Now learn mine.', speedMul: 1.2, attacks: [ground('Five Flames Inverted', 2.0, 6, { at: 'target', anim: 'channel', delay: 0.8, visual: 'holy', range: 40, cooldown: 2.5, weight: 3 }), melee('Erasure', 1.3, { dur: 0.7, cooldown: 0.8, range: 4, effects: [{ kind: 'melee', range: 4.4, arc: 100, damage: 1.3, posture: 25, hits: 2 }] })], mechanics: ['vanish', 'titan_echo', 'reverse_song'] },
      { at: 0.25, name: 'History Ends', line: 'Then let there be nothing.', speedMul: 1.35, attacks: [ground('The Blank Page', 3, 16, { visual: 'holy', cooldown: 11, dur: 2.6 }), bolt('Blank Stars', 1.2, 'holy', { count: 10, spread: 360, cooldown: 2.5 }), charge('Unseen Step', 1.8, 16, { cooldown: 3 })], mechanics: ['vanish', 'lightning_field', 'wind_push'] },
    ],
  },
];

export const BOSSES: Record<string, BossDef> = Object.fromEntries(B.map((b) => [b.id, b]));
export const BOSS_LIST = B;
