import type { ClassId, OffhandType, StatId, WeaponType } from './types';
import type { RGB } from './zones';
import type { Appearance } from './appearances';

/** A playable class. Abilities live in abilities.ts, paths in paths.ts, weapon class layers in weapons.ts. */
export interface ClassDef {
  id: ClassId;
  name: string;
  role: string;
  god: string;
  godName: string;
  color: RGB;
  /** VFX palette (primary, secondary) */
  fx: [RGB, RGB];
  blurb: string;
  weapons: WeaponType[];
  offhand: OffhandType;
  /** starting stats at level 1 */
  base: Record<StatId, number>;
  /** automatic stat gain per level (players also get 3 free points per level) */
  growth: Record<StatId, number>;
  basePassive: string;
  startAbilities: [string, string, string];
  lv10: string;
  lv20: string;
  paths: [string, string, string];
  startWeapon: string;
  startOffhand: string;
  look: Appearance;
}

const S = (v: number, m: number, a: number, f: number, fo: number, s: number): Record<StatId, number> =>
  ({ vigor: v, might: m, arcana: a, finesse: f, fortitude: fo, spirit: s });

export const CLASSES: Record<ClassId, ClassDef> = {
  myrmidon: {
    id: 'myrmidon', name: 'Myrmidon', role: 'Melee', god: 'areon', godName: 'Areon', color: [0.86, 0.36, 0.18],
    fx: [[1, 0.55, 0.25], [0.85, 0.2, 0.12]],
    blurb: 'Spear, shield and bronze nerve. Breaks guards, holds the line, and wins by pressure.',
    weapons: ['spear', 'sword', 'greatsword'], offhand: 'shield',
    base: S(12, 12, 3, 6, 11, 5), growth: S(1.3, 1.2, 0.2, 0.5, 1.1, 0.4),
    basePassive: 'phalanx', startAbilities: ['spear_thrust', 'shield_bash', 'war_cry'], lv10: 'leaping_strike', lv20: 'bronze_skin',
    paths: ['warlord', 'aegis', 'dragoon'], startWeapon: 'w_spear_common', startOffhand: 'o_shield_common',
    look: {
      skin: [0.8, 0.56, 0.4], hair: [0.18, 0.11, 0.07], eyes: [0.08, 0.06, 0.05], tunic: [0.66, 0.2, 0.14], tunicTrim: [0.9, 0.76, 0.42],
      belt: [0.36, 0.22, 0.12], boots: [0.4, 0.26, 0.15], armor: [0.78, 0.54, 0.26], helmet: 'corinthian', crest: [0.78, 0.14, 0.1],
      hairStyle: 'short', build: 1.12, height: 1.04, weapon: 'spear', offhand: 'shield',
    },
  },
  stalker: {
    id: 'stalker', name: 'Stalker', role: 'Ranged', god: 'lyssa', godName: 'Lyssa', color: [0.62, 0.78, 1.0],
    fx: [[0.75, 0.88, 1], [0.45, 0.55, 0.95]],
    blurb: 'Moonlit hunter with bow and knives. Marks prey, controls distance, never fights fair.',
    weapons: ['bow', 'daggers'], offhand: 'quiver',
    base: S(9, 7, 3, 13, 7, 6), growth: S(0.9, 0.6, 0.2, 1.4, 0.6, 0.5),
    basePassive: 'hunters_mark', startAbilities: ['quick_shot', 'charged_shot', 'roll_back'], lv10: 'snare_trap', lv20: 'keen_eye',
    paths: ['sharpshooter', 'beastmaster', 'shadow'], startWeapon: 'w_bow_common', startOffhand: 'o_quiver_common',
    look: {
      skin: [0.86, 0.66, 0.5], hair: [0.78, 0.8, 0.84], eyes: [0.2, 0.3, 0.45], tunic: [0.24, 0.34, 0.3], tunicTrim: [0.72, 0.8, 0.9],
      belt: [0.3, 0.22, 0.14], boots: [0.28, 0.22, 0.16], helmet: 'hood', hairStyle: 'tied', build: 0.96, height: 1.0, weapon: 'bow', offhand: 'quiver',
    },
  },
  magus: {
    id: 'magus', name: 'Magus', role: 'Magic', god: 'theonis', godName: 'Theonis', color: [0.66, 0.4, 1.0],
    fx: [[0.78, 0.55, 1], [0.45, 0.25, 0.95]],
    blurb: 'Scholar of the arcane. Bends space, wards allies and rains ruin from afar.',
    weapons: ['staff', 'orb'], offhand: 'tome',
    base: S(8, 3, 14, 6, 6, 11), growth: S(0.8, 0.2, 1.5, 0.4, 0.5, 1.1),
    basePassive: 'arcane_flow', startAbilities: ['arcane_bolt', 'blink', 'ward'], lv10: 'chain_lightning', lv20: 'overcharge',
    paths: ['pyromancer', 'cryomancer', 'oracle'], startWeapon: 'w_staff_common', startOffhand: 'o_tome_common',
    look: {
      skin: [0.74, 0.52, 0.38], hair: [0.1, 0.08, 0.12], eyes: [0.3, 0.2, 0.5], tunic: [0.32, 0.22, 0.5], tunicTrim: [0.9, 0.78, 0.48],
      belt: [0.5, 0.36, 0.18], boots: [0.3, 0.22, 0.18], hairStyle: 'long', build: 0.95, height: 1.0, weapon: 'staff', offhand: 'tome', helmet: 'none',
    },
  },
  runeblade: {
    id: 'runeblade', name: 'Runeblade', role: 'Melee and magic', god: 'kharon_vel', godName: 'Kharon-Vel', color: [0.2, 0.9, 0.82],
    fx: [[0.35, 1, 0.9], [0.1, 0.6, 0.7]],
    blurb: 'Oath-sworn duelist whose blade writes runes. Builds charge with steel, spends it with spells.',
    weapons: ['sword', 'spear', 'greatsword', 'daggers'], offhand: 'runestone',
    base: S(10, 10, 9, 8, 8, 5), growth: S(1.0, 0.9, 0.9, 0.6, 0.7, 0.4),
    basePassive: 'inscribed_edge', startAbilities: ['rune_slash', 'sigil_step', 'oathbind'], lv10: 'rune_burst', lv20: 'spellsteel',
    paths: ['spellblade', 'hexknight', 'duelist'], startWeapon: 'w_sword_common', startOffhand: 'o_runestone_common',
    look: {
      skin: [0.64, 0.46, 0.34], hair: [0.06, 0.05, 0.05], eyes: [0.1, 0.4, 0.38], tunic: [0.12, 0.24, 0.26], tunicTrim: [0.3, 0.85, 0.78],
      belt: [0.22, 0.16, 0.12], boots: [0.22, 0.17, 0.13], armor: [0.42, 0.46, 0.48], helmet: 'none', hairStyle: 'tied', build: 1.04, height: 1.02,
      weapon: 'sword', offhand: 'runestone',
    },
  },
  starcaller: {
    id: 'starcaller', name: 'Starcaller', role: 'Ranged and magic', god: 'astraia', godName: 'Astraia', color: [1.0, 0.82, 0.36],
    fx: [[1, 0.9, 0.55], [0.95, 0.7, 0.3]],
    blurb: 'Reader of fate who looses starlight. Orbiting stars fight beside you; the night favours you.',
    weapons: ['bow', 'staff', 'orb'], offhand: 'astrolabe',
    base: S(9, 4, 11, 10, 6, 8), growth: S(0.85, 0.3, 1.1, 1.0, 0.5, 0.75),
    basePassive: 'constellation', startAbilities: ['star_arrow', 'comet_dash', 'astral_orb'], lv10: 'gravity_well', lv20: 'celestial_alignment',
    paths: ['astromancer', 'fateweaver', 'voidwalker'], startWeapon: 'w_starbow_common', startOffhand: 'o_astrolabe_common',
    look: {
      skin: [0.9, 0.72, 0.58], hair: [0.95, 0.8, 0.45], eyes: [0.5, 0.4, 0.15], tunic: [0.16, 0.2, 0.42], tunicTrim: [1.0, 0.85, 0.4],
      belt: [0.62, 0.48, 0.22], boots: [0.25, 0.22, 0.3], hairStyle: 'long', build: 0.96, height: 1.0, weapon: 'starbow', offhand: 'astrolabe', helmet: 'none',
    },
  },
};

/** Free stat points per level (spent in the character panel). */
export const POINTS_PER_LEVEL = 3;
