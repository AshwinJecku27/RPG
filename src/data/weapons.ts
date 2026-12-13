import type { AttackDef, ClassId, WeaponType } from './types';
import type { Appearance } from './appearances';

/**
 * Weapon movesets. Weapon types are shared between classes; the class layer (below) decides the combo
 * finisher and the heavy attack, so a Myrmidon and a Runeblade with the same sword play differently.
 * Damage numbers are multipliers of the wielder's weapon power.
 */
export interface WeaponTypeDef {
  id: WeaponType;
  name: string;
  model: NonNullable<Appearance['weapon']>;
  ranged: boolean;
  /** light combo; the last hit is replaced by the class finisher */
  light: AttackDef[];
  heavy: AttackDef;
  /** can block / parry with this weapon */
  canBlock: boolean;
}

const melee = (range: number, arc: number, damage: number, posture = 8, extra: Partial<Extract<AttackDef['effects'][number], { kind: 'melee' }>> = {}) =>
  ({ kind: 'melee' as const, range, arc, damage, posture, ...extra });
const arrow = (damage: number, extra: Record<string, unknown> = {}) =>
  ({ kind: 'projectile' as const, speed: 58, range: 60, damage, radius: 0.35, gravity: 4, visual: 'arrow' as const, ...extra });
const bolt = (damage: number, extra: Record<string, unknown> = {}) =>
  ({ kind: 'projectile' as const, speed: 34, range: 40, damage, radius: 0.5, dtype: 'magic' as const, visual: 'bolt' as const, ...extra });

export const WEAPON_TYPES: Record<WeaponType, WeaponTypeDef> = {
  sword: {
    id: 'sword', name: 'Sword', model: 'sword', ranged: false, canBlock: true,
    light: [
      { anim: 'attack1', dur: 0.5, hitAt: 0.42, stamina: 9, lunge: 0.6, effects: [melee(2.5, 70, 1.0)], rune: 1 },
      { anim: 'attack2', dur: 0.52, hitAt: 0.42, stamina: 9, lunge: 0.6, effects: [melee(2.5, 75, 1.05)], rune: 1 },
      { anim: 'attack3', dur: 0.7, hitAt: 0.5, stamina: 12, lunge: 0.9, effects: [melee(2.7, 50, 1.4, 16)], rune: 1 },
    ],
    heavy: { anim: 'heavy', dur: 0.85, hitAt: 0.55, stamina: 22, lunge: 1.0, effects: [melee(2.8, 90, 2.0, 28)], rune: 2 },
  },
  spear: {
    id: 'spear', name: 'Spear', model: 'spear', ranged: false, canBlock: true,
    light: [
      { anim: 'thrust', dur: 0.5, hitAt: 0.4, stamina: 9, lunge: 0.8, effects: [melee(3.4, 28, 1.0)], rune: 1 },
      { anim: 'thrust', dur: 0.5, hitAt: 0.4, stamina: 9, lunge: 0.8, effects: [melee(3.4, 28, 1.05)], rune: 1 },
      { anim: 'attack2', dur: 0.62, hitAt: 0.45, stamina: 12, lunge: 0.6, effects: [melee(3.2, 110, 1.2, 14)], rune: 1 },
    ],
    heavy: { anim: 'thrust', dur: 0.9, hitAt: 0.55, stamina: 22, lunge: 2.4, effects: [melee(3.8, 30, 2.1, 26)], rune: 2 },
  },
  greatsword: {
    id: 'greatsword', name: 'Greatsword', model: 'greatsword', ranged: false, canBlock: true,
    light: [
      { anim: 'attack2', dur: 0.72, hitAt: 0.48, stamina: 14, lunge: 0.7, effects: [melee(3.0, 100, 1.45, 16)], rune: 1 },
      { anim: 'attack1', dur: 0.75, hitAt: 0.48, stamina: 14, lunge: 0.7, effects: [melee(3.0, 90, 1.5, 16)], rune: 1 },
      { anim: 'attack3', dur: 0.95, hitAt: 0.52, stamina: 18, lunge: 0.8, effects: [melee(3.2, 60, 2.0, 30)], rune: 2 },
    ],
    heavy: { anim: 'heavy', dur: 1.15, hitAt: 0.58, stamina: 28, lunge: 1.0, effects: [melee(3.4, 140, 2.8, 40, { knock: 6 })], rune: 3 },
  },
  daggers: {
    id: 'daggers', name: 'Daggers', model: 'daggers', ranged: false, canBlock: true,
    light: [
      { anim: 'attack1', dur: 0.34, hitAt: 0.4, stamina: 6, lunge: 0.5, effects: [melee(2.0, 70, 0.7, 4)], rune: 1 },
      { anim: 'attack2', dur: 0.34, hitAt: 0.4, stamina: 6, lunge: 0.5, effects: [melee(2.0, 70, 0.7, 4)], rune: 1 },
      { anim: 'thrust', dur: 0.36, hitAt: 0.4, stamina: 6, lunge: 0.6, effects: [melee(2.1, 40, 0.8, 4, { status: 'bleed', statusDur: 4 })], rune: 1 },
      { anim: 'attack3', dur: 0.5, hitAt: 0.45, stamina: 9, lunge: 0.7, effects: [melee(2.2, 60, 1.1, 8)], rune: 1 },
    ],
    heavy: { anim: 'thrust', dur: 0.7, hitAt: 0.45, stamina: 18, lunge: 3.0, effects: [melee(2.4, 40, 1.9, 12, { status: 'bleed', statusDur: 6 })], rune: 2 },
  },
  bow: {
    id: 'bow', name: 'Bow', model: 'bow', ranged: true, canBlock: false,
    light: [
      { anim: 'shoot', dur: 0.5, hitAt: 0.58, stamina: 5, effects: [arrow(1.0)] },
      { anim: 'shoot', dur: 0.5, hitAt: 0.58, stamina: 5, effects: [arrow(1.0)] },
      { anim: 'shoot', dur: 0.62, hitAt: 0.6, stamina: 7, effects: [arrow(1.3)] },
    ],
    heavy: { anim: 'shoot', dur: 1.0, hitAt: 0.62, stamina: 16, effects: [arrow(2.6, { speed: 80, range: 80, posture: 18, size: 1.3 })] },
  },
  staff: {
    id: 'staff', name: 'Staff', model: 'staff', ranged: true, canBlock: true,
    light: [
      { anim: 'cast', dur: 0.5, hitAt: 0.45, stamina: 5, effects: [bolt(1.0)] },
      { anim: 'cast', dur: 0.5, hitAt: 0.45, stamina: 5, effects: [bolt(1.0)] },
      { anim: 'cast', dur: 0.66, hitAt: 0.5, stamina: 7, effects: [bolt(1.4, { aoe: 2.2 })] },
    ],
    heavy: { anim: 'channel', dur: 1.0, hitAt: 0.6, stamina: 14, effects: [bolt(2.4, { aoe: 3.5, size: 1.8, speed: 26 })] },
  },
  orb: {
    id: 'orb', name: 'Orb', model: 'orb', ranged: true, canBlock: false,
    light: [
      { anim: 'cast', dur: 0.38, hitAt: 0.4, stamina: 4, effects: [bolt(0.75, { homing: true, speed: 30, visual: 'orb', size: 0.7 })] },
      { anim: 'cast', dur: 0.38, hitAt: 0.4, stamina: 4, effects: [bolt(0.75, { homing: true, speed: 30, visual: 'orb', size: 0.7 })] },
      { anim: 'cast', dur: 0.4, hitAt: 0.4, stamina: 4, effects: [bolt(0.75, { homing: true, speed: 30, visual: 'orb', size: 0.7 })] },
      { anim: 'cast', dur: 0.55, hitAt: 0.45, stamina: 6, effects: [bolt(1.2, { homing: true, speed: 30, visual: 'orb' })] },
    ],
    heavy: { anim: 'channel', dur: 0.9, hitAt: 0.5, stamina: 14, effects: [{ kind: 'aoe', radius: 5, damage: 1.8, at: 'self', knock: 7, dtype: 'magic', visual: 'void', posture: 20 }] },
  },
};

/** Oar used before choosing a class. */
export const OAR: WeaponTypeDef = {
  id: 'sword', name: 'Broken oar', model: 'oar', ranged: false, canBlock: true,
  light: [
    { anim: 'attack1', dur: 0.55, hitAt: 0.42, stamina: 9, lunge: 0.5, effects: [melee(2.4, 70, 1.0)] },
    { anim: 'attack2', dur: 0.6, hitAt: 0.42, stamina: 9, lunge: 0.5, effects: [melee(2.4, 75, 1.1)] },
  ],
  heavy: { anim: 'heavy', dur: 0.9, hitAt: 0.55, stamina: 20, lunge: 0.8, effects: [melee(2.6, 90, 1.8, 24)] },
};

export interface ClassWeaponLayer {
  finisher: AttackDef & { name: string; desc: string };
  heavy?: AttackDef & { name: string; desc: string };
  /** replaces the light attacks entirely (e.g. Stalker throws daggers instead of stabbing) */
  light?: AttackDef[];
  /** model override (Starcaller's bow is a starbow) */
  model?: NonNullable<Appearance['weapon']>;
}

/** weaponType × class → class-specific finisher / heavy. */
export const CLASS_WEAPON: Partial<Record<ClassId, Partial<Record<WeaponType, ClassWeaponLayer>>>> = {
  myrmidon: {
    sword: { finisher: { name: 'Shieldbreaker', desc: 'Overhead chop that wrecks posture.', anim: 'attack3', dur: 0.72, hitAt: 0.52, stamina: 12, lunge: 1.0, effects: [melee(2.7, 55, 1.5, 34, { knock: 3 })] } },
    spear: {
      finisher: { name: 'Phalanx Drive', desc: 'Lunging thrust that pushes the target back.', anim: 'thrust', dur: 0.7, hitAt: 0.42, stamina: 12, lunge: 2.2, effects: [melee(3.8, 30, 1.6, 26, { knock: 5 })] },
      heavy: { name: 'Hoplite Sweep', desc: 'Wide spear sweep that knocks foes down.', anim: 'heavy', dur: 0.95, hitAt: 0.58, stamina: 22, effects: [melee(3.6, 160, 1.8, 30, { knock: 6 })] },
    },
    greatsword: { finisher: { name: 'Titan Cleave', desc: 'Ground-shaking slam.', anim: 'slam', dur: 1.0, hitAt: 0.52, stamina: 18, effects: [{ kind: 'aoe', radius: 3.6, damage: 2.0, at: 'forward', offset: 2.2, posture: 34, knock: 5, visual: 'earth' }] } },
  },
  runeblade: {
    sword: { finisher: { name: 'Rune Edge', desc: 'Inscribed slash that sends a rune wave forward.', anim: 'attack3', dur: 0.7, hitAt: 0.5, stamina: 12, lunge: 0.8, rune: 2, effects: [melee(2.7, 60, 1.3, 14, { dtype: 'magic' }), { kind: 'projectile', speed: 26, range: 9, damage: 0.8, radius: 0.9, pierce: true, dtype: 'magic', visual: 'rune' }] } },
    spear: { finisher: { name: 'Glyph Lance', desc: 'Thrust that fires a rune bolt.', anim: 'thrust', dur: 0.66, hitAt: 0.42, stamina: 12, lunge: 1.4, rune: 2, effects: [melee(3.6, 30, 1.3, 14), { kind: 'projectile', speed: 40, range: 18, damage: 0.9, radius: 0.5, dtype: 'magic', visual: 'rune' }] } },
    greatsword: { finisher: { name: 'Runequake', desc: 'Slam that erupts runes around you.', anim: 'slam', dur: 1.0, hitAt: 0.52, stamina: 18, rune: 3, effects: [{ kind: 'aoe', radius: 4, damage: 1.8, at: 'self', posture: 24, dtype: 'magic', visual: 'rune' }] } },
    daggers: {
      finisher: { name: 'Rune Flurry', desc: 'Three-cut flurry that builds charge fast.', anim: 'attack3', dur: 0.6, hitAt: 0.45, stamina: 10, lunge: 0.8, rune: 2, effects: [melee(2.2, 70, 0.55, 6, { hits: 3, dtype: 'magic' })] },
      heavy: { name: 'Sigil Pierce', desc: 'Dash-stab that leaves a burning rune.', anim: 'thrust', dur: 0.7, hitAt: 0.45, stamina: 18, lunge: 3.2, rune: 2, effects: [melee(2.4, 40, 1.8, 12), { kind: 'trap', radius: 2.5, damage: 0.9, duration: 6, visual: 'rune' }] },
    },
  },
  stalker: {
    bow: {
      finisher: { name: 'Moon Volley', desc: 'Three silver arrows in a fan.', anim: 'shoot', dur: 0.66, hitAt: 0.6, stamina: 8, effects: [arrow(0.9, { count: 3, spread: 14 })] },
      heavy: { name: 'Charged Arrow', desc: 'Hold to draw a heavy arrow that staggers.', anim: 'shoot', dur: 1.0, hitAt: 0.62, stamina: 16, effects: [arrow(2.8, { speed: 85, range: 90, posture: 22, size: 1.3 })] },
    },
    daggers: {
      light: [
        { anim: 'throw', dur: 0.38, hitAt: 0.45, stamina: 5, effects: [{ kind: 'projectile', speed: 46, range: 34, damage: 0.75, radius: 0.35, visual: 'knife', gravity: 2 }] },
        { anim: 'throw', dur: 0.38, hitAt: 0.45, stamina: 5, effects: [{ kind: 'projectile', speed: 46, range: 34, damage: 0.75, radius: 0.35, visual: 'knife', gravity: 2 }] },
        { anim: 'throw', dur: 0.4, hitAt: 0.45, stamina: 5, effects: [{ kind: 'projectile', speed: 46, range: 34, damage: 0.8, radius: 0.35, visual: 'knife', gravity: 2 }] },
      ],
      finisher: { name: 'Fan of Knives', desc: 'Five knives in a wide fan.', anim: 'throw', dur: 0.6, hitAt: 0.45, stamina: 9, effects: [{ kind: 'projectile', speed: 44, range: 26, damage: 0.6, radius: 0.35, visual: 'knife', count: 5, spread: 40, status: 'bleed', statusDur: 4 }] },
      heavy: { name: 'Pinning Knife', desc: 'A heavy knife that slows its target.', anim: 'throw', dur: 0.75, hitAt: 0.5, stamina: 16, effects: [{ kind: 'projectile', speed: 60, range: 40, damage: 1.9, radius: 0.4, visual: 'knife', status: 'slow', statusDur: 3, posture: 14 }] },
    },
  },
  magus: {
    staff: {
      finisher: { name: 'Arcane Lance', desc: 'A piercing lance of force.', anim: 'cast', dur: 0.66, hitAt: 0.5, stamina: 7, effects: [bolt(1.5, { pierce: true, speed: 48, range: 36, visual: 'bolt', size: 1.2 })] },
      heavy: { name: 'Arcane Orb', desc: 'Hold to conjure an exploding orb.', anim: 'channel', dur: 1.05, hitAt: 0.6, stamina: 14, effects: [bolt(2.4, { aoe: 4, size: 2, speed: 22 })] },
    },
    orb: {
      finisher: { name: 'Prism Ray', desc: 'A fast, piercing ray.', anim: 'cast', dur: 0.55, hitAt: 0.45, stamina: 6, effects: [bolt(1.3, { pierce: true, speed: 70, range: 40, visual: 'bolt' })] },
    },
  },
  starcaller: {
    bow: {
      model: 'starbow',
      finisher: { name: 'Shooting Star', desc: 'A homing star arrow that bursts.', anim: 'shoot', dur: 0.66, hitAt: 0.6, stamina: 8, effects: [{ kind: 'projectile', speed: 40, range: 55, damage: 1.4, radius: 0.5, homing: true, aoe: 2.2, dtype: 'magic', visual: 'star' }] },
      heavy: { name: 'Comet Arrow', desc: 'Charged star arrow that explodes on impact.', anim: 'shoot', dur: 1.0, hitAt: 0.62, stamina: 16, effects: [{ kind: 'projectile', speed: 60, range: 70, damage: 2.4, radius: 0.5, aoe: 3, dtype: 'magic', visual: 'star', size: 1.5, posture: 18 }] },
    },
    staff: {
      finisher: { name: 'Constellation Burst', desc: 'Three homing stars.', anim: 'cast', dur: 0.66, hitAt: 0.5, stamina: 7, effects: [{ kind: 'projectile', speed: 30, range: 34, damage: 0.6, radius: 0.5, homing: true, count: 3, spread: 30, dtype: 'magic', visual: 'star' }] },
      heavy: { name: 'Starfall Rod', desc: 'Calls a star down on your target.', anim: 'channel', dur: 1.0, hitAt: 0.55, stamina: 14, effects: [{ kind: 'aoe', radius: 3.5, damage: 2.4, at: 'target', delay: 0.5, dtype: 'magic', visual: 'star', posture: 20 }] },
    },
    orb: {
      finisher: { name: 'Gravity Mote', desc: 'A slow mote that drags enemies together.', anim: 'cast', dur: 0.6, hitAt: 0.45, stamina: 6, effects: [{ kind: 'aoe', radius: 4.5, damage: 1.0, at: 'target', pull: 6, dtype: 'magic', visual: 'void' }] },
      heavy: { name: 'Nebula', desc: 'A drifting cloud that slows and burns starlight.', anim: 'channel', dur: 0.9, hitAt: 0.5, stamina: 14, effects: [{ kind: 'aoe', radius: 5, damage: 0.4, at: 'target', ticks: 6, interval: 0.5, status: 'slow', statusDur: 1.2, dtype: 'magic', visual: 'star' }] },
    },
  },
};
