import type { StatId } from './types';

/** Combat tuning. Everything here is exposed in the F1 dev panel. */
export const COMBAT = {
  /** perfect parry window after tapping block (s) */
  parryWindow: 0.15,
  /** spamming parry shrinks the window: repeated taps inside this time get no window */
  parryLockout: 0.55,
  /** fraction of damage that gets through a block */
  blockThrough: 0.2,
  /** stamina lost per point of blocked damage */
  blockStamina: 0.55,
  /** posture added to the blocker per point of blocked damage */
  blockPosture: 0.8,
  /** posture dealt to an attacker whose swing is parried */
  parryPosture: 38,
  /** seconds a guard-broken (full posture) character is stunned */
  guardBreakStun: 1.6,
  /** extra damage taken while guard-broken */
  staggerVuln: 0.3,
  /** posture recovery per second once it starts to recover */
  postureRegen: 16,
  postureRegenDelay: 1.6,
  /** heavy attack: hold LMB this long to commit to a heavy */
  heavyHold: 0.3,
  critBase: 0.05,
  critPerFinesse: 0.0035,
  critMult: 1.6,
  /** each stat point adds this much to the damage it scales */
  statScale: 0.022,
  /** armor → reduction: armor / (armor + armorK + armorPerLevel * attackerLevel) */
  armorK: 50,
  armorPerLevel: 7,
  /** hit-stop durations (s) */
  hitStop: { light: 0.045, heavy: 0.09, crit: 0.07, parry: 0.14 },
  /** player-vs-player damage multiplier (keeps fights from ending in two hits) */
  pvpDamage: 0.55,
  petPvpDamage: 0.5,
  /** knockback impulse scale */
  knock: 1,
  /** max Rune Charge (Runeblade) */
  runeMax: 5,
  /** Hunter's Mark bonus */
  markBonus: 0.1,
  /** respawn invulnerability (s) */
  spawnShield: 4,
};

/** Derived vitals from level and stats. */
export const VITALS = {
  hp: (level: number, vigor: number): number => Math.round(110 + level * 7 + vigor * 9),
  mana: (level: number, spirit: number, arcana: number): number => Math.round(70 + level * 0.8 + spirit * 2.4 + arcana * 0.8),
  manaRegen: (spirit: number): number => 3.2 + spirit * 0.1,
  stamina: (fortitude: number): number => Math.round(100 + fortitude * 0.6),
  posture: (fortitude: number): number => Math.round(100 + fortitude * 1.6),
  armorFromFortitude: (fortitude: number): number => fortitude * 0.9,
};

/** Which stats scale which damage types. */
export const SCALING: Record<'melee' | 'ranged' | 'magic', StatId[]> = {
  melee: ['might'],
  ranged: ['finesse'],
  magic: ['arcana'],
};

/** Enemy level scaling. */
export const ENEMY_SCALE = {
  hp: (base: number, level: number): number => base * (1 + 0.17 * (level - 1)),
  dmg: (base: number, level: number): number => base * (1 + 0.115 * (level - 1)),
  armor: (level: number): number => 4 + level * 2.2,
  /** per extra nearby player, bosses gain this much HP (multiplicative-add) */
  bossHpPerPlayer: 0.65,
  bossDmgPerPlayer: 0.08,
  /** party scaling for normal enemies */
  hpPerPlayer: 0.25,
};
