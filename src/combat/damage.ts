import { COMBAT } from '../data/combat';
import type { DamageType, Mods } from '../data/types';
import type { Actor, AttackerStats } from './Actor';

const PHYS: DamageType[] = ['physical'];

/** Sum a list of Mods into one (numbers add, onHit/special lists concatenate). */
export function sumMods(list: (Mods | undefined)[]): Mods {
  const out: Mods = { stats: {}, abilityDamage: {}, abilityCdr: {}, special: [] };
  const onHits: NonNullable<Mods['onHit']>[] = [];
  for (const m of list) {
    if (!m) continue;
    for (const [k, v] of Object.entries(m)) {
      if (typeof v === 'number') (out as Record<string, number>)[k] = ((out as Record<string, number>)[k] ?? 0) + v;
    }
    if (m.stats) for (const [k, v] of Object.entries(m.stats)) (out.stats as Record<string, number>)[k] = ((out.stats as Record<string, number>)[k] ?? 0) + (v ?? 0);
    if (m.abilityDamage) for (const [k, v] of Object.entries(m.abilityDamage)) out.abilityDamage![k] = (out.abilityDamage![k] ?? 0) + v;
    if (m.abilityCdr) for (const [k, v] of Object.entries(m.abilityCdr)) out.abilityCdr![k] = (out.abilityCdr![k] ?? 0) + v;
    if (m.special) out.special!.push(...m.special);
    if (m.onHit) onHits.push(m.onHit);
  }
  (out as Mods & { onHits?: typeof onHits }).onHits = onHits;
  return out;
}

export function onHitsOf(m: Mods): NonNullable<Mods['onHit']>[] {
  return (m as Mods & { onHits?: NonNullable<Mods['onHit']>[] }).onHits ?? (m.onHit ? [m.onHit] : []);
}

export function hasSpecial(m: Mods, s: string): boolean { return !!m.special?.includes(s); }
export function specialCount(m: Mods, s: string): number { return m.special?.filter((x) => x === s).length ?? 0; }

export interface DamageOpts {
  dtype: DamageType;
  ranged: boolean;
  ability?: string;
  /** extra multiplier from the caller (rune charge, overcharge, momentum, backstab…) */
  bonus?: number;
  /** distance to target (Keen Eye, far damage) */
  distance?: number;
  /** guaranteed crit chance bonus (0..1) */
  critBonus?: number;
  night?: boolean;
}

/** base damage × stat scaling × bonuses × crit × target vulnerability × armour */
export function computeDamage(att: AttackerStats, mult: number, target: Actor | null, o: DamageOpts): { amount: number; crit: boolean } {
  const m = att.mods;
  const magic = !PHYS.includes(o.dtype);
  // stat scaling
  let scale: number;
  if (att.hybrid) scale = (att.stats.might + att.stats.arcana) * 0.5 * 1.1;
  else if (magic) scale = att.stats.arcana;
  else if (o.ranged) scale = att.stats.finesse * 0.7 + att.stats.might * 0.3;
  else scale = att.stats.might;
  let dmg = att.power * mult * (1 + scale * COMBAT.statScale);

  let pct = (m.damagePct ?? 0) + (magic ? m.magicPct ?? 0 : m.physicalPct ?? 0) + (o.ranged ? m.rangedPct ?? 0 : m.meleePct ?? 0);
  if (o.ability) pct += m.abilityDamage?.[o.ability] ?? 0;
  if (att.aerial) pct += m.aerialPct ?? 0;
  if (target && target.maxHp > 0 && target.hp / target.maxHp < 0.5) pct += (m.vsLowHpPct ?? 0) * (target.hp / target.maxHp < 0.3 ? 1 : 0.5);
  if (o.distance !== undefined && o.distance > 20 && hasSpecial(m, 'far_damage')) pct += 15;
  if (o.night && hasSpecial(m, 'night_damage')) pct += 12;
  if (target?.statuses.has('curse') && hasSpecial(m, 'curse_bonus')) pct += 15;
  dmg *= 1 + pct / 100;
  dmg *= o.bonus ?? 1;

  // target vulnerability
  if (target) {
    dmg *= 1 + 0.08 * target.statuses.stacks('curse');
    if (target.statuses.has('mark') && target.statuses.list.get('mark')?.src === att.id) dmg *= 1 + COMBAT.markBonus;
    if (target.posture >= target.maxPosture && target.maxPosture > 0) dmg *= 1 + COMBAT.staggerVuln;
  }
  // crit
  let critChance = COMBAT.critBase + att.stats.finesse * COMBAT.critPerFinesse + (m.critChance ?? 0) / 100 + (o.critBonus ?? 0);
  if (o.distance !== undefined && o.distance > 15 && hasSpecial(m, 'keen_eye')) critChance += 0.15;
  const crit = Math.random() < critChance;
  if (crit) dmg *= COMBAT.critMult + (m.critDmgPct ?? 0) / 100 + (o.night && hasSpecial(m, 'night_crit') ? 0.25 : 0);
  // empower / shaken
  return { amount: Math.max(1, dmg), crit };
}

/** Victim-side mitigation: armour against the attacker's level, damage-taken modifiers. */
export function mitigate(amount: number, armor: number, attackerLevel: number, dtype: DamageType, takenPct: number, physTakenPct: number): number {
  const red = armor / (armor + COMBAT.armorK + COMBAT.armorPerLevel * attackerLevel);
  let d = amount * (1 - red * (dtype === 'physical' ? 1 : 0.6));
  d *= 1 + takenPct / 100;
  if (dtype === 'physical') d *= 1 + physTakenPct / 100;
  return Math.max(1, d);
}
