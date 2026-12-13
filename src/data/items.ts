import type { ClassId, ItemDef, Mods, OffhandType, Rarity, WeaponType } from './types';
import type { RGB } from './zones';

/** Named item passives. Rare+ items may roll a minor one; Legendary/Mythic items carry fixed ones. */
export interface ItemPassive { id: string; name: string; desc: string; mods: Mods; tier: 'minor' | 'major' | 'mythic' }

const IP = (id: string, name: string, desc: string, mods: Mods, tier: ItemPassive['tier'] = 'minor'): ItemPassive => ({ id, name, desc, mods, tier });
export const ITEM_PASSIVES: Record<string, ItemPassive> = Object.fromEntries([
  IP('ip_keen', 'Keen', '+4% crit chance.', { critChance: 4 }),
  IP('ip_sturdy', 'Sturdy', '−4% damage taken.', { dmgTakenPct: -4 }),
  IP('ip_swift', 'Swift', '+4% movement speed.', { moveSpeedPct: 4 }),
  IP('ip_vampiric', 'Vampiric', '+2% lifesteal.', { lifestealPct: 2 }),
  IP('ip_quick', 'Quick', '+5% attack speed.', { attackSpeedPct: 5 }),
  IP('ip_focused', 'Focused', '+5% cooldown reduction.', { cdrPct: 5 }),
  IP('ip_flowing', 'Flowing', '+12% mana regeneration.', { manaRegenPct: 12 }),
  IP('ip_heavy', 'Heavy', '+8% posture damage.', { postureDmgPct: 8 }),
  IP('ip_vital', 'Vital', '+5% max HP.', { maxHpPct: 5 }),
  IP('ip_burning', 'Burning', 'Hits have a 10% chance to Burn.', { onHit: { status: 'burn', chance: 0.1, duration: 3 } }),
  IP('ip_chilling', 'Chilling', 'Hits have a 10% chance to Chill.', { onHit: { status: 'chill', chance: 0.1, duration: 3 } }),
  IP('ip_venomous', 'Venomous', 'Hits have a 10% chance to Poison.', { onHit: { status: 'poison', chance: 0.1, duration: 4 } }),
  // major (legendary)
  IP('ip_tyrant', 'Tyrant', '+10% damage, +10% posture damage.', { damagePct: 10, postureDmgPct: 10 }, 'major'),
  IP('ip_sentinel', 'Sentinel', '−10% damage taken, +6% max HP.', { dmgTakenPct: -10, maxHpPct: 6 }, 'major'),
  IP('ip_archmage', 'Archmage', '+12% magic damage, +8% cooldown reduction.', { magicPct: 12, cdrPct: 8 }, 'major'),
  IP('ip_hawkeye', 'Hawkeye', '+12% ranged damage, +5% crit.', { rangedPct: 12, critChance: 5 }, 'major'),
  IP('ip_bloodbound', 'Bloodbound', '+5% lifesteal, +5% damage.', { lifestealPct: 5, damagePct: 5 }, 'major'),
  IP('ip_windrunner', 'Windrunner', '+10% movement speed, +20% stamina regen.', { moveSpeedPct: 10, staminaRegenPct: 20 }, 'major'),
  // mythic (boss uniques)
  IP('mp_grove', 'Grove’s Embrace', 'Slowly regenerate health; +10% healing received.', { healPct: 10, special: ['slow_regen'] }, 'mythic'),
  IP('mp_thorns', 'Bramble Heart', 'Reflect 15% of melee damage taken.', { special: ['thorns'] }, 'mythic'),
  IP('mp_herald', 'Herald’s Toll', 'Kills restore 10% mana and grant Haste.', { special: ['kill_mana', 'kill_haste'] }, 'mythic'),
  IP('mp_deathless', 'Deathless Vow', 'Once per minute, survive a killing blow at 1 HP.', { special: ['cheat_death'] }, 'mythic'),
  IP('mp_siren', 'Drowned Song', 'Hits have a 15% chance to Slow; +10% magic damage.', { magicPct: 10, onHit: { status: 'slow', chance: 0.15, duration: 2 } }, 'mythic'),
  IP('mp_tide', 'Tidewalker', '+12% movement speed; dodging costs 25% less stamina.', { moveSpeedPct: 12, special: ['cheap_dodge'] }, 'mythic'),
  IP('mp_magma', 'Magma Core', 'Hits Burn; +12% fire and physical damage.', { physicalPct: 12, magicPct: 12, onHit: { status: 'burn', chance: 0.35, duration: 3 } }, 'mythic'),
  IP('mp_colossus', 'Colossal Frame', '+15% max HP, +15% posture damage.', { maxHpPct: 15, postureDmgPct: 15 }, 'mythic'),
  IP('mp_bull', 'Bull’s Fury', 'Sprinting builds a charge that boosts your next hit by 40%; +8% damage.', { damagePct: 8, special: ['momentum'] }, 'mythic'),
  IP('mp_maze', 'Labyrinth Mind', '+15% cooldown reduction.', { cdrPct: 15 }, 'mythic'),
  IP('mp_storm', 'Eye of the Storm', 'Crits call lightning on the target; +8% crit chance.', { critChance: 8, special: ['crit_lightning'] }, 'mythic'),
  IP('mp_feather', 'Harpy Plume', '+15% movement speed and +25% aerial damage.', { moveSpeedPct: 15, aerialPct: 25 }, 'mythic'),
  IP('mp_titan', 'Titanblood', '+15% damage, −10% damage taken.', { damagePct: 15, dmgTakenPct: -10 }, 'mythic'),
  IP('mp_seal', 'Broken Seal', 'Abilities have a 15% chance to cost no mana and reset instantly.', { special: ['free_cast', 'reset_chance'] }, 'mythic'),
  IP('mp_erased', 'Unwritten', '+20% damage, +20% crit damage, +10% crit chance.', { damagePct: 20, critDmgPct: 20, critChance: 10 }, 'mythic'),
  IP('mp_sixth', 'Name of the Sixth', 'Everything you do is 12% stronger: damage, healing, speed.', { damagePct: 12, healPct: 12, moveSpeedPct: 12, attackSpeedPct: 12 }, 'mythic'),
].map((p) => [p.id, p]));

export const MINOR_PASSIVES = Object.values(ITEM_PASSIVES).filter((p) => p.tier === 'minor').map((p) => p.id);

/** Rarity multipliers for rolled stats, armor and weapon damage; sockets by rarity. */
export const RARITY_INFO: Record<Rarity, { mult: number; sockets: [number, number]; passiveChance: number; statLines: number }> = {
  common: { mult: 1, sockets: [0, 0], passiveChance: 0, statLines: 1 },
  uncommon: { mult: 1.15, sockets: [0, 1], passiveChance: 0, statLines: 2 },
  rare: { mult: 1.32, sockets: [1, 1], passiveChance: 0.5, statLines: 2 },
  epic: { mult: 1.5, sockets: [1, 2], passiveChance: 1, statLines: 3 },
  legendary: { mult: 1.72, sockets: [2, 3], passiveChance: 1, statLines: 3 },
  mythic: { mult: 1.95, sockets: [3, 3], passiveChance: 1, statLines: 4 },
};

/** Weapon damage at a given level (average), before rarity. */
export const weaponPower = (level: number): number => 10 + level * 2.6;
export const armorValue = (level: number, slot: 'helmet' | 'chest' | 'legs'): number => (3 + level * 1.1) * (slot === 'chest' ? 1.6 : slot === 'legs' ? 1.25 : 1);

const ITEMS: ItemDef[] = [];
const add = (d: ItemDef): void => { ITEMS.push(d); };

// ---------------------------------------------------------------- weapons (generated tiers)
const TIERS: { suffix: string; rarity: Rarity; level: number; prefix: string; tint?: RGB }[] = [
  { suffix: 'common', rarity: 'common', level: 1, prefix: 'Driftwood' },
  { suffix: 'bronze', rarity: 'uncommon', level: 10, prefix: 'Bronze' },
  { suffix: 'iron', rarity: 'rare', level: 25, prefix: 'Iron', tint: [0.75, 0.8, 0.88] },
  { suffix: 'orichalcum', rarity: 'epic', level: 45, prefix: 'Orichalcum', tint: [1.0, 0.62, 0.3] },
  { suffix: 'starmetal', rarity: 'legendary', level: 70, prefix: 'Starmetal', tint: [0.6, 0.85, 1.0] },
];
const WNAMES: Record<WeaponType, string> = { sword: 'Xiphos', spear: 'Dory', greatsword: 'Greatblade', daggers: 'Twin Daggers', bow: 'Longbow', staff: 'Staff', orb: 'Orb' };
const WSTAT: Record<WeaponType, string[]> = {
  sword: ['might', 'finesse'], spear: ['might', 'fortitude'], greatsword: ['might', 'vigor'], daggers: ['finesse', 'might'],
  bow: ['finesse', 'might'], staff: ['arcana', 'spirit'], orb: ['arcana', 'finesse'],
};
const WICON: Record<WeaponType, string> = { sword: 'sword', spear: 'spear', greatsword: 'greatsword', daggers: 'dagger', bow: 'bow', staff: 'staff', orb: 'orb' };
for (const wt of Object.keys(WNAMES) as WeaponType[]) {
  for (const t of TIERS) {
    const p = weaponPower(t.level);
    const name = t.suffix === 'common' ? (wt === 'staff' ? 'Driftwood Staff' : wt === 'orb' ? 'Sea-glass Orb' : wt === 'bow' ? 'Hunting Bow' : `Worn ${WNAMES[wt]}`) : `${t.prefix} ${WNAMES[wt]}`;
    add({
      id: `w_${wt}_${t.suffix}`, name, kind: 'weapon', slot: 'weapon', weaponType: wt, rarity: t.rarity, level: t.level,
      damage: [Math.round(p * 0.88), Math.round(p * 1.12)], stats: Object.fromEntries(WSTAT[wt].map((s, i) => [s, [1 + Math.floor(t.level / (i ? 6 : 4)), 3 + Math.floor(t.level / (i ? 4 : 2.5))]])),
      icon: WICON[wt], value: 8 + t.level * 6, tint: t.tint,
    });
  }
}
// Starcaller's starbow is a bow with a star model
add({ id: 'w_starbow_common', name: 'Star-strung Bow', kind: 'weapon', slot: 'weapon', weaponType: 'bow', rarity: 'common', level: 1, damage: [9, 12], stats: { finesse: [1, 3], arcana: [1, 3] }, icon: 'bow', value: 10, tint: [1, 0.85, 0.45] });

// ---------------------------------------------------------------- offhands (class-locked)
const OFF: Record<OffhandType, { cls: ClassId; name: string; icon: string; stats: string[] }> = {
  shield: { cls: 'myrmidon', name: 'Aspis', icon: 'shield', stats: ['fortitude', 'vigor'] },
  quiver: { cls: 'stalker', name: 'Quiver', icon: 'quiver', stats: ['finesse', 'might'] },
  tome: { cls: 'magus', name: 'Tome', icon: 'tome', stats: ['arcana', 'spirit'] },
  runestone: { cls: 'runeblade', name: 'Runestone', icon: 'runestone', stats: ['arcana', 'might'] },
  astrolabe: { cls: 'starcaller', name: 'Astrolabe', icon: 'astrolabe', stats: ['arcana', 'finesse'] },
};
for (const ot of Object.keys(OFF) as OffhandType[]) {
  const o = OFF[ot];
  for (const t of TIERS) {
    const name = t.suffix === 'common' ? `Battered ${o.name}` : `${t.prefix} ${o.name}`;
    add({
      id: `o_${ot}_${t.suffix}`, name, kind: 'offhand', slot: 'offhand', offhandType: ot, classLock: [o.cls], rarity: t.rarity, level: t.level,
      armor: ot === 'shield' ? [Math.round(2 + t.level * 0.7), Math.round(4 + t.level * 0.9)] : undefined,
      stats: Object.fromEntries(o.stats.map((s, i) => [s, [1 + Math.floor(t.level / (i ? 6 : 4)), 3 + Math.floor(t.level / (i ? 4 : 2.5))]])),
      icon: o.icon, value: 8 + t.level * 6, tint: t.tint,
    });
  }
}
// path-flavoured offhands
const special: ItemDef[] = [
  { id: 'o_buckler', name: 'Warlord’s Buckler', kind: 'offhand', slot: 'offhand', offhandType: 'shield', variant: 'buckler', classLock: ['myrmidon'], rarity: 'rare', level: 30, stats: { might: [6, 12], finesse: [4, 8] }, passive: 'ip_quick', icon: 'shield', value: 300, desc: 'Light and fast. Favoured by Warlords.' },
  { id: 'o_tower_shield', name: 'Tower Shield of Aegis', kind: 'offhand', slot: 'offhand', offhandType: 'shield', variant: 'tower', classLock: ['myrmidon'], rarity: 'epic', level: 40, armor: [30, 40], stats: { fortitude: [10, 18], vigor: [8, 14] }, passive: 'ip_sentinel', icon: 'shield', value: 600, desc: 'A wall you can carry.' },
  { id: 'o_fire_quiver', name: 'Ember Quiver', kind: 'offhand', slot: 'offhand', offhandType: 'quiver', classLock: ['stalker'], rarity: 'rare', level: 30, stats: { finesse: [6, 12] }, passive: 'ip_burning', icon: 'quiver', value: 300, tint: [1, 0.5, 0.2], desc: 'Arrows tipped with Caldera pitch.' },
  { id: 'o_parry_dagger', name: 'Parrying Dagger', kind: 'offhand', slot: 'offhand', offhandType: 'quiver', variant: 'dagger', classLock: ['stalker'], rarity: 'epic', level: 40, stats: { finesse: [10, 16], fortitude: [4, 8] }, passive: 'ip_keen', icon: 'dagger', value: 600, desc: 'For Shadows who fight up close.' },
  { id: 'o_talisman', name: 'Oracle’s Talisman', kind: 'offhand', slot: 'offhand', offhandType: 'tome', variant: 'talisman', classLock: ['magus'], rarity: 'epic', level: 40, stats: { spirit: [10, 18], arcana: [6, 12] }, passive: 'ip_flowing', icon: 'amulet', value: 600, desc: 'Boosts healing and blessings.' },
  { id: 'o_fire_tome', name: 'Tome of Cinders', kind: 'offhand', slot: 'offhand', offhandType: 'tome', classLock: ['magus'], rarity: 'rare', level: 30, stats: { arcana: [8, 14] }, passive: 'ip_burning', icon: 'tome', value: 300, tint: [1, 0.45, 0.2] },
  { id: 'o_storm_rune', name: 'Storm Runestone', kind: 'offhand', slot: 'offhand', offhandType: 'runestone', classLock: ['runeblade'], rarity: 'epic', level: 40, stats: { arcana: [10, 16], might: [8, 12] }, passive: 'ip_focused', icon: 'runestone', value: 600, tint: [0.6, 0.8, 1] },
  { id: 'o_star_chart', name: 'Star Chart of Astraia', kind: 'offhand', slot: 'offhand', offhandType: 'astrolabe', classLock: ['starcaller'], rarity: 'epic', level: 40, stats: { arcana: [10, 16], spirit: [6, 10] }, passive: 'ip_focused', icon: 'astrolabe', value: 600 },
];
for (const sp of special) add(sp);

// ---------------------------------------------------------------- armor (three styles × 3 slots × 5 tiers)
const STYLES = [
  { id: 'bronze', names: ['Helm', 'Cuirass', 'Greaves'], prefixes: ['Leather', 'Bronze', 'Hoplite', 'Orichalcum', 'Starmetal'], stats: ['vigor', 'fortitude', 'might'], armor: 1.25 },
  { id: 'hunter', names: ['Hood', 'Jerkin', 'Leggings'], prefixes: ['Linen', 'Hide', 'Wolfskin', 'Shadowweave', 'Moonhide'], stats: ['finesse', 'vigor', 'might'], armor: 0.95 },
  { id: 'robe', names: ['Circlet', 'Robe', 'Sandals'], prefixes: ['Acolyte', 'Scholar', 'Arcanist', 'Seer', 'Celestial'], stats: ['arcana', 'spirit', 'vigor'], armor: 0.7 },
];
const SLOTS: ('helmet' | 'chest' | 'legs')[] = ['helmet', 'chest', 'legs'];
for (const st of STYLES) {
  TIERS.forEach((t, ti) => {
    SLOTS.forEach((slot, si) => {
      const a = armorValue(t.level, slot) * st.armor;
      add({
        id: `a_${st.id}_${slot}_${t.suffix}`, name: `${st.prefixes[ti]} ${st.names[si]}`, kind: 'armor', slot, rarity: t.rarity, level: t.level,
        armor: [Math.round(a * 0.9), Math.round(a * 1.1)],
        stats: Object.fromEntries(st.stats.slice(0, 2).map((s, i) => [s, [1 + Math.floor(t.level / (i ? 7 : 5)), 2 + Math.floor(t.level / (i ? 5 : 3))]])),
        icon: slot === 'helmet' ? 'helmet' : slot === 'chest' ? 'chest' : 'legs', value: 6 + t.level * 5,
      });
    });
  });
}

// ---------------------------------------------------------------- trinkets
const TR = (id: string, name: string, icon: string, rarity: Rarity, level: number, stats: Record<string, [number, number]>, passive?: string, desc?: string): void =>
  add({ id, name, kind: 'trinket', slot: 'trinket', rarity, level, stats, passive, icon, value: 20 + level * 8, desc });
TR('t_shell_ring', 'Shell Ring', 'ring', 'common', 1, { vigor: [1, 3] });
TR('t_olive_charm', 'Olive Charm', 'amulet', 'uncommon', 8, { spirit: [2, 5], vigor: [1, 3] });
TR('t_bronze_ring', 'Bronze Band', 'ring', 'uncommon', 12, { might: [2, 5] });
TR('t_owl_pendant', 'Owl Pendant', 'amulet', 'rare', 22, { arcana: [4, 8], spirit: [2, 5] });
TR('t_hunters_tooth', "Hunter's Tooth", 'ring', 'rare', 24, { finesse: [4, 8] }, 'ip_keen');
TR('t_iron_ring', 'Iron Signet', 'ring', 'rare', 28, { fortitude: [4, 8], vigor: [3, 6] });
TR('t_ember_band', 'Ember Band', 'ring', 'epic', 45, { might: [6, 11], arcana: [6, 11] }, 'ip_burning');
TR('t_moon_locket', 'Moon Locket', 'amulet', 'epic', 50, { finesse: [7, 12], spirit: [4, 8] }, 'ip_swift');
TR('t_star_ring', 'Ring of Distant Stars', 'ring', 'legendary', 70, { arcana: [10, 16], finesse: [8, 13] }, 'ip_archmage');
TR('t_war_torc', 'Torc of Areon', 'amulet', 'legendary', 72, { might: [10, 16], vigor: [8, 13] }, 'ip_tyrant');
TR('t_glory_medal', 'Medal of Glory', 'amulet', 'epic', 30, { vigor: [6, 10], might: [4, 8], arcana: [4, 8] }, 'ip_sturdy', 'Awarded by Captain Theron.');

// ---------------------------------------------------------------- mythic boss uniques (cannot be crafted)
const MY = (id: string, name: string, base: Partial<ItemDef>, passive: string, desc: string): void =>
  add({ id, name, rarity: 'mythic', bossOnly: true, passive, desc, value: 2000, icon: 'sword', kind: 'weapon', level: 15, ...base } as ItemDef);
MY('m_grove_staff', 'Rootheart Staff', { kind: 'weapon', slot: 'weapon', weaponType: 'staff', level: 15, damage: [62, 78], stats: { arcana: [10, 16], spirit: [8, 12] }, icon: 'staff', tint: [0.4, 0.9, 0.35] }, 'mp_grove', 'Still grows, even cut from the Mother.');
MY('m_bramble_mail', 'Bramble Mail', { kind: 'armor', slot: 'chest', level: 15, armor: [40, 50], stats: { vigor: [10, 14], fortitude: [8, 12] }, icon: 'chest' }, 'mp_thorns', 'Living thorns grown into bronze.');
MY('m_herald_blade', 'Herald’s Toll', { kind: 'weapon', slot: 'weapon', weaponType: 'greatsword', level: 25, damage: [90, 110], stats: { might: [14, 20], vigor: [8, 12] }, icon: 'greatsword', tint: [0.55, 0.45, 0.85] }, 'mp_herald', 'Each kill rings a bell only the dead can hear.');
MY('m_deathless_helm', 'Helm of the Deathless', { kind: 'armor', slot: 'helmet', level: 25, armor: [36, 44], stats: { vigor: [12, 18], fortitude: [8, 12] }, icon: 'helmet' }, 'mp_deathless', 'Its last wearer refused to stay dead.');
MY('m_siren_orb', 'Pearl of the Drowned', { kind: 'weapon', slot: 'weapon', weaponType: 'orb', level: 35, damage: [104, 124], stats: { arcana: [16, 24], spirit: [10, 14] }, icon: 'orb', tint: [0.4, 0.85, 0.95] }, 'mp_siren', 'You can hear the song if you hold it close.');
MY('m_tide_legs', 'Tidewalker Greaves', { kind: 'armor', slot: 'legs', level: 35, armor: [44, 54], stats: { finesse: [14, 20], vigor: [10, 14] }, icon: 'legs' }, 'mp_tide', 'Scales that never dry.');
MY('m_magma_maul', 'Pyrrhos’ Heart', { kind: 'weapon', slot: 'weapon', weaponType: 'greatsword', level: 50, damage: [138, 162], stats: { might: [20, 28], vigor: [12, 18] }, icon: 'greatsword', tint: [1, 0.45, 0.1] }, 'mp_magma', 'A blade quenched in the Colossus’ core.');
MY('m_colossus_plate', 'Colossus Plate', { kind: 'armor', slot: 'chest', level: 50, armor: [90, 104], stats: { fortitude: [18, 26], vigor: [14, 20] }, icon: 'chest' }, 'mp_colossus', 'Basalt slabs that still glow at the seams.');
MY('m_bull_axe', 'Horn of the King', { kind: 'weapon', slot: 'weapon', weaponType: 'spear', level: 60, damage: [160, 186], stats: { might: [22, 30], fortitude: [12, 18] }, icon: 'spear', tint: [0.85, 0.5, 0.25] }, 'mp_bull', 'The King’s own horn, set on a spear.');
MY('m_maze_circlet', 'Circlet of the Maze', { kind: 'armor', slot: 'helmet', level: 60, armor: [50, 60], stats: { arcana: [18, 24], finesse: [12, 16] }, icon: 'helmet' }, 'mp_maze', 'It always knows the way out.');
MY('m_storm_bow', 'Aetheros’ Talon', { kind: 'weapon', slot: 'weapon', weaponType: 'bow', level: 75, damage: [190, 220], stats: { finesse: [24, 32], arcana: [14, 20] }, icon: 'bow', tint: [0.6, 0.85, 1] }, 'mp_storm', 'Strung with a storm.');
MY('m_feather_cloak', 'Harpy Plume Mantle', { kind: 'armor', slot: 'chest', level: 75, armor: [100, 116], stats: { finesse: [20, 28], vigor: [14, 20] }, icon: 'chest' }, 'mp_feather', 'Light as wind, tough as a storm.');
MY('m_titan_sword', 'Seal-Breaker', { kind: 'weapon', slot: 'weapon', weaponType: 'sword', level: 90, damage: [220, 254], stats: { might: [28, 36], arcana: [18, 24] }, icon: 'sword', tint: [1, 0.75, 0.35] }, 'mp_titan', 'Forged from a shard of the Titan’s chains.');
MY('m_titan_ring', 'Seal of Kronaxis', { kind: 'trinket', slot: 'trinket', level: 90, stats: { vigor: [20, 28], might: [14, 20], arcana: [14, 20] }, icon: 'ring' }, 'mp_seal', 'One of the five seals, cracked.');
MY('m_titan_staff', 'Staff of the Deep Vault', { kind: 'weapon', slot: 'weapon', weaponType: 'staff', level: 90, damage: [220, 254], stats: { arcana: [30, 38], spirit: [18, 24] }, icon: 'staff', tint: [1, 0.7, 0.3] }, 'mp_titan', 'Carved from the Vault’s keystone.');
MY('m_sixth_blade', 'The Unwritten Blade', { kind: 'weapon', slot: 'weapon', weaponType: 'sword', level: 100, damage: [260, 300], stats: { might: [32, 40], finesse: [24, 30] }, icon: 'sword', tint: [0.9, 0.9, 1] }, 'mp_erased', 'History forgot this blade. It did not forget you.');
MY('m_sixth_bow', 'Bow of the Erased', { kind: 'weapon', slot: 'weapon', weaponType: 'bow', level: 100, damage: [250, 290], stats: { finesse: [32, 40], arcana: [20, 26] }, icon: 'bow', tint: [0.9, 0.9, 1] }, 'mp_erased', 'Its arrows leave no shadow.');
MY('m_sixth_crown', 'Crown of the Sixth', { kind: 'armor', slot: 'helmet', level: 100, armor: [80, 92], stats: { vigor: [24, 30], arcana: [20, 26], might: [20, 26] }, icon: 'helmet' }, 'mp_sixth', 'Worn by a god no one remembers.');

// ---------------------------------------------------------------- materials
const MAT = (id: string, name: string, icon: string, rarity: Rarity, value: number, desc: string): void =>
  add({ id, name, kind: 'material', rarity, level: 1, icon, value, stack: 999, desc });
MAT('mat_wood', 'Driftwood', 'wood', 'common', 1, 'Salt-bleached wood. Burns well, carves well.');
MAT('mat_olivewood', 'Olive Wood', 'wood', 'uncommon', 3, 'Dense, golden-grained wood from the groves.');
MAT('mat_herb', 'Sage', 'herb', 'common', 1, 'A healing herb found everywhere on the island.');
MAT('mat_moly', 'Moly Flower', 'herb', 'rare', 8, 'A rare white flower that wards off curses.');
MAT('mat_marble', 'Marble', 'ore', 'common', 2, 'White island stone.');
MAT('mat_bronze', 'Bronze Ore', 'ore', 'common', 3, 'Copper and tin, already half-married.');
MAT('mat_iron', 'Iron Ore', 'ore', 'uncommon', 6, 'Heavy, dark ore from the Necropolis cliffs.');
MAT('mat_orichalcum', 'Orichalcum', 'ore', 'rare', 15, 'The red-gold metal of the drowned city.');
MAT('mat_starmetal', 'Starmetal', 'ore', 'epic', 40, 'Fallen from the sky onto Stormspire.');
MAT('mat_hide', 'Beast Hide', 'hide', 'common', 2, 'Tough hide from island beasts.');
MAT('mat_linen', 'Linen', 'cloth', 'common', 2, 'Woven flax, salvaged from the wreck.');
MAT('mat_bone', 'Old Bone', 'bone', 'common', 2, 'From the restless dead.');
MAT('mat_ember', 'Ember Shard', 'flame', 'uncommon', 6, 'Still warm.');
MAT('mat_scale', 'Sea Scale', 'scale', 'uncommon', 5, 'Iridescent scale from the deep.');
MAT('mat_feather', 'Storm Feather', 'feather', 'rare', 10, 'Crackles faintly.');
MAT('mat_honey', 'Wild Honey', 'honey', 'common', 2, 'Sweet and sticky. Animals love it.');
MAT('mat_olive', 'Olives', 'olive', 'common', 1, 'A handful of island olives.');
MAT('mat_ambrosia', 'Ambrosia Crumb', 'honey', 'epic', 60, 'Food of the gods. Even legendary beasts come close for it.');
// boss materials
MAT('bm_heartwood', 'Living Heartwood', 'wood', 'epic', 80, 'Grove Mother material. Used in high-end crafting.');
MAT('bm_herald_bone', 'Herald’s Bone', 'bone', 'epic', 100, 'Thanatos’s Herald material.');
MAT('bm_siren_scale', 'Siren Scale', 'scale', 'epic', 120, 'Drowned Siren material.');
MAT('bm_ember_core', 'Ember Core', 'flame', 'legendary', 160, 'Pyrrhos material.');
MAT('bm_minotaur_horn', 'Minotaur Horn', 'horn', 'legendary', 180, 'Minotaur King material.');
MAT('bm_storm_heart', 'Storm Heart', 'feather', 'legendary', 220, 'Aetheros material.');
MAT('bm_titan_shard', 'Titan Shard', 'gem', 'mythic', 400, 'Kronaxis material.');
MAT('bm_erased_ash', 'Erased Ash', 'eye', 'mythic', 500, 'What is left of a forgotten god.');

// ---------------------------------------------------------------- gems: 6 families × 3 tiers, plus rune gems
const GEMS: { family: string; name: string; stat: 'might' | 'arcana' | 'finesse' | 'vigor' | 'fortitude' | 'spirit'; color: RGB }[] = [
  { family: 'ruby', name: 'Ruby', stat: 'might', color: [0.9, 0.2, 0.25] },
  { family: 'sapphire', name: 'Sapphire', stat: 'arcana', color: [0.25, 0.45, 0.95] },
  { family: 'emerald', name: 'Emerald', stat: 'finesse', color: [0.25, 0.8, 0.4] },
  { family: 'topaz', name: 'Topaz', stat: 'vigor', color: [0.95, 0.75, 0.2] },
  { family: 'onyx', name: 'Onyx', stat: 'fortitude', color: [0.25, 0.22, 0.28] },
  { family: 'pearl', name: 'Pearl', stat: 'spirit', color: [0.95, 0.93, 0.88] },
];
const GT = [{ n: 'Chipped', a: 4, r: 'uncommon' as Rarity }, { n: 'Flawless', a: 10, r: 'rare' as Rarity }, { n: 'Divine', a: 22, r: 'legendary' as Rarity }];
for (const g of GEMS) {
  GT.forEach((t, i) => add({
    id: `g_${g.family}_${i + 1}`, name: `${t.n} ${g.name}`, kind: 'gem', rarity: t.r, level: 1, icon: 'gem', tint: g.color, stack: 99, value: [15, 60, 300][i],
    gem: { stat: g.stat, amount: t.a, tier: i + 1, family: g.family }, desc: `+${t.a} ${g.stat[0].toUpperCase()}${g.stat.slice(1)} when socketed.`,
  }));
}
const RUNE_GEMS: [string, string, string, RGB][] = [
  ['lifesteal', 'Bloodrune', 'ip_vampiric', [0.8, 0.1, 0.2]], ['burn', 'Emberrune', 'ip_burning', [1, 0.5, 0.15]], ['chill', 'Frostrune', 'ip_chilling', [0.6, 0.9, 1]],
  ['swift', 'Windrune', 'ip_swift', [0.7, 1, 0.8]], ['focus', 'Mindrune', 'ip_focused', [0.75, 0.6, 1]],
];
for (const [fam, name, passive, color] of RUNE_GEMS) {
  add({
    id: `g_rune_${fam}`, name, kind: 'gem', rarity: 'epic', level: 1, icon: 'rune', tint: color, stack: 99, value: 250,
    gem: { tier: 3, family: `rune_${fam}`, passive }, desc: `Rune gem: grants the ${ITEM_PASSIVES[passive].name} passive when socketed.`,
  });
}

// ---------------------------------------------------------------- consumables, bait, scrolls, keys
const CON = (id: string, name: string, icon: string, rarity: Rarity, value: number, use: ItemDef['use'], desc: string): void =>
  add({ id, name, kind: 'consumable', rarity, level: 1, icon, value, stack: 20, use, desc });
CON('c_potion_small', 'Minor Healing Draught', 'potion', 'common', 6, { heal: 0.3 }, 'Restores 30% health.');
CON('c_potion', 'Healing Draught', 'potion', 'uncommon', 18, { heal: 0.55 }, 'Restores 55% health.');
CON('c_potion_divine', 'Nectar', 'potion', 'epic', 80, { heal: 1 }, 'Restores all health.');
CON('c_mana', 'Mana Tonic', 'potion', 'uncommon', 14, { mana: 0.5 }, 'Restores 50% mana.');
CON('c_stamina', 'Runner’s Tonic', 'potion', 'common', 8, { stamina: 1, buff: 'haste', duration: 8 }, 'Full stamina and Haste for 8 s.');
CON('c_moly_tea', 'Moly Tea', 'potion', 'rare', 30, { buff: 'regen', duration: 15 }, 'Regenerate health for 15 s.');
add({ id: 'bait_honey', name: 'Honey Cake', kind: 'bait', rarity: 'common', level: 1, icon: 'honey', stack: 20, value: 10, use: { bait: 1 }, desc: 'Taming bait for common animals.' });
add({ id: 'bait_olive', name: 'Olive Bait', kind: 'bait', rarity: 'uncommon', level: 1, icon: 'olive', stack: 20, value: 25, use: { bait: 1.5 }, desc: 'Better taming bait.' });
add({ id: 'bait_ambrosia', name: 'Ambrosia Cake', kind: 'bait', rarity: 'epic', level: 1, icon: 'honey', stack: 10, value: 200, use: { bait: 3 }, desc: 'The only bait rare beasts care about.' });
const SCR = (id: string, name: string, unlock: string, rarity: Rarity): void =>
  add({ id, name, kind: 'scroll', rarity, level: 1, icon: 'scroll', value: 300, stack: 1, use: { teachUnlock: unlock }, desc: 'Read to learn a new ability (added to your Relics).' });
SCR('s_root_snare', 'Scroll: Root Snare', 'root_snare', 'epic');
SCR('s_grave_call', 'Scroll: Grave Call', 'grave_call', 'epic');
SCR('s_magma_fist', 'Scroll: Magma Fist', 'magma_fist', 'legendary');
SCR('s_bull_rush', 'Scroll: Bull Rush', 'bull_rush', 'legendary');
SCR('s_tempest', 'Scroll: Tempest', 'tempest', 'legendary');
SCR('s_titan_grip', "Scroll: Titan's Grip", 'titan_grip', 'mythic');
const RS = (id: string, name: string, recipe: string): void =>
  add({ id, name, kind: 'scroll', rarity: 'rare', level: 1, icon: 'scroll', value: 150, stack: 1, use: { teachRecipe: recipe }, desc: 'Read to learn a rare recipe.' });
RS('rs_ember_band', 'Recipe: Ember Band', 'r_ember_band');
RS('rs_moon_locket', 'Recipe: Moon Locket', 'r_moon_locket');
RS('rs_star_ring', 'Recipe: Ring of Distant Stars', 'r_star_ring');
RS('rs_war_torc', 'Recipe: Torc of Areon', 'r_war_torc');
RS('rs_nectar', 'Recipe: Nectar', 'r_nectar');
RS('rs_ambrosia', 'Recipe: Ambrosia Cake', 'r_bait_ambrosia');
add({ id: 'k_vault', name: 'Key of Five Flames', kind: 'key', rarity: 'mythic', level: 1, icon: 'key', value: 0, stack: 1, desc: 'Opens the Titan’s Vault beneath the Agora.' });
add({ id: 'k_erased', name: 'Erased Tablet', kind: 'key', rarity: 'mythic', level: 1, icon: 'tablet', value: 0, stack: 5, desc: 'A tablet whose god has been chiselled out.' });

export const ITEM_DEFS: Record<string, ItemDef> = Object.fromEntries(ITEMS.map((i) => [i.id, i]));
export function itemDef(id: string): ItemDef | undefined { return ITEM_DEFS[id]; }
