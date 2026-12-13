/** Shared content types. Everything in /data is typed against these. */
import type { RGB } from './zones';

export type ClassId = 'myrmidon' | 'stalker' | 'magus' | 'runeblade' | 'starcaller';
export const CLASS_IDS: ClassId[] = ['myrmidon', 'stalker', 'magus', 'runeblade', 'starcaller'];
export type StatId = 'vigor' | 'might' | 'arcana' | 'finesse' | 'fortitude' | 'spirit';
export const STAT_IDS: StatId[] = ['vigor', 'might', 'arcana', 'finesse', 'fortitude', 'spirit'];
export type StatusId =
  | 'burn' | 'chill' | 'freeze' | 'poison' | 'bleed' | 'slow' | 'stun' | 'curse' | 'shield'
  | 'mark' | 'shaken' | 'haste' | 'empower' | 'regen' | 'invisible' | 'taunt' | 'reverse' | 'fortify';
export type DamageType = 'physical' | 'magic' | 'fire' | 'frost' | 'storm' | 'poison' | 'holy' | 'void';
export type WeaponType = 'sword' | 'spear' | 'greatsword' | 'bow' | 'daggers' | 'staff' | 'orb';
export type OffhandType = 'shield' | 'quiver' | 'tome' | 'runestone' | 'astrolabe';
export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'mythic';
export const RARITIES: Rarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic'];
export const RARITY_COLOR: Record<Rarity, string> = {
  common: '#a9a39a', uncommon: '#7fbf5a', rare: '#5aa4e6', epic: '#b07ae8', legendary: '#f0a640', mythic: '#e8524a',
};
export type EquipSlot = 'helmet' | 'chest' | 'legs' | 'weapon' | 'offhand' | 'trinket1' | 'trinket2';
export const EQUIP_SLOTS: EquipSlot[] = ['helmet', 'chest', 'legs', 'weapon', 'offhand', 'trinket1', 'trinket2'];

/** Conditions that decide whether an ability/passive/recipe/dialogue option is available. */
export interface UnlockRule {
  class?: ClassId | ClassId[];
  path?: string;
  minLevel?: number;
  requiresChoice?: string;
  requiresFlag?: string;
  /** flag that must NOT be set */
  forbidsFlag?: string;
  requiresSecret?: string;
  /** must appear in the character's unlock list (scrolls, glory shop, secrets) */
  requiresUnlock?: string;
  requiresQuest?: string;
}

/** Numeric modifiers a passive (or item passive) grants. All optional, all additive percentages unless noted. */
export interface Mods {
  damagePct?: number;
  physicalPct?: number;
  magicPct?: number;
  postureDmgPct?: number;
  blockCostPct?: number;
  dmgTakenPct?: number;
  physTakenPct?: number;
  critChance?: number;
  critDmgPct?: number;
  manaRegenPct?: number;
  staminaRegenPct?: number;
  attackSpeedPct?: number;
  lifestealPct?: number;
  cdrPct?: number;
  moveSpeedPct?: number;
  healPct?: number;
  xpPct?: number;
  maxHpPct?: number;
  manaCostPct?: number;
  aerialPct?: number;
  rangedPct?: number;
  meleePct?: number;
  vsLowHpPct?: number;
  onHit?: { status: StatusId; chance: number; duration?: number; magnitude?: number };
  stats?: Partial<Record<StatId, number>>;
  /** per-ability tuning: abilityId -> percentage bonus */
  abilityDamage?: Record<string, number>;
  abilityCdr?: Record<string, number>;
  /** behaviour hooks implemented in code (kept few and named) */
  special?: string[];
}

export type FxVisual = 'slash' | 'arrow' | 'bolt' | 'knife' | 'star' | 'orb' | 'rune' | 'fire' | 'ice' | 'storm' | 'void' | 'holy' | 'poison' | 'water' | 'shadow' | 'earth' | 'wind' | 'blood';

export type Effect =
  | { kind: 'melee'; range: number; arc: number; damage: number; posture?: number; status?: StatusId; statusDur?: number; knock?: number; dtype?: DamageType; hits?: number; visual?: FxVisual }
  | { kind: 'projectile'; speed: number; range: number; damage: number; radius?: number; pierce?: boolean; count?: number; spread?: number; homing?: boolean; status?: StatusId; statusDur?: number; aoe?: number; dtype?: DamageType; gravity?: number; posture?: number; visual?: FxVisual; size?: number; knock?: number }
  | { kind: 'aoe'; radius: number; damage: number; at: 'self' | 'target' | 'forward'; offset?: number; delay?: number; status?: StatusId; statusDur?: number; pull?: number; knock?: number; dtype?: DamageType; ticks?: number; interval?: number; posture?: number; visual?: FxVisual; unblockable?: boolean }
  | { kind: 'dash'; distance: number; iframes?: boolean; damage?: number; trail?: boolean; back?: boolean; visual?: FxVisual; status?: StatusId; statusDur?: number }
  | { kind: 'teleport'; distance: number; toTarget?: boolean; recall?: number; behind?: boolean }
  | { kind: 'leap'; distance: number; radius: number; damage: number; height?: number; posture?: number; visual?: FxVisual; status?: StatusId; statusDur?: number }
  | { kind: 'buff'; status: StatusId; duration: number; magnitude?: number; radius?: number; target?: 'self' | 'allies' | 'enemy' | 'enemies' }
  | { kind: 'heal'; amount: number; radius?: number; revive?: boolean; pct?: boolean }
  | { kind: 'shield'; amount: number; duration: number; radius?: number }
  | { kind: 'summon'; summon: 'wolf' | 'star' | 'beast' | 'sapling' | 'skeleton' | 'spirit' | 'rune'; count: number; duration: number; power?: number }
  | { kind: 'chain'; jumps: number; range: number; damage: number; status?: StatusId; statusDur?: number; dtype?: DamageType; visual?: FxVisual }
  | { kind: 'barrier'; radius: number; duration: number; blocksProjectiles?: boolean }
  | { kind: 'strike_chain'; hits: number; range: number; damage: number; visual?: FxVisual }
  | { kind: 'trap'; radius: number; damage: number; duration: number; status?: StatusId; statusDur?: number; visual?: FxVisual }
  | { kind: 'swap'; range: number }
  | { kind: 'resource'; rune?: number; stamina?: number; mana?: number };

/** A swing, shot or cast: timing plus the effects it fires at `hitAt` (fraction of `dur`). */
export interface AttackDef {
  name?: string;
  anim: 'attack1' | 'attack2' | 'attack3' | 'heavy' | 'thrust' | 'cast' | 'shoot' | 'throw' | 'slam' | 'channel';
  dur: number;
  hitAt: number;
  stamina?: number;
  /** forward step during the swing (m) */
  lunge?: number;
  effects: Effect[];
  /** Runeblade Rune Charge gained on hit */
  rune?: number;
}

export type AbilityKind = 'active' | 'ultimate' | 'passive';

export interface AbilityDef {
  id: string;
  name: string;
  desc: string;
  kind: AbilityKind;
  cls?: ClassId;
  path?: string;
  mana?: number;
  cooldown?: number;
  /** seconds of wind-up before effects fire */
  cast?: number;
  anim?: AttackDef['anim'];
  effects?: Effect[];
  /** passives: modifiers that apply while equipped (or always for signature/base passives) */
  mods?: Mods;
  color: RGB;
  icon: string;
  unlock: UnlockRule;
  /** where it comes from, shown in the skill tree Relics tab */
  source?: 'class' | 'path' | 'tier' | 'story' | 'secret' | 'pvp' | 'scroll' | 'minor';
  /** consumes Rune Charge for bonus damage (Runeblade) */
  runeSpender?: boolean;
  /** Runeblade/other resource gain on use */
  pvpOnly?: boolean;
}

export interface ItemStatsRange { [stat: string]: [number, number] }

export interface ItemDef {
  id: string;
  name: string;
  kind: 'weapon' | 'offhand' | 'armor' | 'trinket' | 'material' | 'gem' | 'consumable' | 'scroll' | 'bait' | 'key';
  slot?: 'helmet' | 'chest' | 'legs' | 'weapon' | 'offhand' | 'trinket';
  weaponType?: WeaponType;
  offhandType?: OffhandType;
  /** offhands (and some boss gear) are class-locked */
  classLock?: ClassId[];
  rarity: Rarity;
  level: number;
  /** base stat ranges rolled on creation */
  stats?: ItemStatsRange;
  damage?: [number, number];
  armor?: [number, number];
  passive?: string;
  desc?: string;
  icon: string;
  stack?: number;
  value: number;
  bossOnly?: boolean;
  /** gem data */
  gem?: { stat?: StatId; amount?: number; tier: number; family: string; passive?: string };
  /** colour of the glowing part of the model */
  tint?: RGB;
  /** offhand flavour (tower shield, buckler, talisman, parrying dagger) */
  variant?: string;
  /** consumable effect */
  use?: { heal?: number; mana?: number; stamina?: number; buff?: StatusId; duration?: number; teachUnlock?: string; teachRecipe?: string; bait?: number };
}

export interface ItemInstance {
  uid: string;
  def: string;
  rarity: Rarity;
  qty: number;
  stats: Record<string, number>;
  sockets: (string | null)[];
  passive?: string;
  location: 'bag' | 'bank' | 'equipped';
  slot?: EquipSlot;
}
