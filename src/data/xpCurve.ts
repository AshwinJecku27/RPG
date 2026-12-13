/**
 * XP needed to go from level L to L+1. Tuned so:
 *  - Lv 20 lands around 2–3 h of normal play (~2,400 XP/h early)
 *  - Lv 100 lands around 30–40 h total.
 * A typical enemy at your level gives ~ (20 + 6 * level) XP; bosses ~40x that; quests a lot more.
 */
export const MAX_LEVEL = 100;

export function xpToNext(level: number): number {
  if (level >= MAX_LEVEL) return Infinity;
  const L = level;
  return Math.round(120 + 40 * L + 5 * L * L + 0.035 * L * L * L);
}

export function enemyXp(level: number, elite = false, boss = false): number {
  const base = 20 + 6 * level;
  return Math.round(base * (boss ? 45 : elite ? 4 : 1));
}

/** Level catch-up: below the highest online level you gain up to +100% XP. */
export function catchUpBonus(myLevel: number, highestOnline: number): number {
  const gap = Math.max(0, highestOnline - myLevel);
  return Math.min(1, gap * 0.08);
}

/** Partying with someone higher than you gives a bonus, never a penalty. */
export function partyBonus(myLevel: number, partyLevels: number[]): number {
  if (!partyLevels.length) return 0;
  const top = Math.max(...partyLevels);
  return top > myLevel ? Math.min(0.5, (top - myLevel) * 0.04) : 0.1;
}

/** Stat points per level. */
export const STAT_POINTS_PER_LEVEL = 3;
/** Levels at which a path tier choice happens. */
export const TIER_LEVELS = [30, 40, 50, 60, 70, 80, 90, 100];
/** Minor nodes every 5 levels between tiers (25, 35, ...). */
export const MINOR_NODE_LEVELS = [5, 15, 25, 35, 45, 55, 65, 75, 85, 95];
