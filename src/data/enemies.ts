import type { Effect, StatusId } from './types';
import type { RGB } from './zones';
import type { Appearance } from './appearances';

export type BeastKind = 'wolf' | 'boar' | 'goat' | 'fox' | 'stag' | 'owl' | 'eagle' | 'serpent' | 'salamander' | 'crab' | 'golem' | 'lion' | 'pegasus' | 'imp' | 'spider' | 'sapling' | 'elemental' | 'bull';

export interface EnemyAttack {
  name: string;
  anim: 'attack1' | 'attack2' | 'attack3' | 'heavy' | 'thrust' | 'cast' | 'shoot' | 'throw' | 'slam' | 'channel';
  dur: number;
  hitAt: number;
  /** use when target is within this range (m) */
  range: number;
  minRange?: number;
  cooldown: number;
  weight: number;
  effects: Effect[];
  /** show a red ground telegraph / flash during windup */
  telegraph?: boolean;
  /** cannot be parried (grabs, AoEs) */
  unparryable?: boolean;
  /** forward step during the swing */
  lunge?: number;
}

export type EnemyModel =
  | { kind: 'humanoid'; look: Appearance; scale?: number }
  | { kind: 'beast'; beast: BeastKind; color: RGB; accent?: RGB; scale: number; glow?: RGB };

export interface EnemyDef {
  id: string;
  name: string;
  level: number;
  hp: number;
  dmg: number;
  speed: number;
  radius: number;
  posture: number;
  aggro: number;
  model: EnemyModel;
  attacks: EnemyAttack[];
  loot: string;
  gold: [number, number];
  elite?: boolean;
  /** animals: only fight back once hit */
  passive?: boolean;
  /** tameable → pet def id */
  tame?: string;
  flying?: boolean;
  nightOnly?: boolean;
  immune?: StatusId[];
  xpMult?: number;
  /** keep distance (archers, casters) */
  kite?: number;
}

const L = (o: Partial<Appearance>): Appearance => ({
  skin: [0.7, 0.5, 0.36], hair: [0.15, 0.1, 0.07], eyes: [0.08, 0.06, 0.05], tunic: [0.4, 0.3, 0.2], tunicTrim: [0.6, 0.5, 0.3],
  belt: [0.3, 0.2, 0.12], boots: [0.3, 0.22, 0.14], hairStyle: 'short', build: 1, height: 1, weapon: 'sword', offhand: 'none', helmet: 'none', ...o,
});
const swing = (dmg = 1, o: Partial<EnemyAttack> = {}): EnemyAttack => ({ name: 'Swing', anim: 'attack1', dur: 1.0, hitAt: 0.55, range: 2.6, cooldown: 1.6, weight: 3, effects: [{ kind: 'melee', range: 2.6, arc: 70, damage: dmg, posture: 12 }], ...o });
const heavy = (dmg = 1.8, o: Partial<EnemyAttack> = {}): EnemyAttack => ({ name: 'Heavy blow', anim: 'heavy', dur: 1.5, hitAt: 0.6, range: 2.8, cooldown: 5, weight: 1, telegraph: true, effects: [{ kind: 'melee', range: 3, arc: 100, damage: dmg, posture: 30, knock: 4 }], ...o });
const bite = (dmg = 1, o: Partial<EnemyAttack> = {}): EnemyAttack => ({ name: 'Bite', anim: 'attack1', dur: 0.8, hitAt: 0.5, range: 2.2, cooldown: 1.3, weight: 3, lunge: 1.2, effects: [{ kind: 'melee', range: 2.2, arc: 60, damage: dmg, posture: 10 }], ...o });
const shot = (dmg = 1, o: Partial<EnemyAttack> = {}, vis: 'arrow' | 'bolt' | 'fire' | 'ice' | 'storm' | 'void' | 'water' | 'knife' = 'arrow'): EnemyAttack => ({
  name: 'Shot', anim: vis === 'arrow' ? 'shoot' : vis === 'knife' ? 'throw' : 'cast', dur: 1.2, hitAt: 0.6, range: 28, minRange: 4, cooldown: 2.4, weight: 3,
  effects: [{ kind: 'projectile', speed: vis === 'arrow' ? 40 : 24, range: 36, damage: dmg, radius: 0.45, visual: vis, gravity: vis === 'arrow' ? 3 : 0, dtype: vis === 'arrow' || vis === 'knife' ? 'physical' : vis === 'fire' ? 'fire' : vis === 'ice' ? 'frost' : vis === 'storm' ? 'storm' : vis === 'void' ? 'void' : 'magic' }], ...o,
});
const slam = (dmg = 1.6, radius = 4, o: Partial<EnemyAttack> = {}, visual: 'earth' | 'fire' | 'water' | 'storm' | 'void' | 'ice' = 'earth'): EnemyAttack => ({
  name: 'Slam', anim: 'slam', dur: 1.6, hitAt: 0.62, range: radius * 0.8, cooldown: 6, weight: 1, telegraph: true, unparryable: true,
  effects: [{ kind: 'aoe', radius, damage: dmg, at: 'self', posture: 30, knock: 5, visual }], ...o,
});

const E: EnemyDef[] = [
  // ------------------------------------------------ Shipwreck Shore
  { id: 'driftwood_husk', name: 'Driftwood Husk', level: 1, hp: 34, dmg: 5, speed: 2.6, radius: 0.45, posture: 40, aggro: 12, loot: 'husk', gold: [0, 2],
    model: { kind: 'humanoid', look: L({ skin: [0.36, 0.27, 0.2], hair: [0.18, 0.3, 0.2], tunic: [0.3, 0.24, 0.18], tunicTrim: [0.22, 0.34, 0.24], belt: [0.2, 0.3, 0.22], hairStyle: 'long', weapon: 'none', glowEyes: [0.4, 1.0, 0.85], material: 'driftwood', build: 0.95 }) },
    attacks: [swing(1, { name: 'Claw', dur: 1.2, hitAt: 0.6 })] },
  { id: 'shore_crab', name: 'Shore Crab', level: 2, hp: 40, dmg: 6, speed: 3.2, radius: 0.6, posture: 50, aggro: 9, loot: 'crab', gold: [0, 3],
    model: { kind: 'beast', beast: 'crab', color: [0.85, 0.35, 0.22], accent: [0.95, 0.85, 0.7], scale: 0.9 }, attacks: [bite(1, { name: 'Pinch' })] },
  { id: 'drowned_sailor', name: 'Drowned Sailor', level: 4, hp: 70, dmg: 8, speed: 3.0, radius: 0.45, posture: 60, aggro: 16, loot: 'sailor', gold: [2, 6],
    model: { kind: 'humanoid', look: L({ skin: [0.45, 0.6, 0.55], tunic: [0.2, 0.3, 0.38], tunicTrim: [0.5, 0.55, 0.5], weapon: 'oar', glowEyes: [0.5, 0.9, 1], hairStyle: 'long', hair: [0.2, 0.35, 0.3] }) },
    attacks: [swing(1), heavy(1.7)] },
  { id: 'island_goat', name: 'Island Goat', level: 3, hp: 45, dmg: 5, speed: 5.5, radius: 0.5, posture: 40, aggro: 0, loot: 'animal', gold: [0, 0], passive: true, tame: 'pet_goat',
    model: { kind: 'beast', beast: 'goat', color: [0.92, 0.9, 0.85], accent: [0.45, 0.38, 0.3], scale: 0.85 }, attacks: [bite(1, { name: 'Headbutt', effects: [{ kind: 'melee', range: 2.2, arc: 60, damage: 1, knock: 5, posture: 15 }] })] },

  // ------------------------------------------------ Olive Groves
  { id: 'grove_wolf', name: 'Grove Wolf', level: 6, hp: 90, dmg: 9, speed: 6.4, radius: 0.55, posture: 60, aggro: 20, loot: 'beast', gold: [0, 4],
    model: { kind: 'beast', beast: 'wolf', color: [0.5, 0.42, 0.34], accent: [0.85, 0.8, 0.72], scale: 1 }, attacks: [bite(1), bite(1.6, { name: 'Pounce', range: 6, minRange: 3, lunge: 4, cooldown: 5, weight: 1, telegraph: true })] },
  { id: 'wild_boar', name: 'Wild Boar', level: 7, hp: 130, dmg: 10, speed: 5.2, radius: 0.7, posture: 90, aggro: 0, loot: 'beast', gold: [0, 4], passive: true, tame: 'pet_boar',
    model: { kind: 'beast', beast: 'boar', color: [0.38, 0.28, 0.22], accent: [0.92, 0.88, 0.75], scale: 1.05 },
    attacks: [bite(1, { name: 'Gore' }), { name: 'Charge', anim: 'thrust', dur: 1.4, hitAt: 0.45, range: 10, minRange: 4, cooldown: 6, weight: 1, lunge: 8, telegraph: true, effects: [{ kind: 'melee', range: 2.4, arc: 70, damage: 1.8, status: 'stun', statusDur: 0.8, knock: 6, posture: 30 }] }] },
  { id: 'grove_fox', name: 'Grove Fox', level: 5, hp: 50, dmg: 5, speed: 7, radius: 0.4, posture: 30, aggro: 0, loot: 'animal', gold: [0, 0], passive: true, tame: 'pet_fox',
    model: { kind: 'beast', beast: 'fox', color: [0.9, 0.5, 0.2], accent: [0.98, 0.95, 0.9], scale: 0.7 }, attacks: [bite(1)] },
  { id: 'bandit_cutthroat', name: 'Bandit Cutthroat', level: 8, hp: 120, dmg: 11, speed: 4.6, radius: 0.45, posture: 80, aggro: 22, loot: 'bandit', gold: [4, 12],
    model: { kind: 'humanoid', look: L({ tunic: [0.5, 0.18, 0.15], tunicTrim: [0.2, 0.15, 0.1], helmet: 'hood', weapon: 'daggers', skin: [0.75, 0.55, 0.42] }) },
    attacks: [swing(0.8, { name: 'Slash', dur: 0.7, cooldown: 1 }), swing(1.4, { name: 'Lunge', anim: 'thrust', range: 4, lunge: 2.5, cooldown: 4, weight: 1, telegraph: true, effects: [{ kind: 'melee', range: 2.4, arc: 50, damage: 1.4, status: 'bleed', statusDur: 4, posture: 14 }] })] },
  { id: 'bandit_archer', name: 'Bandit Archer', level: 9, hp: 95, dmg: 10, speed: 4.4, radius: 0.45, posture: 60, aggro: 30, loot: 'bandit', gold: [4, 12], kite: 14,
    model: { kind: 'humanoid', look: L({ tunic: [0.42, 0.35, 0.18], tunicTrim: [0.5, 0.18, 0.15], helmet: 'hood', weapon: 'bow', offhand: 'quiver' }) },
    attacks: [shot(1), swing(0.7, { name: 'Kick', range: 2, weight: 1 })] },
  { id: 'dryad_thrall', name: 'Dryad Thrall', level: 11, hp: 150, dmg: 12, speed: 3.6, radius: 0.5, posture: 90, aggro: 18, loot: 'dryad', gold: [3, 8],
    model: { kind: 'humanoid', look: L({ skin: [0.45, 0.55, 0.3], hair: [0.3, 0.6, 0.25], tunic: [0.32, 0.45, 0.2], tunicTrim: [0.6, 0.75, 0.3], hairStyle: 'long', weapon: 'staff', glowEyes: [0.7, 1, 0.4] }) },
    attacks: [shot(1, { name: 'Thorn' }, 'bolt'), { name: 'Root Grasp', anim: 'cast', dur: 1.6, hitAt: 0.6, range: 12, cooldown: 7, weight: 1, telegraph: true, unparryable: true, effects: [{ kind: 'aoe', radius: 2.5, damage: 1.2, at: 'target', delay: 0.8, status: 'stun', statusDur: 1.2, visual: 'earth' }] }] },
  { id: 'bandit_captain', name: 'Bandit Captain Lykos', level: 14, hp: 600, dmg: 15, speed: 4.6, radius: 0.5, posture: 200, aggro: 24, loot: 'elite_bandit', gold: [30, 60], elite: true, xpMult: 4,
    model: { kind: 'humanoid', look: L({ tunic: [0.55, 0.15, 0.12], tunicTrim: [0.85, 0.7, 0.3], armor: [0.5, 0.4, 0.3], helmet: 'corinthian', crest: [0.15, 0.1, 0.08], weapon: 'greatsword', build: 1.15, height: 1.1 }), scale: 1.1 },
    attacks: [swing(1.1, { dur: 1.1 }), heavy(2.2), slam(1.6, 4.5), { name: 'Rally', anim: 'channel', dur: 1.2, hitAt: 0.5, range: 30, cooldown: 18, weight: 1, effects: [{ kind: 'buff', status: 'empower', duration: 8, magnitude: 25, target: 'self' }] }] },

  // ------------------------------------------------ Necropolis
  { id: 'skeleton_hoplite', name: 'Skeleton Hoplite', level: 17, hp: 210, dmg: 15, speed: 3.8, radius: 0.45, posture: 120, aggro: 20, loot: 'undead', gold: [3, 10],
    model: { kind: 'humanoid', look: L({ skin: [0.88, 0.85, 0.75], tunic: [0.3, 0.28, 0.3], tunicTrim: [0.5, 0.45, 0.35], armor: [0.45, 0.4, 0.32], helmet: 'corinthian', crest: [0.3, 0.25, 0.25], weapon: 'spear', offhand: 'shield', glowEyes: [0.6, 0.5, 1], hairStyle: 'bald', build: 0.9 }) },
    attacks: [swing(1, { anim: 'thrust', range: 3.2, effects: [{ kind: 'melee', range: 3.4, arc: 30, damage: 1, posture: 14 }] }), heavy(1.8, { anim: 'thrust', range: 3.6 })] },
  { id: 'skeleton_archer', name: 'Skeleton Archer', level: 18, hp: 150, dmg: 14, speed: 3.6, radius: 0.45, posture: 80, aggro: 30, loot: 'undead', gold: [3, 10], kite: 16,
    model: { kind: 'humanoid', look: L({ skin: [0.88, 0.85, 0.75], tunic: [0.25, 0.22, 0.28], tunicTrim: [0.45, 0.4, 0.35], weapon: 'bow', glowEyes: [0.6, 0.5, 1], hairStyle: 'bald', build: 0.88 }) },
    attacks: [shot(1), shot(0.7, { name: 'Volley', cooldown: 7, weight: 1, effects: [{ kind: 'projectile', speed: 40, range: 34, damage: 0.7, radius: 0.4, count: 3, spread: 20, visual: 'arrow', gravity: 3 }] })] },
  { id: 'restless_shade', name: 'Restless Shade', level: 20, hp: 170, dmg: 16, speed: 4.6, radius: 0.45, posture: 70, aggro: 22, loot: 'shade', gold: [4, 10], nightOnly: false,
    model: { kind: 'humanoid', look: L({ skin: [0.3, 0.28, 0.4], hair: [0.1, 0.1, 0.15], tunic: [0.15, 0.13, 0.22], tunicTrim: [0.4, 0.3, 0.6], hairStyle: 'long', weapon: 'none', glowEyes: [0.7, 0.5, 1], material: 'driftwood' }) },
    attacks: [swing(1, { name: 'Chill Touch', effects: [{ kind: 'melee', range: 2.5, arc: 70, damage: 1, status: 'chill', statusDur: 3, dtype: 'void', posture: 10 }] }), shot(1.2, { name: 'Wail' }, 'void')] },
  { id: 'grave_hound', name: 'Grave Hound', level: 21, hp: 200, dmg: 17, speed: 6.6, radius: 0.55, posture: 90, aggro: 24, loot: 'beast', gold: [2, 6],
    model: { kind: 'beast', beast: 'wolf', color: [0.25, 0.24, 0.28], accent: [0.6, 0.55, 0.7], scale: 1.1, glow: [0.6, 0.5, 1] }, attacks: [bite(1, { effects: [{ kind: 'melee', range: 2.2, arc: 60, damage: 1, status: 'bleed', statusDur: 4, posture: 12 }] }), bite(1.6, { name: 'Pounce', range: 6, minRange: 3, lunge: 4, cooldown: 5, weight: 1, telegraph: true })] },
  { id: 'night_owl', name: 'Owl of Wisdom', level: 18, hp: 110, dmg: 10, speed: 6, radius: 0.4, posture: 50, aggro: 0, loot: 'animal', gold: [0, 0], passive: true, tame: 'pet_owl', nightOnly: true, flying: true,
    model: { kind: 'beast', beast: 'owl', color: [0.72, 0.62, 0.48], accent: [0.95, 0.9, 0.8], scale: 0.9 }, attacks: [bite(1, { name: 'Talon' })] },
  { id: 'crypt_warden', name: 'Crypt Warden', level: 24, hp: 1100, dmg: 21, speed: 3.4, radius: 0.7, posture: 300, aggro: 20, loot: 'elite_undead', gold: [40, 80], elite: true, xpMult: 4,
    model: { kind: 'humanoid', look: L({ skin: [0.85, 0.82, 0.72], tunic: [0.2, 0.18, 0.22], tunicTrim: [0.6, 0.5, 0.3], armor: [0.35, 0.32, 0.3], helmet: 'corinthian', crest: [0.4, 0.2, 0.6], weapon: 'greatsword', glowEyes: [0.7, 0.4, 1], hairStyle: 'bald', build: 1.2 }), scale: 1.35 },
    attacks: [swing(1.2, { dur: 1.3, range: 3.4 }), heavy(2.4, { range: 3.6 }), slam(1.8, 5, {}, 'void')] },

  // ------------------------------------------------ Sunken Temple
  { id: 'drowned_priest', name: 'Drowned Priest', level: 27, hp: 260, dmg: 20, speed: 3.6, radius: 0.45, posture: 100, aggro: 26, loot: 'drowned', gold: [6, 14], kite: 12,
    model: { kind: 'humanoid', look: L({ skin: [0.4, 0.58, 0.55], tunic: [0.15, 0.35, 0.4], tunicTrim: [0.8, 0.7, 0.4], weapon: 'staff', glowEyes: [0.4, 1, 0.95], hairStyle: 'long', hair: [0.15, 0.3, 0.3] }) },
    attacks: [shot(1, { name: 'Tide Bolt' }, 'water'), { name: 'Undertow', anim: 'channel', dur: 1.8, hitAt: 0.65, range: 14, cooldown: 8, weight: 1, telegraph: true, unparryable: true, effects: [{ kind: 'aoe', radius: 4, damage: 1.4, at: 'target', delay: 0.6, status: 'slow', statusDur: 3, visual: 'water', pull: 4 }] }] },
  { id: 'sea_serpent', name: 'Sea Serpent', level: 29, hp: 300, dmg: 21, speed: 4.8, radius: 0.6, posture: 120, aggro: 18, loot: 'serpent', gold: [4, 10], tame: 'pet_serpent',
    model: { kind: 'beast', beast: 'serpent', color: [0.2, 0.55, 0.55], accent: [0.85, 0.9, 0.6], scale: 1 }, attacks: [bite(1), shot(1.1, { name: 'Water Jet' }, 'water')] },
  { id: 'merfolk_raider', name: 'Merfolk Raider', level: 30, hp: 320, dmg: 23, speed: 4.8, radius: 0.5, posture: 130, aggro: 22, loot: 'drowned', gold: [6, 14],
    model: { kind: 'humanoid', look: L({ skin: [0.35, 0.6, 0.6], tunic: [0.2, 0.42, 0.4], tunicTrim: [0.85, 0.75, 0.45], armor: [0.6, 0.75, 0.7], weapon: 'spear', hairStyle: 'tied', hair: [0.1, 0.25, 0.3] }) },
    attacks: [swing(1, { anim: 'thrust', range: 3.2 }), heavy(1.8, { anim: 'thrust', range: 3.8, lunge: 2 })] },
  { id: 'tide_crab', name: 'Tide Crusher', level: 34, hp: 1600, dmg: 30, speed: 3.2, radius: 1.2, posture: 400, aggro: 16, loot: 'elite_drowned', gold: [50, 90], elite: true, xpMult: 4,
    model: { kind: 'beast', beast: 'crab', color: [0.25, 0.45, 0.5], accent: [0.9, 0.85, 0.6], scale: 2.4 }, attacks: [bite(1.2, { name: 'Crush', range: 3.4 }), slam(1.8, 5.5, {}, 'water')] },

  // ------------------------------------------------ Ember Caldera
  { id: 'magma_imp', name: 'Magma Imp', level: 38, hp: 300, dmg: 25, speed: 5.4, radius: 0.4, posture: 80, aggro: 24, loot: 'ember', gold: [6, 16], kite: 10,
    model: { kind: 'beast', beast: 'imp', color: [0.3, 0.15, 0.12], accent: [1, 0.5, 0.15], scale: 0.9, glow: [1, 0.6, 0.2] }, attacks: [shot(1, { name: 'Fireball', effects: [{ kind: 'projectile', speed: 26, range: 30, damage: 1, radius: 0.6, aoe: 2, visual: 'fire', dtype: 'fire', status: 'burn', statusDur: 3 }] }, 'fire'), bite(0.8, { name: 'Claw' })] },
  { id: 'ember_salamander', name: 'Ember Salamander', level: 40, hp: 380, dmg: 26, speed: 4.8, radius: 0.55, posture: 110, aggro: 0, loot: 'ember', gold: [2, 6], passive: true, tame: 'pet_salamander',
    model: { kind: 'beast', beast: 'salamander', color: [0.85, 0.3, 0.12], accent: [0.2, 0.12, 0.1], scale: 1, glow: [1, 0.6, 0.2] }, attacks: [bite(1, { effects: [{ kind: 'melee', range: 2.2, arc: 60, damage: 1, status: 'burn', statusDur: 4, dtype: 'fire', posture: 10 }] })] },
  { id: 'fire_cultist', name: 'Cinder Cultist', level: 42, hp: 380, dmg: 28, speed: 4.2, radius: 0.45, posture: 110, aggro: 26, loot: 'ember', gold: [8, 18], kite: 12,
    model: { kind: 'humanoid', look: L({ tunic: [0.3, 0.1, 0.08], tunicTrim: [1, 0.5, 0.15], helmet: 'hood', weapon: 'staff', glowEyes: [1, 0.6, 0.2] }) },
    attacks: [shot(1, { name: 'Cinder' }, 'fire'), { name: 'Fire Pillar', anim: 'channel', dur: 1.8, hitAt: 0.6, range: 16, cooldown: 7, weight: 1, telegraph: true, unparryable: true, effects: [{ kind: 'aoe', radius: 3, damage: 1.8, at: 'target', delay: 0.9, status: 'burn', statusDur: 4, visual: 'fire', dtype: 'fire' }] }] },
  { id: 'obsidian_golem', name: 'Obsidian Golem', level: 44, hp: 800, dmg: 34, speed: 2.8, radius: 1.0, posture: 300, aggro: 16, loot: 'golem', gold: [10, 20], immune: ['bleed', 'poison'],
    model: { kind: 'beast', beast: 'golem', color: [0.15, 0.13, 0.14], accent: [1, 0.45, 0.12], scale: 1.6, glow: [1, 0.5, 0.15] }, attacks: [swing(1.1, { anim: 'attack2', dur: 1.5, range: 3.4, effects: [{ kind: 'melee', range: 3.6, arc: 90, damage: 1.1, posture: 25, knock: 4 }] }), slam(1.8, 5, {}, 'fire')] },
  { id: 'caldera_brute', name: 'Ashborn Brute', level: 48, hp: 2600, dmg: 40, speed: 3.8, radius: 0.8, posture: 450, aggro: 22, loot: 'elite_ember', gold: [60, 120], elite: true, xpMult: 4,
    model: { kind: 'humanoid', look: L({ skin: [0.3, 0.2, 0.18], tunic: [0.25, 0.1, 0.06], tunicTrim: [1, 0.5, 0.15], armor: [0.25, 0.2, 0.2], helmet: 'corinthian', crest: [1, 0.4, 0.1], weapon: 'greatsword', glowEyes: [1, 0.6, 0.2], build: 1.25, hairStyle: 'bald' }), scale: 1.5 },
    attacks: [swing(1.2, { dur: 1.3, range: 3.6 }), heavy(2.4, { range: 3.8, effects: [{ kind: 'melee', range: 3.8, arc: 110, damage: 2.4, posture: 40, knock: 6, status: 'burn', statusDur: 4, dtype: 'fire' }] }), slam(1.8, 6, {}, 'fire')] },

  // ------------------------------------------------ Labyrinth
  { id: 'maze_stalker', name: 'Maze Stalker', level: 52, hp: 520, dmg: 38, speed: 5.6, radius: 0.5, posture: 140, aggro: 18, loot: 'maze', gold: [10, 22],
    model: { kind: 'beast', beast: 'spider', color: [0.3, 0.26, 0.2], accent: [0.8, 0.7, 0.4], scale: 1.1 }, attacks: [bite(1, { effects: [{ kind: 'melee', range: 2.4, arc: 60, damage: 1, status: 'poison', statusDur: 5, posture: 12 }] }), shot(0.8, { name: 'Web', effects: [{ kind: 'projectile', speed: 30, range: 22, damage: 0.6, radius: 0.6, status: 'slow', statusDur: 3, visual: 'void' }] }, 'void')] },
  { id: 'bronze_automaton', name: 'Bronze Automaton', level: 55, hp: 900, dmg: 42, speed: 3.6, radius: 0.6, posture: 320, aggro: 20, loot: 'automaton', gold: [12, 24], immune: ['bleed', 'poison', 'curse'],
    model: { kind: 'humanoid', look: L({ skin: [0.75, 0.55, 0.28], tunic: [0.7, 0.5, 0.25], tunicTrim: [0.9, 0.8, 0.5], armor: [0.78, 0.56, 0.3], helmet: 'corinthian', crest: [0.8, 0.6, 0.3], weapon: 'sword', offhand: 'shield', glowEyes: [1, 0.85, 0.4], hairStyle: 'bald', material: 'marble' }), scale: 1.2 },
    attacks: [swing(1, { dur: 0.9 }), heavy(2.0), { name: 'Bronze Spin', anim: 'heavy', dur: 1.8, hitAt: 0.6, range: 3.5, cooldown: 7, weight: 1, telegraph: true, effects: [{ kind: 'aoe', radius: 4, damage: 1.6, at: 'self', posture: 30, knock: 4, visual: 'earth' }] }] },
  { id: 'cursed_hero', name: 'Cursed Hero', level: 57, hp: 750, dmg: 44, speed: 4.8, radius: 0.45, posture: 220, aggro: 24, loot: 'maze', gold: [14, 28],
    model: { kind: 'humanoid', look: L({ skin: [0.5, 0.42, 0.4], tunic: [0.3, 0.12, 0.25], tunicTrim: [0.6, 0.3, 0.6], armor: [0.4, 0.3, 0.38], helmet: 'corinthian', crest: [0.5, 0.2, 0.5], weapon: 'sword', offhand: 'shield', glowEyes: [0.8, 0.3, 1] }) },
    attacks: [swing(1, { dur: 0.85, cooldown: 1.2 }), swing(1, { anim: 'attack2', dur: 0.85 }), heavy(2.0, { effects: [{ kind: 'melee', range: 3, arc: 100, damage: 2, status: 'curse', statusDur: 6, posture: 30 }] })] },
  { id: 'labyrinth_minotaur', name: 'Minotaur Sentinel', level: 58, hp: 3400, dmg: 50, speed: 4.4, radius: 1.0, posture: 520, aggro: 20, loot: 'elite_maze', gold: [80, 140], elite: true, xpMult: 4,
    model: { kind: 'beast', beast: 'bull', color: [0.42, 0.28, 0.2], accent: [0.9, 0.85, 0.7], scale: 1.7 },
    attacks: [swing(1.2, { anim: 'attack2', dur: 1.3, range: 3.6 }), { name: 'Gore Charge', anim: 'thrust', dur: 1.8, hitAt: 0.45, range: 14, minRange: 5, cooldown: 7, weight: 1, lunge: 12, telegraph: true, unparryable: true, effects: [{ kind: 'melee', range: 3, arc: 80, damage: 2.4, knock: 8, status: 'stun', statusDur: 1, posture: 40 }] }, slam(2, 6)] },

  // ------------------------------------------------ Stormspire
  { id: 'storm_harpy', name: 'Storm Harpy', level: 64, hp: 800, dmg: 48, speed: 6, radius: 0.5, posture: 200, aggro: 30, loot: 'storm', gold: [14, 30], flying: true, kite: 10,
    model: { kind: 'humanoid', look: L({ skin: [0.65, 0.6, 0.7], hair: [0.3, 0.35, 0.5], tunic: [0.3, 0.38, 0.55], tunicTrim: [0.8, 0.85, 1], hairStyle: 'long', weapon: 'none', glowEyes: [0.6, 0.85, 1] }) },
    attacks: [shot(1, { name: 'Feather Volley', effects: [{ kind: 'projectile', speed: 36, range: 30, damage: 0.7, radius: 0.4, count: 3, spread: 18, visual: 'knife' }] }, 'knife'), bite(1.3, { name: 'Dive', anim: 'thrust', range: 8, lunge: 6, cooldown: 6, weight: 1, telegraph: true })] },
  { id: 'cloud_wolf', name: 'Cloud Wolf', level: 66, hp: 900, dmg: 50, speed: 7, radius: 0.6, posture: 200, aggro: 24, loot: 'storm', gold: [10, 24],
    model: { kind: 'beast', beast: 'wolf', color: [0.78, 0.82, 0.9], accent: [0.5, 0.6, 0.85], scale: 1.2, glow: [0.6, 0.85, 1] }, attacks: [bite(1, { effects: [{ kind: 'melee', range: 2.4, arc: 60, damage: 1, dtype: 'storm', posture: 14 }] }), bite(1.6, { name: 'Thunder Pounce', range: 7, minRange: 3, lunge: 5, cooldown: 5, weight: 1, telegraph: true, effects: [{ kind: 'melee', range: 2.4, arc: 60, damage: 1.6, status: 'stun', statusDur: 0.6, dtype: 'storm', posture: 25 }] })] },
  { id: 'storm_eagle', name: 'Storm Eagle', level: 68, hp: 700, dmg: 46, speed: 8, radius: 0.5, posture: 150, aggro: 0, loot: 'animal', gold: [0, 0], passive: true, tame: 'pet_eagle', flying: true,
    model: { kind: 'beast', beast: 'eagle', color: [0.45, 0.38, 0.3], accent: [0.95, 0.95, 0.9], scale: 1.1 }, attacks: [bite(1, { name: 'Talons' })] },
  { id: 'silver_stag', name: 'Silver Stag', level: 65, hp: 900, dmg: 40, speed: 8.5, radius: 0.7, posture: 200, aggro: 0, loot: 'animal', gold: [0, 0], passive: true, tame: 'pet_stag',
    model: { kind: 'beast', beast: 'stag', color: [0.85, 0.88, 0.92], accent: [0.95, 0.85, 0.55], scale: 1.2, glow: [0.85, 0.9, 1] }, attacks: [bite(1.2, { name: 'Antler Rush', lunge: 4, range: 4 })] },
  { id: 'sky_knight', name: 'Sky-sworn Knight', level: 70, hp: 1200, dmg: 56, speed: 4.6, radius: 0.5, posture: 320, aggro: 24, loot: 'storm', gold: [18, 36],
    model: { kind: 'humanoid', look: L({ tunic: [0.2, 0.28, 0.5], tunicTrim: [0.8, 0.85, 1], armor: [0.55, 0.62, 0.75], helmet: 'corinthian', crest: [0.5, 0.75, 1], weapon: 'spear', offhand: 'shield', build: 1.1 }) },
    attacks: [swing(1, { anim: 'thrust', range: 3.4 }), heavy(2, { anim: 'thrust', range: 3.8, lunge: 2 }), { name: 'Lightning Spear', anim: 'throw', dur: 1.4, hitAt: 0.5, range: 26, minRange: 6, cooldown: 7, weight: 1, telegraph: true, effects: [{ kind: 'projectile', speed: 44, range: 32, damage: 1.6, radius: 0.5, visual: 'storm', dtype: 'storm', status: 'stun', statusDur: 0.5 }] }] },
  { id: 'tempest_elemental', name: 'Tempest Elemental', level: 74, hp: 4600, dmg: 62, speed: 4.2, radius: 1.0, posture: 600, aggro: 26, loot: 'elite_storm', gold: [100, 180], elite: true, xpMult: 4, flying: true, immune: ['bleed', 'poison'],
    model: { kind: 'beast', beast: 'elemental', color: [0.55, 0.65, 0.85], accent: [0.9, 0.95, 1], scale: 1.8, glow: [0.6, 0.85, 1] },
    attacks: [shot(1.2, { name: 'Bolt' }, 'storm'), { name: 'Storm Ring', anim: 'channel', dur: 2, hitAt: 0.6, range: 8, cooldown: 7, weight: 1, telegraph: true, unparryable: true, effects: [{ kind: 'aoe', radius: 7, damage: 2, at: 'self', dtype: 'storm', knock: 8, visual: 'storm' }] }] },

  // ------------------------------------------------ Titan's Vault and secrets
  { id: 'titan_spawn', name: 'Titan Spawn', level: 86, hp: 2200, dmg: 70, speed: 4.4, radius: 0.8, posture: 500, aggro: 24, loot: 'vault', gold: [30, 60],
    model: { kind: 'beast', beast: 'golem', color: [0.4, 0.3, 0.22], accent: [1, 0.75, 0.35], scale: 1.4, glow: [1, 0.7, 0.3] }, attacks: [swing(1.1, { anim: 'attack2', dur: 1.3, range: 3.4 }), slam(1.8, 5.5)] },
  { id: 'chained_shade', name: 'Chained Shade', level: 88, hp: 1800, dmg: 72, speed: 5.2, radius: 0.5, posture: 360, aggro: 26, loot: 'vault', gold: [30, 60],
    model: { kind: 'humanoid', look: L({ skin: [0.25, 0.22, 0.32], tunic: [0.12, 0.1, 0.16], tunicTrim: [1, 0.75, 0.35], weapon: 'greatsword', glowEyes: [1, 0.8, 0.4], material: 'driftwood', hairStyle: 'long' }), scale: 1.15 },
    attacks: [swing(1, { dur: 0.9 }), heavy(2.2, { effects: [{ kind: 'melee', range: 3, arc: 100, damage: 2.2, status: 'curse', statusDur: 6, dtype: 'void', posture: 30 }] }), shot(1.2, { name: 'Chain' }, 'void')] },
  { id: 'nemean_cub', name: 'Nemean Cub', level: 70, hp: 1500, dmg: 50, speed: 6.5, radius: 0.6, posture: 300, aggro: 0, loot: 'animal', gold: [0, 0], passive: true, tame: 'pet_nemean',
    model: { kind: 'beast', beast: 'lion', color: [0.92, 0.72, 0.35], accent: [0.75, 0.45, 0.2], scale: 0.95, glow: [1, 0.85, 0.4] }, attacks: [bite(1.2, { name: 'Pounce', lunge: 4, range: 5 })] },
  { id: 'pegasus_foal', name: 'Golden Pegasus Foal', level: 80, hp: 1800, dmg: 40, speed: 9, radius: 0.7, posture: 300, aggro: 0, loot: 'animal', gold: [0, 0], passive: true, tame: 'pet_pegasus',
    model: { kind: 'beast', beast: 'pegasus', color: [0.98, 0.85, 0.5], accent: [1, 0.95, 0.8], scale: 1.1, glow: [1, 0.9, 0.5] }, attacks: [bite(1, { name: 'Radiant Kick', effects: [{ kind: 'melee', range: 2.4, arc: 80, damage: 1, knock: 6, posture: 20 }] })] },
  // summons used by bosses / abilities
  { id: 'sapling', name: 'Corrupted Sapling', level: 15, hp: 120, dmg: 10, speed: 3.6, radius: 0.4, posture: 50, aggro: 30, loot: 'none', gold: [0, 0],
    model: { kind: 'beast', beast: 'sapling', color: [0.35, 0.5, 0.2], accent: [0.6, 0.85, 0.3], scale: 0.9 }, attacks: [bite(1, { name: 'Lash' })] },
  { id: 'summoned_skeleton', name: 'Risen Skeleton', level: 25, hp: 200, dmg: 16, speed: 4, radius: 0.45, posture: 80, aggro: 30, loot: 'none', gold: [0, 0],
    model: { kind: 'humanoid', look: L({ skin: [0.88, 0.85, 0.75], tunic: [0.3, 0.28, 0.3], tunicTrim: [0.5, 0.45, 0.35], weapon: 'sword', glowEyes: [0.6, 0.5, 1], hairStyle: 'bald', build: 0.9 }) },
    attacks: [swing(1)] },
];

export const ENEMIES: Record<string, EnemyDef> = Object.fromEntries(E.map((e) => [e.id, e]));
