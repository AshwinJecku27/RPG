import type { Effect, Mods } from './types';

/** Tameable companions. Each wild animal in enemies.ts with `tame` points here. */
export interface PetAbility { name: string; desc: string; level: number; cooldown: number; effects: Effect[] }
export interface PetDef {
  id: string;
  name: string;
  enemy: string;
  rarity: 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'mythic';
  where: string;
  /** base taming chance with basic bait at equal level */
  tameChance: number;
  minBait: number;
  abilities: PetAbility[];
  passive: { name: string; desc: string; mods: Mods };
  rideable?: { speed: number; glide?: boolean };
  /** utility behaviour implemented in code */
  utility?: 'find_loot' | 'reveal_secrets' | 'taunt' | 'water_breath' | 'fire_aura' | 'mark';
}

export const PET_MAX_LEVEL = 50;
export const petXpToNext = (lv: number): number => Math.round(40 + lv * 18 + lv * lv * 1.2);

export const PETS: Record<string, PetDef> = {
  pet_goat: { id: 'pet_goat', name: 'Island Goat', enemy: 'island_goat', rarity: 'common', where: 'Shipwreck Shore and Olive Groves', tameChance: 0.7, minBait: 1,
    abilities: [{ name: 'Headbutt', desc: 'Knocks a foe back.', level: 1, cooldown: 8, effects: [{ kind: 'melee', range: 2.2, arc: 60, damage: 1.5, knock: 6, posture: 20 }] }],
    passive: { name: 'Sure-footed', desc: '+5% stamina regeneration.', mods: { staminaRegenPct: 5 } } },
  pet_fox: { id: 'pet_fox', name: 'Grove Fox', enemy: 'grove_fox', rarity: 'common', where: 'Olive Groves', tameChance: 0.65, minBait: 1, utility: 'find_loot',
    abilities: [{ name: 'Nip', desc: 'Quick bite.', level: 1, cooldown: 5, effects: [{ kind: 'melee', range: 2, arc: 60, damage: 1.2 }] }],
    passive: { name: 'Keen Nose', desc: 'Pings nearby breakables and hidden containers.', mods: {} } },
  pet_owl: { id: 'pet_owl', name: 'Owl of Wisdom', enemy: 'night_owl', rarity: 'uncommon', where: 'Necropolis, at night', tameChance: 0.5, minBait: 1, utility: 'reveal_secrets',
    abilities: [{ name: 'Swoop', desc: 'A diving talon strike.', level: 1, cooldown: 7, effects: [{ kind: 'melee', range: 2.4, arc: 60, damage: 1.6 }] }],
    passive: { name: 'Wisdom', desc: '+5% XP; reveals hidden tablets nearby.', mods: { xpPct: 5 } } },
  pet_boar: { id: 'pet_boar', name: 'Wild Boar', enemy: 'wild_boar', rarity: 'uncommon', where: 'Olive Groves and the Caldera edge', tameChance: 0.5, minBait: 1, utility: 'taunt',
    abilities: [{ name: 'Charge', desc: 'Charges and stuns.', level: 1, cooldown: 10, effects: [{ kind: 'dash', distance: 8, damage: 2, status: 'stun', statusDur: 1 }] }],
    passive: { name: 'Thick Hide', desc: 'Draws enemy attention; +4% max HP.', mods: { maxHpPct: 4 } } },
  pet_serpent: { id: 'pet_serpent', name: 'Sea Serpent Hatchling', enemy: 'sea_serpent', rarity: 'rare', where: 'Sunken Temple', tameChance: 0.4, minBait: 1.5, utility: 'water_breath',
    abilities: [{ name: 'Water Bolt', desc: 'Spits a jet of water.', level: 1, cooldown: 4, effects: [{ kind: 'projectile', speed: 30, range: 24, damage: 1.6, radius: 0.5, visual: 'water' }] }],
    passive: { name: 'Gills', desc: 'Swim longer; +5% movement speed.', mods: { moveSpeedPct: 5 } } },
  pet_salamander: { id: 'pet_salamander', name: 'Ember Salamander', enemy: 'ember_salamander', rarity: 'rare', where: 'Ember Caldera', tameChance: 0.4, minBait: 1.5, utility: 'fire_aura',
    abilities: [{ name: 'Burning Bite', desc: 'A bite that burns.', level: 1, cooldown: 5, effects: [{ kind: 'melee', range: 2.2, arc: 60, damage: 1.6, status: 'burn', statusDur: 4, dtype: 'fire' }] }],
    passive: { name: 'Fireproof', desc: 'Resist fire: −8% damage taken.', mods: { dmgTakenPct: -8 } } },
  pet_stag: { id: 'pet_stag', name: 'Silver Stag', enemy: 'silver_stag', rarity: 'epic', where: 'Stormspire foothills (rare)', tameChance: 0.3, minBait: 1.5, rideable: { speed: 1.6 },
    abilities: [{ name: 'Antler Rush', desc: 'Gores through enemies.', level: 1, cooldown: 9, effects: [{ kind: 'dash', distance: 9, damage: 2.4, status: 'stun', statusDur: 0.6 }] }],
    passive: { name: 'Swift Hooves', desc: 'Rideable mount (out of combat). +6% movement speed.', mods: { moveSpeedPct: 6 } } },
  pet_eagle: { id: 'pet_eagle', name: 'Storm Eagle', enemy: 'storm_eagle', rarity: 'epic', where: 'Stormspire Peak', tameChance: 0.3, minBait: 1.5, utility: 'mark',
    abilities: [{ name: 'Dive-bomb', desc: 'Strikes from the sky and marks the target.', level: 1, cooldown: 8, effects: [{ kind: 'aoe', radius: 2.5, damage: 2.6, at: 'target', status: 'mark', statusDur: 8, visual: 'storm', dtype: 'storm' }] }],
    passive: { name: 'Hunter’s Eye', desc: '+4% crit chance; marked foes take more damage from your party.', mods: { critChance: 4 } } },
  pet_nemean: { id: 'pet_nemean', name: 'Nemean Cub', enemy: 'nemean_cub', rarity: 'legendary', where: 'A secret den', tameChance: 0.2, minBait: 3,
    abilities: [{ name: 'Heavy Pounce', desc: 'A crushing pounce.', level: 1, cooldown: 8, effects: [{ kind: 'leap', distance: 10, radius: 2.5, damage: 3.4, posture: 40 }] }],
    passive: { name: 'Nemean Hide', desc: '−10% damage taken for its owner.', mods: { dmgTakenPct: -10 } } },
  pet_pegasus: { id: 'pet_pegasus', name: 'Golden Pegasus Foal', enemy: 'pegasus_foal', rarity: 'mythic', where: 'The end of a secret quest chain', tameChance: 0.25, minBait: 3, rideable: { speed: 1.9, glide: true },
    abilities: [{ name: 'Radiant Gust', desc: 'Knockback burst that heals allies.', level: 1, cooldown: 14, effects: [{ kind: 'aoe', radius: 6, damage: 1.6, at: 'self', knock: 8, visual: 'holy' }, { kind: 'heal', amount: 0.1, radius: 10, pct: true }] }],
    passive: { name: 'Golden Wings', desc: 'Rideable with a short glide. +8% movement speed and XP.', mods: { moveSpeedPct: 8, xpPct: 8 } } },
  // spectral summons (abilities), not tameable
  spirit_wolf: { id: 'spirit_wolf', name: 'Spirit Wolf', enemy: 'grove_wolf', rarity: 'rare', where: 'Beastmaster', tameChance: 0, minBait: 99,
    abilities: [{ name: 'Rend', desc: 'Savage bite.', level: 1, cooldown: 6, effects: [{ kind: 'melee', range: 2.2, arc: 60, damage: 2, status: 'bleed', statusDur: 4 }] }],
    passive: { name: 'Pack', desc: '', mods: {} } },
};
