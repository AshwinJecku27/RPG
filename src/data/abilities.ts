import type { AbilityDef, ClassId, Effect, Mods } from './types';
import type { RGB } from './zones';
import { PATH_ABILITIES } from './paths';

/**
 * Every ability and passive in the game. Class base kits are here; path abilities, ultimates and tier options are
 * generated in paths.ts; relics (story, secrets, PvP, scrolls) are at the bottom.
 * `damage` values are multipliers of the caster's weapon power.
 */
const COL: Record<ClassId, RGB> = {
  myrmidon: [0.86, 0.36, 0.18], stalker: [0.62, 0.78, 1.0], magus: [0.66, 0.4, 1.0], runeblade: [0.2, 0.9, 0.82], starcaller: [1.0, 0.82, 0.36],
};

type Opt = Partial<AbilityDef>;
const act = (cls: ClassId, id: string, name: string, desc: string, icon: string, mana: number, cooldown: number, effects: Effect[], o: Opt = {}): AbilityDef =>
  ({ id, name, desc, kind: 'active', cls, mana, cooldown, effects, icon, color: COL[cls], unlock: { class: cls, minLevel: 1 }, source: 'class', anim: 'cast', cast: 0.25, ...o });
const pas = (cls: ClassId, id: string, name: string, desc: string, icon: string, mods: Mods, o: Opt = {}): AbilityDef =>
  ({ id, name, desc, kind: 'passive', cls, mods, icon, color: COL[cls], unlock: { class: cls, minLevel: 1 }, source: 'class', ...o });

const BASE: AbilityDef[] = [
  // ---------------------------------------------------------------- Myrmidon
  pas('myrmidon', 'phalanx', 'Phalanx', '+15% posture damage dealt. Blocking frontal attacks costs 30% less stamina.', 'shield', { postureDmgPct: 15, blockCostPct: -30 }),
  act('myrmidon', 'spear_thrust', 'Spear Thrust', 'A long-reach lunge that skewers everything in a line.', 'spear', 14, 5, [{ kind: 'dash', distance: 4, damage: 0 }, { kind: 'melee', range: 5.5, arc: 22, damage: 2.4, posture: 22, visual: 'slash' }], { anim: 'thrust', cast: 0.18 }),
  act('myrmidon', 'shield_bash', 'Shield Bash', 'Slam your shield forward: heavy posture damage, interrupts and briefly stuns.', 'fist', 12, 7, [{ kind: 'melee', range: 2.6, arc: 70, damage: 1.2, posture: 55, status: 'stun', statusDur: 0.8, knock: 4 }], { anim: 'thrust', cast: 0.15 }),
  act('myrmidon', 'war_cry', 'War Cry', 'Roar: +20% damage for 8 s and nearby enemies turn on you.', 'horn', 18, 18, [{ kind: 'buff', status: 'empower', duration: 8, magnitude: 20, target: 'self' }, { kind: 'buff', status: 'taunt', duration: 3, radius: 9, target: 'enemies' }], { anim: 'channel', cast: 0.35 }),
  act('myrmidon', 'leaping_strike', 'Leaping Strike', 'Leap to your target and slam the ground.', 'leap', 20, 10, [{ kind: 'leap', distance: 11, radius: 3.2, damage: 2.6, posture: 30, visual: 'earth' }], { anim: 'slam', cast: 0.1, unlock: { class: 'myrmidon', minLevel: 10 } }),
  pas('myrmidon', 'bronze_skin', 'Bronze Skin', 'Take 10% less physical damage.', 'helmet', { physTakenPct: -10 }, { unlock: { class: 'myrmidon', minLevel: 20 } }),

  // ---------------------------------------------------------------- Stalker
  pas('stalker', 'hunters_mark', "Hunter's Mark", 'Your first hit marks a target; marked targets take 10% more damage from you.', 'eye', { special: ['hunters_mark'] }),
  act('stalker', 'quick_shot', 'Quick Shot', 'Snap off two fast arrows.', 'arrow', 8, 3, [{ kind: 'projectile', speed: 70, range: 55, damage: 1.2, radius: 0.35, count: 2, spread: 4, visual: 'arrow' }], { anim: 'shoot', cast: 0.15 }),
  act('stalker', 'charged_shot', 'Charged Shot', 'A heavy, fully drawn shot that staggers.', 'bow', 16, 7, [{ kind: 'projectile', speed: 90, range: 90, damage: 3.4, radius: 0.4, posture: 30, size: 1.4, visual: 'arrow' }], { anim: 'shoot', cast: 0.55 }),
  act('stalker', 'roll_back', 'Roll Back', 'Backflip away and fire a shot as you land.', 'dash', 10, 6, [{ kind: 'dash', distance: 6, back: true, iframes: true }, { kind: 'projectile', speed: 70, range: 50, damage: 1.4, radius: 0.35, visual: 'arrow' }], { anim: 'shoot', cast: 0.05 }),
  act('stalker', 'snare_trap', 'Snare Trap', 'Set a trap that roots and bleeds the first enemy to step in.', 'trap', 14, 10, [{ kind: 'trap', radius: 2.2, damage: 1.6, duration: 30, status: 'stun', statusDur: 2.2, visual: 'earth' }], { anim: 'throw', cast: 0.2, unlock: { class: 'stalker', minLevel: 10 } }),
  pas('stalker', 'keen_eye', 'Keen Eye', '+15% critical chance against targets more than 15 m away.', 'eye', { special: ['keen_eye'] }, { unlock: { class: 'stalker', minLevel: 20 } }),

  // ---------------------------------------------------------------- Magus
  pas('magus', 'arcane_flow', 'Arcane Flow', 'Casting refunds a little stamina; mana regeneration +20%.', 'swirl', { manaRegenPct: 20, special: ['arcane_flow'] }),
  act('magus', 'arcane_bolt', 'Arcane Bolt', 'A seeking bolt of raw force.', 'bolt', 10, 2.5, [{ kind: 'projectile', speed: 38, range: 42, damage: 2.0, radius: 0.55, homing: true, dtype: 'magic', visual: 'bolt', size: 1.2 }], { anim: 'cast', cast: 0.2 }),
  act('magus', 'blink', 'Blink', 'Teleport a short distance forward.', 'blink', 12, 7, [{ kind: 'teleport', distance: 9 }], { anim: 'cast', cast: 0.0 }),
  act('magus', 'ward', 'Ward', 'A shimmering shield that absorbs damage.', 'ward', 18, 14, [{ kind: 'shield', amount: 0.22, duration: 8 }], { anim: 'channel', cast: 0.2 }),
  act('magus', 'chain_lightning', 'Chain Lightning', 'Lightning that leaps between up to five enemies.', 'lightning', 20, 8, [{ kind: 'chain', jumps: 5, range: 10, damage: 2.0, dtype: 'storm', visual: 'storm' }], { anim: 'cast', cast: 0.25, unlock: { class: 'magus', minLevel: 10 } }),
  pas('magus', 'overcharge', 'Overcharge', 'Every 4th ability cast deals 30% more damage.', 'spark', { special: ['overcharge'] }, { unlock: { class: 'magus', minLevel: 20 } }),

  // ---------------------------------------------------------------- Runeblade
  pas('runeblade', 'inscribed_edge', 'Inscribed Edge', 'Melee hits build Rune Charge (max 5). Abilities spend it for bonus effects.', 'rune', { special: ['inscribed_edge'] }),
  act('runeblade', 'rune_slash', 'Rune Slash', 'A glowing cut. Spends Rune Charge for +20% damage per charge.', 'blade', 10, 4, [{ kind: 'melee', range: 3.2, arc: 80, damage: 2.0, posture: 16, dtype: 'magic', visual: 'rune' }], { anim: 'attack3', cast: 0.18, runeSpender: true }),
  act('runeblade', 'sigil_step', 'Sigil Step', 'Dash forward, leaving a rune that bursts beneath enemies.', 'dash', 12, 6, [{ kind: 'dash', distance: 7, iframes: true }, { kind: 'trap', radius: 2.6, damage: 1.6, duration: 5, visual: 'rune' }], { anim: 'thrust', cast: 0.05 }),
  act('runeblade', 'oathbind', 'Oathbind', 'Bind an enemy with an oath: slows it and marks it for you.', 'chain', 12, 10, [{ kind: 'projectile', speed: 50, range: 22, damage: 0.8, radius: 0.5, status: 'slow', statusDur: 5, dtype: 'magic', visual: 'rune' }, { kind: 'resource', rune: 1 }], { anim: 'throw', cast: 0.15 }),
  act('runeblade', 'rune_burst', 'Rune Burst', 'Detonate your Rune Charge around you. More charge, bigger blast.', 'burst', 16, 8, [{ kind: 'aoe', radius: 4.5, damage: 1.6, at: 'self', posture: 20, dtype: 'magic', visual: 'rune' }], { anim: 'slam', cast: 0.2, runeSpender: true, unlock: { class: 'runeblade', minLevel: 10 } }),
  pas('runeblade', 'spellsteel', 'Spellsteel', 'Both Might and Arcana scale all of your damage.', 'rune', { special: ['spellsteel'] }, { unlock: { class: 'runeblade', minLevel: 20 } }),

  // ---------------------------------------------------------------- Starcaller
  pas('starcaller', 'constellation', 'Constellation', 'Hitting 3 different enemies (or one enemy 3 times) creates a star that orbits you and fires on its own.', 'star', { special: ['constellation'] }),
  act('starcaller', 'star_arrow', 'Star Arrow', 'A star-tipped arrow that bursts on impact.', 'star', 10, 3, [{ kind: 'projectile', speed: 55, range: 55, damage: 1.9, radius: 0.45, aoe: 2.4, dtype: 'magic', visual: 'star' }], { anim: 'shoot', cast: 0.2 }),
  act('starcaller', 'comet_dash', 'Comet Dash', 'Streak forward as a comet, burning enemies you pass.', 'comet', 12, 6, [{ kind: 'dash', distance: 8, iframes: true, damage: 1.2, trail: true, visual: 'star' }], { anim: 'cast', cast: 0.05 }),
  act('starcaller', 'astral_orb', 'Astral Orb', 'A slow orb that pierces everything in its path.', 'orb', 16, 7, [{ kind: 'projectile', speed: 14, range: 30, damage: 2.6, radius: 1.0, pierce: true, dtype: 'magic', visual: 'orb', size: 2.2 }], { anim: 'cast', cast: 0.3 }),
  act('starcaller', 'gravity_well', 'Gravity Well', 'Collapse space at a point, pulling enemies in.', 'vortex', 20, 10, [{ kind: 'aoe', radius: 7, damage: 1.2, at: 'target', pull: 9, ticks: 3, interval: 0.5, dtype: 'void', visual: 'void' }], { anim: 'channel', cast: 0.3, unlock: { class: 'starcaller', minLevel: 10 } }),
  pas('starcaller', 'celestial_alignment', 'Celestial Alignment', 'Abilities cost 30% less mana at night.', 'moon', { special: ['celestial_alignment'] }, { unlock: { class: 'starcaller', minLevel: 20 } }),
];

/** Relics: unlocked by story choices, secrets, PvP Glory and boss scrolls. Usable by any class unless noted. */
const R = (id: string, name: string, desc: string, icon: string, source: AbilityDef['source'], unlock: AbilityDef['unlock'], o: Opt): AbilityDef =>
  ({ id, name, desc, kind: 'passive', icon, color: [0.95, 0.8, 0.45], source, unlock, ...o });
const RELICS: AbilityDef[] = [
  // story choices
  R('nereus_blessing', "Nereus' Blessing", 'You kept faith with the old priest: +10% healing received, +5% XP.', 'heart', 'story', { requiresFlag: 'trusted_nereus' }, { mods: { healPct: 10, xpPct: 5 } }),
  R('ferryman_coin', "Ferryman's Coin", 'You paid the ferryman: once per minute, a killing blow leaves you at 1 HP instead.', 'coin', 'story', { requiresFlag: 'paid_ferryman' }, { mods: { special: ['cheat_death'] } }),
  R('sirens_echo', "Siren's Echo", 'You spared the siren: abilities have a 10% chance to cost no mana.', 'wave', 'story', { requiresFlag: 'spared_siren' }, { mods: { special: ['free_cast'] } }),
  R('drowned_fury', 'Drowned Fury', 'You silenced the siren: +12% damage against enemies below half health.', 'skull', 'story', { requiresFlag: 'silenced_siren' }, { mods: { vsLowHpPct: 12 } }),
  R('smiths_temper', "Daphne's Temper", 'You fetched Daphne her starmetal: +8% armor, +5% posture damage.', 'hammer', 'story', { requiresFlag: 'helped_daphne' }, { mods: { dmgTakenPct: -5, postureDmgPct: 5 } }),
  R('jewelers_trust', "Iskander's Trust", 'You spared Iskander: +1% crit chance per socketed gem.', 'gem', 'story', { requiresFlag: 'spared_iskander' }, { mods: { special: ['gem_crit'] } }),
  R('minotaur_horn', 'Horn of the King', 'You freed the Minotaur King’s captives: sprinting builds a charge that boosts your next hit by 40%.', 'horn', 'story', { requiresFlag: 'freed_captives' }, { mods: { special: ['momentum'] } }),
  {
    id: 'storm_mantle', name: 'Storm Mantle', desc: 'Wreathe yourself in lightning: nearby enemies are struck every second for 6 s.', kind: 'active', icon: 'lightning', color: [0.6, 0.8, 1],
    mana: 25, cooldown: 30, anim: 'channel', cast: 0.3, effects: [{ kind: 'aoe', radius: 5, damage: 0.8, at: 'self', ticks: 6, interval: 1, dtype: 'storm', visual: 'storm' }],
    source: 'story', unlock: { requiresFlag: 'harpy_feather' },
  },
  // secrets (hidden shrines and tablets)
  {
    id: 'tidecaller', name: 'Tidecaller', desc: 'Summon a crashing wave that knocks enemies back.', kind: 'active', icon: 'wave', color: [0.3, 0.7, 0.9],
    mana: 22, cooldown: 14, anim: 'slam', cast: 0.3, effects: [{ kind: 'aoe', radius: 6, damage: 2.2, at: 'forward', offset: 3, knock: 9, visual: 'water' }],
    source: 'secret', unlock: { requiresSecret: 'shrine_tides' },
  },
  {
    id: 'ember_heart', name: 'Ember Heart', desc: 'Burst into flame, burning everything around you.', kind: 'active', icon: 'flame', color: [1, 0.5, 0.2],
    mana: 24, cooldown: 16, anim: 'channel', cast: 0.3, effects: [{ kind: 'aoe', radius: 5, damage: 1.8, at: 'self', status: 'burn', statusDur: 5, dtype: 'fire', visual: 'fire' }],
    source: 'secret', unlock: { requiresSecret: 'shrine_embers' },
  },
  R('olive_vigor', 'Elder Olive Vigor', 'The oldest tree shares its patience: +8% max HP and slow regeneration.', 'leaf', 'secret', { requiresSecret: 'elder_olive_hollow' }, { mods: { maxHpPct: 8, special: ['slow_regen'] } }),
  R('labyrinth_sense', 'Thread of Ariadne', 'You never lose your way: +8% movement speed.', 'thread', 'secret', { requiresSecret: 'labyrinth_heart' }, { mods: { moveSpeedPct: 8 } }),
  R('night_sight', 'Owl’s Night Sight', 'Crits at night deal +25% damage.', 'moon', 'secret', { requiresSecret: 'owl_roost' }, { mods: { special: ['night_crit'] } }),
  {
    id: 'sixth_name', name: 'The Sixth Name', desc: 'Speak the erased name. Time slows around you: enemies are slowed and you are hastened for 5 s.', kind: 'ultimate', icon: 'eye', color: [0.85, 0.85, 0.95],
    mana: 40, cooldown: 90, anim: 'channel', cast: 0.4, effects: [{ kind: 'buff', status: 'slow', duration: 5, radius: 14, target: 'enemies' }, { kind: 'buff', status: 'haste', duration: 5, target: 'self' }],
    source: 'secret', unlock: { requiresSecret: 'erased_all' },
  },
  // PvP (Glory shop)
  R('gladiator_poise', "Gladiator's Poise", 'PvP: take 10% less damage from players.', 'helmet', 'pvp', { requiresUnlock: 'gladiator_poise' }, { mods: { special: ['pvp_resist'] }, pvpOnly: true }),
  R('bloodsport', 'Bloodsport', 'Kills against players fully restore stamina and heal 20%.', 'blood', 'pvp', { requiresUnlock: 'bloodsport' }, { mods: { special: ['bloodsport'] } }),
  {
    id: 'challengers_mark', name: "Challenger's Mark", desc: 'Brand a target: it takes 15% more damage from you and cannot turn invisible for 8 s.', kind: 'active', icon: 'eye', color: [0.9, 0.3, 0.2],
    mana: 15, cooldown: 20, anim: 'throw', cast: 0.15, effects: [{ kind: 'projectile', speed: 60, range: 30, damage: 0.4, radius: 0.5, status: 'mark', statusDur: 8, visual: 'blood' }],
    source: 'pvp', unlock: { requiresUnlock: 'challengers_mark' },
  },
  {
    id: 'arena_rush', name: 'Arena Rush', desc: 'A shoulder charge that knocks players and enemies aside.', kind: 'active', icon: 'dash', color: [0.9, 0.5, 0.2],
    mana: 14, cooldown: 12, anim: 'thrust', cast: 0.1, effects: [{ kind: 'dash', distance: 8, damage: 1.2, status: 'stun', statusDur: 0.6 }],
    source: 'pvp', unlock: { requiresUnlock: 'arena_rush' },
  },
  // ability scrolls (boss drops)
  {
    id: 'root_snare', name: 'Root Snare', desc: 'Grove Mother scroll: roots burst from the ground at your target, rooting enemies.', kind: 'active', icon: 'leaf', color: [0.45, 0.75, 0.3],
    mana: 18, cooldown: 14, anim: 'cast', cast: 0.3, effects: [{ kind: 'aoe', radius: 4, damage: 1.4, at: 'target', status: 'stun', statusDur: 1.8, visual: 'earth' }],
    source: 'scroll', unlock: { requiresUnlock: 'root_snare' },
  },
  {
    id: 'grave_call', name: 'Grave Call', desc: "Herald scroll: raise two skeletons to fight for you.", kind: 'active', icon: 'skull', color: [0.6, 0.55, 0.75],
    mana: 26, cooldown: 30, anim: 'channel', cast: 0.4, effects: [{ kind: 'summon', summon: 'skeleton', count: 2, duration: 20 }],
    source: 'scroll', unlock: { requiresUnlock: 'grave_call' },
  },
  {
    id: 'magma_fist', name: 'Magma Fist', desc: 'Colossus scroll: a molten punch that leaves burning ground.', kind: 'active', icon: 'fist', color: [1, 0.45, 0.15],
    mana: 22, cooldown: 12, anim: 'thrust', cast: 0.2, effects: [{ kind: 'melee', range: 3, arc: 60, damage: 3.2, posture: 30, dtype: 'fire', status: 'burn', statusDur: 5 }, { kind: 'aoe', radius: 3, damage: 0.4, at: 'forward', offset: 2.5, ticks: 6, interval: 0.5, dtype: 'fire', visual: 'fire' }],
    source: 'scroll', unlock: { requiresUnlock: 'magma_fist' },
  },
  {
    id: 'bull_rush', name: 'Bull Rush', desc: 'Minotaur scroll: charge through enemies, stunning them.', kind: 'active', icon: 'horn', color: [0.75, 0.45, 0.25],
    mana: 18, cooldown: 12, anim: 'thrust', cast: 0.15, effects: [{ kind: 'dash', distance: 12, damage: 2.0, iframes: true, status: 'stun', statusDur: 1.0 }],
    source: 'scroll', unlock: { requiresUnlock: 'bull_rush' },
  },
  {
    id: 'tempest', name: 'Tempest', desc: 'Harpy scroll: call lightning on up to six enemies around you.', kind: 'active', icon: 'lightning', color: [0.6, 0.8, 1],
    mana: 30, cooldown: 18, anim: 'channel', cast: 0.4, effects: [{ kind: 'chain', jumps: 6, range: 14, damage: 2.6, dtype: 'storm', status: 'stun', statusDur: 0.4, visual: 'storm' }],
    source: 'scroll', unlock: { requiresUnlock: 'tempest' },
  },
  {
    id: 'titan_grip', name: "Titan's Grip", desc: 'Kronaxis scroll: crush the earth, pulling enemies in and stunning them.', kind: 'ultimate', icon: 'fist', color: [0.9, 0.6, 0.3],
    mana: 45, cooldown: 70, anim: 'slam', cast: 0.5, effects: [{ kind: 'aoe', radius: 9, damage: 6, at: 'self', pull: 10, status: 'stun', statusDur: 2, posture: 80, visual: 'earth' }],
    source: 'scroll', unlock: { requiresUnlock: 'titan_grip' },
  },
  // hidden per-class passives from the Forgotten Sixth
  ...(['myrmidon', 'stalker', 'magus', 'runeblade', 'starcaller'] as ClassId[]).map((c): AbilityDef => ({
    id: `sixth_${c}`, name: 'Unwritten Oath', desc: 'Forgotten Sixth: +15% damage, +15% posture damage and 10% cooldown reduction.', kind: 'passive', cls: c, icon: 'eye',
    color: COL[c], mods: { damagePct: 15, postureDmgPct: 15, cdrPct: 10 }, source: 'secret', unlock: { class: c, requiresUnlock: `sixth_${c}` },
  })),
];

export const ABILITIES: Record<string, AbilityDef> = Object.fromEntries(
  [...BASE, ...PATH_ABILITIES, ...RELICS].map((a) => [a.id, a]),
);

export function ability(id: string | null | undefined): AbilityDef | undefined {
  return id ? ABILITIES[id] : undefined;
}
