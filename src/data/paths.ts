import type { AbilityDef, ClassId, Effect, Mods, AttackDef } from './types';
import type { RGB } from './zones';

/**
 * Paths (chosen at level 20) and their trees. Each path has a signature passive (always on), two path abilities
 * (level 20 and 40), an ultimate (level 50), and a tier choice every 10 levels from 30 to 100.
 * Every tier option becomes an ability/passive with `unlock.requiresChoice` set to its own id.
 */
export interface PathDef {
  id: string;
  cls: ClassId;
  name: string;
  theme: string;
  desc: string;
  signature: string;
  a1: string;
  a2: string;
  ultimate: string;
  tiers: { level: number; options: string[] }[];
}

interface ActSpec { mana: number; cd: number; anim: AttackDef['anim']; cast: number; effects: Effect[]; mods?: Mods; runeSpender?: boolean }
type Spec = Mods | { act: ActSpec } | { ult: ActSpec };
type Entry = [id: string, name: string, desc: string, icon: string, spec: Spec];

const COL: Record<ClassId, RGB> = {
  myrmidon: [0.86, 0.36, 0.18], stalker: [0.62, 0.78, 1.0], magus: [0.66, 0.4, 1.0], runeblade: [0.2, 0.9, 0.82], starcaller: [1.0, 0.82, 0.36],
};

export const PATH_ABILITIES: AbilityDef[] = [];
export const PATHS: Record<string, PathDef> = {};

function mk(cls: ClassId, path: string, e: Entry, unlock: AbilityDef['unlock'], source: AbilityDef['source']): AbilityDef {
  const [id, name, desc, icon, spec] = e;
  const base = { id, name, desc, icon, cls, path, color: COL[cls], unlock, source };
  if ('act' in spec) {
    const a = spec.act;
    return { ...base, kind: 'active', mana: a.mana, cooldown: a.cd, anim: a.anim, cast: a.cast, effects: a.effects, mods: a.mods, runeSpender: a.runeSpender } as AbilityDef;
  }
  if ('ult' in spec) {
    const a = spec.ult;
    return { ...base, kind: 'ultimate', mana: a.mana, cooldown: a.cd, anim: a.anim, cast: a.cast, effects: a.effects, mods: a.mods, runeSpender: a.runeSpender } as AbilityDef;
  }
  return { ...base, kind: 'passive', mods: spec as Mods } as AbilityDef;
}

function path(cls: ClassId, id: string, name: string, theme: string, desc: string, sig: Entry, a1: Entry, a2: Entry, ult: Entry, tiers: [number, Entry[]][]): void {
  PATH_ABILITIES.push(mk(cls, id, sig, { class: cls, path: id, minLevel: 20 }, 'path'));
  PATH_ABILITIES.push(mk(cls, id, a1, { class: cls, path: id, minLevel: 20 }, 'path'));
  PATH_ABILITIES.push(mk(cls, id, a2, { class: cls, path: id, minLevel: 40 }, 'path'));
  PATH_ABILITIES.push(mk(cls, id, ult, { class: cls, path: id, minLevel: 50 }, 'path'));
  for (const [level, opts] of tiers) for (const o of opts) PATH_ABILITIES.push(mk(cls, id, o, { class: cls, path: id, minLevel: level, requiresChoice: o[0] }, 'tier'));
  PATHS[id] = { id, cls, name, theme, desc, signature: sig[0], a1: a1[0], a2: a2[0], ultimate: ult[0], tiers: tiers.map(([level, o]) => ({ level, options: o.map((x) => x[0]) })) };
}

const melee = (range: number, arc: number, damage: number, o: Record<string, unknown> = {}): Effect => ({ kind: 'melee', range, arc, damage, ...o } as Effect);
const proj = (damage: number, o: Record<string, unknown> = {}): Effect => ({ kind: 'projectile', speed: 50, range: 45, damage, radius: 0.45, ...o } as Effect);
const aoe = (radius: number, damage: number, at: 'self' | 'target' | 'forward', o: Record<string, unknown> = {}): Effect => ({ kind: 'aoe', radius, damage, at, ...o } as Effect);
const buff = (status: string, duration: number, o: Record<string, unknown> = {}): Effect => ({ kind: 'buff', status, duration, target: 'self', ...o } as Effect);

// =============================================================================================== MYRMIDON
path('myrmidon', 'warlord', 'Warlord', 'Offense and aggression', 'Relentless pressure. Every hit makes the next come faster.',
  ['bloodrush', 'Bloodrush', 'Each hit grants +3% attack speed for 4 s, stacking to 10.', 'blood', { special: ['bloodrush'] }],
  ['cleaving_arc', 'Cleaving Arc', 'A huge sweeping cut that bleeds everything around you.', 'arc', { act: { mana: 16, cd: 6, anim: 'heavy', cast: 0.25, effects: [melee(3.6, 200, 2.6, { posture: 18, status: 'bleed', statusDur: 5, visual: 'slash' })] } }],
  ['execution', 'Execution', 'A brutal finishing blow; deals double damage to enemies under 30% health.', 'skull', { act: { mana: 18, cd: 9, anim: 'attack3', cast: 0.3, effects: [melee(2.8, 50, 3.4, { posture: 30 })], mods: { vsLowHpPct: 100 } } }],
  ['wrath_of_areon', 'Wrath of Areon', 'Areon fills you: +40% damage and haste for 10 s, opened by a shockwave.', 'sun', { ult: { mana: 40, cd: 75, anim: 'slam', cast: 0.4, effects: [aoe(6, 3.5, 'self', { posture: 40, knock: 6, visual: 'fire' }), buff('empower', 10, { magnitude: 40 }), buff('haste', 10)] } }],
  [
    [30, [['war_tempo', 'War Tempo', '+10% attack speed.', 'dash', { attackSpeedPct: 10 }], ['bloodletter', 'Bloodletter', 'Melee hits have a 25% chance to cause Bleed.', 'blood', { onHit: { status: 'bleed', chance: 0.25, duration: 4 } }]]],
    [40, [['wide_cleave', 'Wide Cleave', 'Cleaving Arc deals 35% more damage.', 'arc', { abilityDamage: { cleaving_arc: 35 } }], ['headsman', 'Headsman', 'Execution cooldown −40%.', 'skull', { abilityCdr: { execution: 40 } }],
      ['rage_strike', 'Rage Strike', 'A leaping overhead strike that empowers you on hit.', 'leap', { act: { mana: 18, cd: 10, anim: 'slam', cast: 0.15, effects: [{ kind: 'leap', distance: 8, radius: 2.8, damage: 2.4, posture: 25 }, buff('empower', 5, { magnitude: 15 })] } }]]],
    [50, [['endless_wrath', 'Endless Wrath', 'Wrath of Areon cooldown −30%.', 'sun', { abilityCdr: { wrath_of_areon: 30 } }], ['red_tide', 'Red Tide', 'Heal for 6% of damage dealt.', 'heart', { lifestealPct: 6 }]]],
    [60, [['frenzy', 'Frenzy', 'Kills grant Haste for 3 s.', 'dash', { special: ['kill_haste'] }], ['iron_will', 'Iron Will', 'Below 30% HP, heal 25% (once per minute).', 'heart', { special: ['second_wind'] }]]],
    [70, [['heavy_hands', 'Heavy Hands', '+20% posture damage.', 'fist', { postureDmgPct: 20 }], ['killers_eye', "Killer's Eye", '+8% critical chance.', 'eye', { critChance: 8 }], ['rampage', 'Rampage', '+8% damage.', 'blood', { damagePct: 8 }]]],
    [80, [['butcher', 'Butcher', 'Execution deals 40% more damage.', 'skull', { abilityDamage: { execution: 40 } }], ['whirlwind', 'Whirlwind', 'Cleaving Arc cooldown −35%.', 'arc', { abilityCdr: { cleaving_arc: 35 } }]]],
    [90, [['bloodthirst', 'Bloodthirst', 'Heal for 8% of melee damage.', 'heart', { lifestealPct: 8 }], ['relentless', 'Relentless', '+30% stamina regeneration.', 'dash', { staminaRegenPct: 30 }]]],
    [100, [['avatar_of_war', 'Avatar of War', '+15% damage and +20% critical damage.', 'sun', { damagePct: 15, critDmgPct: 20 }], ['bronze_colossus', 'Bronze Colossus', '−15% damage taken and +10% max HP.', 'helmet', { dmgTakenPct: -15, maxHpPct: 10 }]]],
  ]);

path('myrmidon', 'aegis', 'Aegis', 'Tank and protector', 'An unbreakable wall for your friends.',
  ['unbroken', 'Unbroken', 'Once every 30 s, your posture cannot break.', 'shield', { special: ['unbroken'] }],
  ['shield_wall', 'Shield Wall', 'Plant your shield: allies near you take 30% less damage for 6 s.', 'shield', { act: { mana: 18, cd: 16, anim: 'channel', cast: 0.2, effects: [buff('fortify', 6, { radius: 8, target: 'allies', magnitude: 30 })] } }],
  ['guardians_tether', "Guardian's Tether", 'Shield nearby allies and taunt nearby enemies.', 'chain', { act: { mana: 18, cd: 14, anim: 'cast', cast: 0.2, effects: [{ kind: 'shield', amount: 0.15, duration: 8, radius: 10 }, buff('taunt', 4, { radius: 10, target: 'enemies' })] } }],
  ['bastion', 'Bastion', 'Raise a bronze dome that blocks projectiles and fortifies everyone inside.', 'dome', { ult: { mana: 40, cd: 80, anim: 'channel', cast: 0.4, effects: [{ kind: 'barrier', radius: 7, duration: 8, blocksProjectiles: true }, buff('fortify', 8, { radius: 7, target: 'allies', magnitude: 40 })] } }],
  [
    [30, [['tower_stance', 'Tower Stance', 'Blocking costs 25% less stamina.', 'shield', { blockCostPct: -25 }], ['thick_hide', 'Thick Hide', '+12% max HP.', 'heart', { maxHpPct: 12 }]]],
    [40, [['bulwark', 'Bulwark', 'Shield Wall lasts longer and cools down 30% faster.', 'shield', { abilityCdr: { shield_wall: 30 } }], ['punishing_bash', 'Punishing Bash', 'Shield Bash deals 50% more damage.', 'fist', { abilityDamage: { shield_bash: 50 } }],
      ['rally', 'Rally', 'Heal yourself and nearby allies.', 'heart', { act: { mana: 22, cd: 18, anim: 'channel', cast: 0.3, effects: [{ kind: 'heal', amount: 0.2, radius: 10, pct: true }] } }]]],
    [50, [['great_bastion', 'Great Bastion', 'Bastion cooldown −30%.', 'dome', { abilityCdr: { bastion: 30 } }], ['spiked_dome', 'Spiked Shield', 'Reflect 15% of melee damage.', 'shield', { special: ['thorns'] }]]],
    [60, [['stalwart', 'Stalwart', '−10% damage taken.', 'helmet', { dmgTakenPct: -10 }], ['riposte_shield', 'Counter Guard', 'Perfect parries heal you for 5%.', 'shield', { special: ['parry_heal'] }]]],
    [70, [['immovable', 'Immovable', '+25% posture (harder to break).', 'helmet', { stats: { fortitude: 15 } }], ['vigilance', 'Vigilance', '+15 Vigor.', 'heart', { stats: { vigor: 15 } }], ['taunting_roar', 'Taunting Roar', 'War Cry cooldown −40%.', 'horn', { abilityCdr: { war_cry: 40 } }]]],
    [80, [['tether_mastery', 'Oathguard', "Guardian's Tether shields 50% more.", 'chain', { abilityDamage: { guardians_tether: 50 } }], ['last_stand', 'Last Stand', 'Below 30% HP, take 25% less damage.', 'heart', { special: ['last_stand'] }]]],
    [90, [['aegis_regen', 'Aegis Regeneration', 'Slowly regenerate health in combat.', 'heart', { special: ['slow_regen'] }], ['bronze_wall', 'Bronze Wall', '−8% damage taken, +10% posture damage.', 'shield', { dmgTakenPct: -8, postureDmgPct: 10 }]]],
    [100, [['eternal_guardian', 'Eternal Guardian', 'Allies near you take 15% less damage at all times.', 'dome', { special: ['guardian_aura'] }], ['titan_shield', 'Titan Shield', '−20% damage taken.', 'shield', { dmgTakenPct: -20 }]]],
  ]);

path('myrmidon', 'dragoon', 'Dragoon', 'Mobility and aerial', 'Spear-vaulting skirmisher who strikes from the sky.',
  ['skyborn', 'Skyborn', 'Aerial attacks and leaps deal 25% more damage.', 'wing', { aerialPct: 25 }],
  ['vault', 'Vault', 'Pole-vault forward over enemies, striking where you land.', 'leap', { act: { mana: 12, cd: 6, anim: 'slam', cast: 0.05, effects: [{ kind: 'leap', distance: 12, radius: 2.4, damage: 1.6, height: 5 }] } }],
  ['javelin_toss', 'Javelin Toss', 'Hurl a bronze javelin that pierces.', 'spear', { act: { mana: 14, cd: 5, anim: 'throw', cast: 0.2, effects: [proj(2.8, { speed: 62, range: 50, pierce: true, posture: 18, visual: 'knife', size: 1.6 })] } }],
  ['falling_star', 'Falling Star', 'A towering leap and a devastating impact.', 'comet', { ult: { mana: 40, cd: 70, anim: 'slam', cast: 0.1, effects: [{ kind: 'leap', distance: 18, radius: 7, damage: 7, height: 14, posture: 60, visual: 'earth' }] } }],
  [
    [30, [['light_step', 'Light Step', '+8% movement speed.', 'dash', { moveSpeedPct: 8 }], ['wind_spear', 'Wind Spear', '+10% damage with spears.', 'spear', { meleePct: 10 }]]],
    [40, [['high_vault', 'High Vault', 'Vault cooldown −35%.', 'leap', { abilityCdr: { vault: 35 } }], ['twin_javelins', 'Twin Javelins', 'Javelin Toss deals 40% more damage.', 'spear', { abilityDamage: { javelin_toss: 40 } }],
      ['dive', 'Dragon Dive', 'Dash forward through enemies, knocking them up.', 'dash', { act: { mana: 16, cd: 8, anim: 'thrust', cast: 0.05, effects: [{ kind: 'dash', distance: 10, damage: 1.8, iframes: true, status: 'stun', statusDur: 0.5 }] } }]]],
    [50, [['meteor_lance', 'Meteor Lance', 'Falling Star cooldown −30%.', 'comet', { abilityCdr: { falling_star: 30 } }], ['shockwave', 'Aftershock', 'Leaps stun enemies hit for 1 s.', 'earth', { special: ['leap_stun'] }]]],
    [60, [['skirmisher', 'Skirmisher', 'Dodging costs 25% less stamina.', 'dash', { special: ['cheap_dodge'] }], ['sky_hunter', 'Sky Hunter', '+15% aerial damage.', 'wing', { aerialPct: 15 }]]],
    [70, [['piercing_focus', 'Piercing Focus', '+8% crit chance.', 'eye', { critChance: 8 }], ['dragon_heart', 'Dragon Heart', '+12% max HP.', 'heart', { maxHpPct: 12 }], ['swift_spear', 'Swift Spear', '+12% attack speed.', 'dash', { attackSpeedPct: 12 }]]],
    [80, [['javelin_storm', 'Javelin Storm', 'Javelin Toss cooldown −40%.', 'spear', { abilityCdr: { javelin_toss: 40 } }], ['crater', 'Crater', 'Leaping Strike deals 50% more damage.', 'leap', { abilityDamage: { leaping_strike: 50, vault: 50 } }]]],
    [90, [['dragon_scales', 'Dragon Scales', '−10% damage taken.', 'shield', { dmgTakenPct: -10 }], ['predator', 'Predator', '+15% damage to enemies below half health.', 'skull', { vsLowHpPct: 15 }]]],
    [100, [['dragonlord', 'Dragonlord', '+20% damage and leaps cost no mana.', 'wing', { damagePct: 20 }], ['wings_of_areon', 'Wings of Areon', '+15% movement speed, +10% damage.', 'wing', { moveSpeedPct: 15, damagePct: 10 }]]],
  ]);

// =============================================================================================== STALKER
path('stalker', 'sharpshooter', 'Sharpshooter', 'Long-range burst', 'Patience, distance and one perfect arrow.',
  ['deadeye', 'Deadeye', 'Charged and heavy shots pierce through every enemy.', 'eye', { special: ['deadeye'] }],
  ['piercing_volley', 'Piercing Volley', 'Five piercing arrows in a tight fan.', 'arrow', { act: { mana: 18, cd: 8, anim: 'shoot', cast: 0.3, effects: [proj(1.6, { speed: 75, range: 60, count: 5, spread: 20, pierce: true, visual: 'arrow' })] } }],
  ['headhunter', 'Headhunter', 'A slow, perfect shot that always crits.', 'skull', { act: { mana: 20, cd: 12, anim: 'shoot', cast: 0.7, effects: [proj(4.2, { speed: 110, range: 100, posture: 30, visual: 'arrow', size: 1.5 })], mods: { critChance: 100 } } }],
  ['moonfall_arrow', 'Moonfall Arrow', 'Loose an arrow into the sky; the moon answers with a crater.', 'moon', { ult: { mana: 40, cd: 70, anim: 'shoot', cast: 0.5, effects: [aoe(8, 7.5, 'target', { delay: 1.0, posture: 50, visual: 'holy', knock: 6 })] } }],
  [
    [30, [['steady_aim', 'Steady Aim', '+10% ranged damage.', 'bow', { rangedPct: 10 }], ['long_draw', 'Long Draw', '+10% crit damage.', 'eye', { critDmgPct: 10 }]]],
    [40, [['volley_master', 'Volley Master', 'Piercing Volley deals 35% more damage.', 'arrow', { abilityDamage: { piercing_volley: 35 } }], ['quickdraw', 'Quickdraw', 'Charged Shot cooldown −40%.', 'bow', { abilityCdr: { charged_shot: 40 } }],
      ['explosive_arrow', 'Explosive Arrow', 'An arrow packed with Caldera powder.', 'flame', { act: { mana: 18, cd: 9, anim: 'shoot', cast: 0.3, effects: [proj(2.4, { speed: 60, range: 55, aoe: 4, dtype: 'fire', status: 'burn', statusDur: 4, visual: 'fire' })] } }]]],
    [50, [['lunar_echo', 'Lunar Echo', 'Moonfall Arrow cooldown −30%.', 'moon', { abilityCdr: { moonfall_arrow: 30 } }], ['silver_moon', 'Silver Moon', '+12% damage at night.', 'moon', { special: ['night_damage'] }]]],
    [60, [['crit_flow', 'Critical Flow', 'Crits reduce your cooldowns by 0.5 s.', 'eye', { special: ['crit_cdr'] }], ['distance_kill', 'Distance Kill', '+15% damage to targets more than 20 m away.', 'bow', { special: ['far_damage'] }]]],
    [70, [['eagle_eye', 'Eagle Eye', '+8% crit chance.', 'eye', { critChance: 8 }], ['nimble', 'Nimble', '+15 Finesse.', 'dash', { stats: { finesse: 15 } }], ['marksman_focus', 'Marksman Focus', '+10% damage.', 'bow', { damagePct: 10 }]]],
    [80, [['headhunter_mastery', 'Executioner’s Arrow', 'Headhunter deals 40% more damage.', 'skull', { abilityDamage: { headhunter: 40 } }], ['fast_hands', 'Fast Hands', 'Headhunter cooldown −35%.', 'skull', { abilityCdr: { headhunter: 35 } }]]],
    [90, [['hunters_patience', "Hunter's Patience", '+20% crit damage.', 'eye', { critDmgPct: 20 }], ['camouflage', 'Camouflage', 'Rolling makes you briefly unseen.', 'shadow', { special: ['unseen'] }]]],
    [100, [['lyssas_chosen', "Lyssa's Chosen", '+20% ranged damage and +10% crit.', 'moon', { rangedPct: 20, critChance: 10 }], ['one_arrow', 'One Arrow', 'Heavy shots deal 50% more damage.', 'bow', { special: ['heavy_bonus'] }]]],
  ]);

path('stalker', 'beastmaster', 'Beastmaster', 'Pet and sustain', 'Never hunts alone; the pack fights at your side.',
  ['wild_bond', 'Wild Bond', 'A spirit wolf fights beside you. Taming bonus, and you may keep two pets out.', 'wolf', { special: ['wild_bond'] }],
  ['pack_command', 'Pack Command', 'Your companions frenzy: +40% damage for 8 s.', 'wolf', { act: { mana: 14, cd: 14, anim: 'cast', cast: 0.15, effects: [buff('empower', 8, { magnitude: 40, radius: 20, target: 'allies' })] } }],
  ['feral_howl', 'Feral Howl', 'Howl: Haste and regeneration for your team.', 'horn', { act: { mana: 18, cd: 20, anim: 'channel', cast: 0.3, effects: [buff('haste', 6, { radius: 14, target: 'allies' }), buff('regen', 6, { radius: 14, target: 'allies' })] } }],
  ['call_of_lyssa', 'Call of Lyssa', 'Summon three spectral beasts for 18 s.', 'moon', { ult: { mana: 40, cd: 80, anim: 'channel', cast: 0.4, effects: [{ kind: 'summon', summon: 'beast', count: 3, duration: 18 }] } }],
  [
    [30, [['alpha', 'Alpha', 'Companions deal 25% more damage.', 'wolf', { special: ['pet_power'] }], ['herbalist', 'Herbalist', '+15% healing received.', 'leaf', { healPct: 15 }]]],
    [40, [['war_howl', 'War Howl', 'Feral Howl cooldown −35%.', 'horn', { abilityCdr: { feral_howl: 35 } }], ['natural_tamer', 'Natural Tamer', '+15 Spirit.', 'heart', { stats: { spirit: 15 } }],
      ['spirit_wolf_pounce', 'Spirit Pounce', 'Summon an extra spirit wolf for 12 s.', 'wolf', { act: { mana: 20, cd: 18, anim: 'cast', cast: 0.2, effects: [{ kind: 'summon', summon: 'wolf', count: 1, duration: 12 }] } }]]],
    [50, [['great_hunt', 'The Great Hunt', 'Call of Lyssa cooldown −30%.', 'moon', { abilityCdr: { call_of_lyssa: 30 } }], ['moon_pack', 'Moon Pack', 'Summons last 50% longer.', 'wolf', { special: ['summon_duration'] }]]],
    [60, [['bond_heal', 'Shared Blood', 'Heal for 5% of damage dealt.', 'heart', { lifestealPct: 5 }], ['trail_runner', 'Trail Runner', '+10% movement speed.', 'dash', { moveSpeedPct: 10 }]]],
    [70, [['thick_fur', 'Thick Fur', '−10% damage taken.', 'shield', { dmgTakenPct: -10 }], ['pack_tactics', 'Pack Tactics', '+10% damage.', 'wolf', { damagePct: 10 }], ['regrowth', 'Regrowth', 'Slowly regenerate health.', 'leaf', { special: ['slow_regen'] }]]],
    [80, [['commanding_voice', 'Commanding Voice', 'Pack Command cooldown −40%.', 'wolf', { abilityCdr: { pack_command: 40 } }], ['savage_bond', 'Savage Bond', 'Companions deal a further 25% more damage.', 'wolf', { special: ['pet_power'] }]]],
    [90, [['wild_heart', 'Wild Heart', '+12% max HP.', 'heart', { maxHpPct: 12 }], ['hunting_party', 'Hunting Party', 'Allies near you deal 8% more damage.', 'horn', { special: ['ally_damage_aura'] }]]],
    [100, [['queen_of_beasts', 'Lyssa’s Beloved', 'Summons and pets deal double damage.', 'moon', { special: ['pet_power', 'pet_power'] }], ['apex', 'Apex', '+15% damage, +10% max HP.', 'wolf', { damagePct: 15, maxHpPct: 10 }]]],
  ]);

path('stalker', 'shadow', 'Shadow', 'Close-range assassin', 'Strike from nowhere, vanish before they turn.',
  ['unseen', 'Unseen', 'Dodging makes you invisible for 1.5 s; your next hit from invisibility crits.', 'shadow', { special: ['unseen'] }],
  ['smoke_bomb', 'Smoke Bomb', 'Burst of smoke: slows enemies and turns you unseen.', 'cloud', { act: { mana: 14, cd: 12, anim: 'throw', cast: 0.1, effects: [aoe(5, 0.5, 'self', { status: 'slow', statusDur: 4, visual: 'shadow' }), buff('invisible', 3)] } }],
  ['twin_daggers', 'Twin Daggers', 'Two fast poisoned stabs.', 'dagger', { act: { mana: 12, cd: 5, anim: 'attack3', cast: 0.1, effects: [melee(2.4, 60, 1.6, { hits: 2, status: 'poison', statusDur: 5, visual: 'shadow' })] } }],
  ['nights_embrace', "Night's Embrace", 'Teleport between up to six enemies, striking each.', 'shadow', { ult: { mana: 40, cd: 70, anim: 'attack3', cast: 0.1, effects: [{ kind: 'strike_chain', hits: 6, range: 16, damage: 2.6, visual: 'shadow' }] } }],
  [
    [30, [['poisoner', 'Poisoner', 'Hits have a 25% chance to poison.', 'poison', { onHit: { status: 'poison', chance: 0.25, duration: 5 } }], ['backstab', 'Backstab', '+12% crit chance.', 'dagger', { critChance: 12 }]]],
    [40, [['thick_smoke', 'Thick Smoke', 'Smoke Bomb cooldown −35%.', 'cloud', { abilityCdr: { smoke_bomb: 35 } }], ['serrated', 'Serrated Edges', 'Twin Daggers deal 40% more damage.', 'dagger', { abilityDamage: { twin_daggers: 40 } }],
      ['shadowstep', 'Shadowstep', 'Teleport behind your target.', 'shadow', { act: { mana: 14, cd: 8, anim: 'cast', cast: 0.0, effects: [{ kind: 'teleport', distance: 18, toTarget: true, behind: true }] } }]]],
    [50, [['endless_night', 'Endless Night', "Night's Embrace cooldown −30%.", 'shadow', { abilityCdr: { nights_embrace: 30 } }], ['death_mark', 'Death Mark', '+15% damage to enemies below half health.', 'skull', { vsLowHpPct: 15 }]]],
    [60, [['evasion', 'Evasion', 'Dodging costs 25% less stamina.', 'dash', { special: ['cheap_dodge'] }], ['venom', 'Venom', '+20% damage over time.', 'poison', { special: ['dot_boost'] }]]],
    [70, [['assassin', 'Assassin', '+20% crit damage.', 'dagger', { critDmgPct: 20 }], ['quick_blades', 'Quick Blades', '+12% attack speed.', 'dash', { attackSpeedPct: 12 }], ['shade', 'Shade', '+15 Finesse.', 'shadow', { stats: { finesse: 15 } }]]],
    [80, [['dagger_dance', 'Dagger Dance', 'Twin Daggers cooldown −40%.', 'dagger', { abilityCdr: { twin_daggers: 40 } }], ['ambush', 'Ambush', 'After dodging, your next attack deals 30% more.', 'shadow', { special: ['dodge_empower'] }]]],
    [90, [['vanish', 'Vanish', 'Kills make you unseen for 2 s.', 'shadow', { special: ['kill_vanish'] }], ['killers_instinct', "Killer's Instinct", '+10% damage.', 'dagger', { damagePct: 10 }]]],
    [100, [['lyssas_shadow', "Lyssa's Shadow", '+20% damage, +10% crit chance.', 'moon', { damagePct: 20, critChance: 10 }], ['phantom', 'Phantom', '−15% damage taken, +10% movement speed.', 'shadow', { dmgTakenPct: -15, moveSpeedPct: 10 }]]],
  ]);

// =============================================================================================== MAGUS
path('magus', 'pyromancer', 'Pyromancer', 'Fire damage', 'Burn the corruption out of the island.',
  ['kindling', 'Kindling', 'Your attacks apply Burn.', 'flame', { onHit: { status: 'burn', chance: 0.6, duration: 4 } }],
  ['firestorm', 'Firestorm', 'Rain fire on an area for 3 s.', 'flame', { act: { mana: 24, cd: 10, anim: 'channel', cast: 0.35, effects: [aoe(6, 0.9, 'target', { ticks: 6, interval: 0.5, dtype: 'fire', status: 'burn', statusDur: 3, visual: 'fire' })] } }],
  ['meteor', 'Meteor', 'Call a meteor down after a short delay.', 'comet', { act: { mana: 30, cd: 14, anim: 'channel', cast: 0.4, effects: [aoe(5, 5.0, 'target', { delay: 1.1, dtype: 'fire', posture: 45, knock: 6, status: 'burn', statusDur: 5, visual: 'fire' })] } }],
  ['flame_of_theonis', 'Flame of Theonis', 'Become living fire: a ring of flame erupts, and your spells burn twice as hot for 10 s.', 'sun', { ult: { mana: 45, cd: 80, anim: 'channel', cast: 0.4, effects: [aoe(9, 6, 'self', { dtype: 'fire', status: 'burn', statusDur: 6, knock: 5, visual: 'fire' }), buff('empower', 10, { magnitude: 50 })] } }],
  [
    [30, [['searing', 'Searing', '+15% fire damage.', 'flame', { magicPct: 15 }], ['wildfire', 'Wildfire', 'Burning enemies spread Burn when they die.', 'flame', { special: ['burn_spread'] }]]],
    [40, [['inferno', 'Inferno', 'Firestorm deals 35% more damage.', 'flame', { abilityDamage: { firestorm: 35 } }], ['fireball', 'Fireball', 'Arcane Bolt becomes a fiery explosion (+40%).', 'flame', { abilityDamage: { arcane_bolt: 40 } }],
      ['flame_wave', 'Flame Wave', 'A rolling wave of fire.', 'flame', { act: { mana: 20, cd: 8, anim: 'cast', cast: 0.25, effects: [proj(2.6, { speed: 24, range: 22, radius: 2.0, pierce: true, dtype: 'fire', status: 'burn', statusDur: 4, visual: 'fire', size: 2.5 })] } }]]],
    [50, [['eternal_flame', 'Eternal Flame', 'Flame of Theonis cooldown −30%.', 'sun', { abilityCdr: { flame_of_theonis: 30 } }], ['combustion', 'Combustion', '+20% damage over time.', 'flame', { special: ['dot_boost'] }]]],
    [60, [['meteor_shower', 'Meteor Shower', 'Meteor cooldown −35%.', 'comet', { abilityCdr: { meteor: 35 } }], ['heat_shield', 'Heat Shield', 'Casting grants a small shield.', 'ward', { special: ['shield_on_cast'] }]]],
    [70, [['pyromania', 'Pyromania', '+10% damage.', 'flame', { damagePct: 10 }], ['scholar', 'Scholar', '+15 Arcana.', 'book', { stats: { arcana: 15 } }], ['flash_fire', 'Flash Fire', '+10% cooldown reduction.', 'spark', { cdrPct: 10 }]]],
    [80, [['cataclysm', 'Cataclysm', 'Meteor deals 40% more damage.', 'comet', { abilityDamage: { meteor: 40 } }], ['firestorm_mastery', 'Living Storm', 'Firestorm cooldown −40%.', 'flame', { abilityCdr: { firestorm: 40 } }]]],
    [90, [['phoenix', 'Phoenix', 'Once per minute, survive a killing blow at 1 HP.', 'wing', { special: ['cheat_death'] }], ['blaze', 'Blaze', '+15% crit damage, +5% crit.', 'flame', { critDmgPct: 15, critChance: 5 }]]],
    [100, [['sun_incarnate', 'Sun Incarnate', '+25% fire damage.', 'sun', { magicPct: 25 }], ['ashen_crown', 'Ashen Crown', '+15% damage, −10% mana cost.', 'flame', { damagePct: 15, manaCostPct: -10 }]]],
  ]);

path('magus', 'cryomancer', 'Cryomancer', 'Control', 'Slow the world to a standstill, then shatter it.',
  ['frostbite', 'Frostbite', 'Attacks apply Chill; three stacks Freeze.', 'snow', { onHit: { status: 'chill', chance: 0.7, duration: 4 } }],
  ['ice_prison', 'Ice Prison', 'Encase enemies at a point in ice.', 'snow', { act: { mana: 22, cd: 12, anim: 'cast', cast: 0.3, effects: [aoe(3.5, 1.6, 'target', { dtype: 'frost', status: 'freeze', statusDur: 2.5, visual: 'ice' })] } }],
  ['glacial_wall', 'Glacial Wall', 'Raise a wall of ice that blocks projectiles and chills.', 'wall', { act: { mana: 20, cd: 16, anim: 'channel', cast: 0.3, effects: [{ kind: 'barrier', radius: 5, duration: 6, blocksProjectiles: true }, aoe(5, 0.6, 'self', { dtype: 'frost', status: 'chill', statusDur: 4, visual: 'ice' })] } }],
  ['eternal_winter', 'Eternal Winter', 'A blizzard engulfs everything around you for 6 s.', 'snow', { ult: { mana: 45, cd: 80, anim: 'channel', cast: 0.4, effects: [aoe(11, 1.3, 'self', { ticks: 12, interval: 0.5, dtype: 'frost', status: 'chill', statusDur: 2, visual: 'ice' })] } }],
  [
    [30, [['deep_cold', 'Deep Cold', '+15% frost damage.', 'snow', { magicPct: 15 }], ['shatter', 'Shatter', 'Frozen enemies take 50% more damage from your next hit.', 'snow', { special: ['freeze_shatter'] }]]],
    [40, [['cold_cell', 'Cold Cell', 'Ice Prison cooldown −35%.', 'snow', { abilityCdr: { ice_prison: 35 } }], ['frost_bolt', 'Frost Bolt', 'Arcane Bolt deals 30% more and chills.', 'snow', { abilityDamage: { arcane_bolt: 30 } }],
      ['ice_lance', 'Ice Lance', 'A piercing lance of ice.', 'snow', { act: { mana: 16, cd: 5, anim: 'cast', cast: 0.2, effects: [proj(2.6, { speed: 60, range: 40, pierce: true, dtype: 'frost', status: 'chill', statusDur: 4, visual: 'ice', size: 1.4 })] } }]]],
    [50, [['long_winter', 'Long Winter', 'Eternal Winter cooldown −30%.', 'snow', { abilityCdr: { eternal_winter: 30 } }], ['ice_armor', 'Ice Armor', '−12% damage taken.', 'ward', { dmgTakenPct: -12 }]]],
    [60, [['permafrost', 'Permafrost', 'Ward absorbs 50% more.', 'ward', { abilityDamage: { ward: 50 } }], ['cold_snap', 'Cold Snap', '+10% cooldown reduction.', 'spark', { cdrPct: 10 }]]],
    [70, [['winter_mind', 'Winter Mind', '+15 Arcana.', 'book', { stats: { arcana: 15 } }], ['frozen_heart', 'Frozen Heart', '+12% max HP.', 'heart', { maxHpPct: 12 }], ['hailstorm', 'Hailstorm', '+10% damage.', 'snow', { damagePct: 10 }]]],
    [80, [['fortress_of_ice', 'Fortress of Ice', 'Glacial Wall cooldown −40%.', 'wall', { abilityCdr: { glacial_wall: 40 } }], ['absolute_zero', 'Absolute Zero', 'Ice Prison deals 60% more damage.', 'snow', { abilityDamage: { ice_prison: 60 } }]]],
    [90, [['glacier', 'Glacier', '−10% damage taken.', 'shield', { dmgTakenPct: -10 }], ['brittle', 'Brittle', '+20% crit damage.', 'snow', { critDmgPct: 20 }]]],
    [100, [['winters_crown', "Winter's Crown", '+25% frost damage.', 'snow', { magicPct: 25 }], ['stillness', 'Stillness', '+15% damage, +15% cooldown reduction.', 'spark', { damagePct: 15, cdrPct: 15 }]]],
  ]);

path('magus', 'oracle', 'Oracle', 'Support and healing', 'Sees what is coming and keeps everyone standing.',
  ['foresight', 'Foresight', 'Enemy attacks are telegraphed earlier for you; dodge windows are 30% longer.', 'eye', { special: ['foresight'] }],
  ['healing_light', 'Healing Light', 'Heal yourself and allies around you.', 'heart', { act: { mana: 22, cd: 8, anim: 'channel', cast: 0.3, effects: [{ kind: 'heal', amount: 0.25, radius: 12, pct: true }] } }],
  ['fates_shield', "Fate's Shield", 'Shield yourself and nearby allies.', 'ward', { act: { mana: 24, cd: 14, anim: 'cast', cast: 0.25, effects: [{ kind: 'shield', amount: 0.2, duration: 8, radius: 12 }] } }],
  ['sanctuary', 'Sanctuary', 'Holy ground: heals allies over time and revives the fallen.', 'sun', { ult: { mana: 50, cd: 90, anim: 'channel', cast: 0.5, effects: [{ kind: 'heal', amount: 0.5, radius: 12, revive: true, pct: true }, buff('regen', 10, { radius: 12, target: 'allies' })] } }],
  [
    [30, [['mender', 'Mender', '+15% healing done.', 'heart', { healPct: 15 }], ['clarity', 'Clarity', '+20% mana regeneration.', 'swirl', { manaRegenPct: 20 }]]],
    [40, [['radiance', 'Radiance', 'Healing Light heals 35% more.', 'heart', { abilityDamage: { healing_light: 35 } }], ['bulwark_of_fate', 'Bulwark of Fate', "Fate's Shield cooldown −35%.", 'ward', { abilityCdr: { fates_shield: 35 } }],
      ['holy_bolt', 'Holy Bolt', 'A radiant bolt that damages foes.', 'sun', { act: { mana: 14, cd: 4, anim: 'cast', cast: 0.2, effects: [proj(2.4, { speed: 44, range: 40, homing: true, dtype: 'holy', visual: 'holy' })] } }]]],
    [50, [['eternal_sanctuary', 'Eternal Sanctuary', 'Sanctuary cooldown −30%.', 'sun', { abilityCdr: { sanctuary: 30 } }], ['guardian_angel', 'Guardian Angel', 'Once per minute, survive a killing blow at 1 HP.', 'wing', { special: ['cheat_death'] }]]],
    [60, [['wellspring', 'Wellspring', 'Slowly regenerate health.', 'heart', { special: ['slow_regen'] }], ['prophecy', 'Prophecy', '+10% cooldown reduction.', 'eye', { cdrPct: 10 }]]],
    [70, [['devotion', 'Devotion', '+15 Spirit.', 'heart', { stats: { spirit: 15 } }], ['blessed_aura', 'Blessed Aura', 'Allies near you regenerate health.', 'sun', { special: ['heal_aura'] }], ['seer', 'Seer', '+10% damage.', 'eye', { damagePct: 10 }]]],
    [80, [['miracle', 'Miracle', 'Healing Light cooldown −40%.', 'heart', { abilityCdr: { healing_light: 40 } }], ['aegis_of_fate', 'Aegis of Fate', "Fate's Shield absorbs 50% more.", 'ward', { abilityDamage: { fates_shield: 50 } }]]],
    [90, [['serene', 'Serene', '−10% damage taken.', 'ward', { dmgTakenPct: -10 }], ['lifebloom', 'Lifebloom', '+20% healing done.', 'leaf', { healPct: 20 }]]],
    [100, [['voice_of_theonis', 'Voice of Theonis', '+30% healing and −15% mana cost.', 'sun', { healPct: 30, manaCostPct: -15 }], ['all_seeing', 'All-Seeing', '+15% damage, +15% cooldown reduction.', 'eye', { damagePct: 15, cdrPct: 15 }]]],
  ]);

// =============================================================================================== RUNEBLADE
path('runeblade', 'spellblade', 'Spellblade', 'Elemental melee', 'Steel and storm in the same stroke.',
  ['infusion', 'Infusion', 'Each Rune Burst swaps your weapon element: fire (burn), frost (chill), storm (stun chance).', 'rune', { special: ['infusion'] }],
  ['elemental_edge', 'Elemental Edge', 'A cut that carries your current element.', 'blade', { act: { mana: 14, cd: 5, anim: 'attack3', cast: 0.15, effects: [melee(3.2, 90, 2.6, { posture: 18, dtype: 'magic', visual: 'rune' })], runeSpender: true } }],
  ['storm_lunge', 'Storm Lunge', 'Lunge through enemies as lightning.', 'lightning', { act: { mana: 16, cd: 8, anim: 'thrust', cast: 0.05, effects: [{ kind: 'dash', distance: 10, damage: 2.2, iframes: true, visual: 'storm', status: 'stun', statusDur: 0.4 }] } }],
  ['blade_of_kharon_vel', 'Blade of Kharon-Vel', 'Your blade grows into a towering rune sword for one devastating sweep.', 'blade', { ult: { mana: 40, cd: 70, anim: 'heavy', cast: 0.4, effects: [melee(8, 220, 7.5, { posture: 60, dtype: 'magic', knock: 6, visual: 'rune' })] } }],
  [
    [30, [['elemental_flow', 'Elemental Flow', '+12% magic damage.', 'rune', { magicPct: 12 }], ['charged_steel', 'Charged Steel', '+2 maximum Rune Charge.', 'rune', { special: ['rune_max'] }]]],
    [40, [['edge_mastery', 'Edge Mastery', 'Elemental Edge deals 35% more damage.', 'blade', { abilityDamage: { elemental_edge: 35 } }], ['burst_mastery', 'Burst Mastery', 'Rune Burst deals 40% more damage.', 'burst', { abilityDamage: { rune_burst: 40 } }],
      ['flame_blade', 'Flame Blade', 'Set your blade alight: hits burn for 8 s.', 'flame', { act: { mana: 18, cd: 16, anim: 'cast', cast: 0.2, effects: [buff('empower', 8, { magnitude: 15 })], mods: { onHit: { status: 'burn', chance: 1, duration: 4 } } } }]]],
    [50, [['kharons_reach', "Kharon's Reach", 'Blade of Kharon-Vel cooldown −30%.', 'blade', { abilityCdr: { blade_of_kharon_vel: 30 } }], ['elemental_overload', 'Overload', 'Spending 5 Rune Charge at once restores 15 mana.', 'spark', { special: ['rune_mana'] }]]],
    [60, [['thunderstep', 'Thunderstep', 'Storm Lunge cooldown −35%.', 'lightning', { abilityCdr: { storm_lunge: 35 } }], ['spell_ward', 'Spell Ward', '−10% damage taken.', 'ward', { dmgTakenPct: -10 }]]],
    [70, [['rune_scholar', 'Rune Scholar', '+15 Arcana.', 'book', { stats: { arcana: 15 } }], ['sword_saint', 'Sword Saint', '+15 Might.', 'blade', { stats: { might: 15 } }], ['tempo', 'Tempo', '+10% attack speed.', 'dash', { attackSpeedPct: 10 }]]],
    [80, [['storm_mastery', 'Storm Mastery', 'Storm Lunge deals 50% more damage.', 'lightning', { abilityDamage: { storm_lunge: 50 } }], ['rune_engine', 'Rune Engine', 'Melee hits build an extra Rune Charge 30% of the time.', 'rune', { special: ['rune_gain'] }]]],
    [90, [['arc_blade', 'Arc Blade', '+8% crit chance.', 'lightning', { critChance: 8 }], ['elemental_body', 'Elemental Body', '+12% max HP.', 'heart', { maxHpPct: 12 }]]],
    [100, [['avatar_of_oaths', 'Avatar of Oaths', '+20% damage.', 'rune', { damagePct: 20 }], ['three_elements', 'Three Elements', '+15% magic damage, +10% cooldown reduction.', 'spark', { magicPct: 15, cdrPct: 10 }]]],
  ]);

path('runeblade', 'hexknight', 'Hexknight', 'Curses and drain', 'Every wound you open feeds you.',
  ['lifebind', 'Lifebind', 'Damage you deal heals you for 8%.', 'heart', { lifestealPct: 8 }],
  ['hex_of_ruin', 'Hex of Ruin', 'Curse an area: damage over time and Curse stacks.', 'hex', { act: { mana: 18, cd: 9, anim: 'cast', cast: 0.25, effects: [aoe(4.5, 0.6, 'target', { ticks: 8, interval: 0.5, status: 'curse', statusDur: 6, dtype: 'void', visual: 'void' })] } }],
  ['soul_rend', 'Soul Rend', 'Tear at an enemy’s soul: heavy damage that heals you.', 'skull', { act: { mana: 20, cd: 10, anim: 'attack3', cast: 0.2, effects: [melee(3, 60, 3.2, { posture: 20, dtype: 'void', visual: 'void' })], mods: { lifestealPct: 30 }, runeSpender: true } }],
  ['oathbreaker', 'Oathbreaker', 'Curse everything around you: heavy Curse, damage over time and Slow.', 'hex', { ult: { mana: 45, cd: 75, anim: 'slam', cast: 0.4, effects: [aoe(10, 3, 'self', { status: 'curse', statusDur: 10, dtype: 'void', visual: 'void', posture: 40 }), aoe(10, 0.8, 'self', { ticks: 10, interval: 0.6, status: 'slow', statusDur: 1.2, dtype: 'void', visual: 'void' })] } }],
  [
    [30, [['dark_pact', 'Dark Pact', '+8% damage, +5% lifesteal.', 'blood', { damagePct: 8, lifestealPct: 5 }], ['malice', 'Malice', 'Melee hits have a 25% chance to Curse.', 'hex', { onHit: { status: 'curse', chance: 0.25, duration: 6 } }]]],
    [40, [['ruinous_hex', 'Ruinous Hex', 'Hex of Ruin deals 40% more damage.', 'hex', { abilityDamage: { hex_of_ruin: 40 } }], ['soul_feast', 'Soul Feast', 'Soul Rend cooldown −35%.', 'skull', { abilityCdr: { soul_rend: 35 } }],
      ['grasp', 'Grasp of the Grave', 'Pull enemies to you and Curse them.', 'chain', { act: { mana: 18, cd: 12, anim: 'cast', cast: 0.2, effects: [aoe(9, 0.8, 'self', { pull: 8, status: 'curse', statusDur: 6, dtype: 'void', visual: 'void' })] } }]]],
    [50, [['broken_oath', 'Broken Oath', 'Oathbreaker cooldown −30%.', 'hex', { abilityCdr: { oathbreaker: 30 } }], ['undying', 'Undying', 'Once per minute, survive a killing blow at 1 HP.', 'skull', { special: ['cheat_death'] }]]],
    [60, [['blood_rite', 'Blood Rite', '+12% max HP.', 'heart', { maxHpPct: 12 }], ['plague', 'Plague', '+20% damage over time.', 'poison', { special: ['dot_boost'] }]]],
    [70, [['hexblade', 'Hexblade', '+15 Arcana.', 'hex', { stats: { arcana: 15 } }], ['dread', 'Dread', '+10% damage.', 'skull', { damagePct: 10 }], ['blackened_steel', 'Blackened Steel', '−10% damage taken.', 'shield', { dmgTakenPct: -10 }]]],
    [80, [['rend_mastery', 'Rend Mastery', 'Soul Rend deals 50% more damage.', 'skull', { abilityDamage: { soul_rend: 50 } }], ['curse_mastery', 'Curse Mastery', 'Hex of Ruin cooldown −40%.', 'hex', { abilityCdr: { hex_of_ruin: 40 } }]]],
    [90, [['vampiric', 'Vampiric', '+6% lifesteal.', 'blood', { lifestealPct: 6 }], ['doom', 'Doom', '+15% damage to enemies below half health.', 'skull', { vsLowHpPct: 15 }]]],
    [100, [['lord_of_ruin', 'Lord of Ruin', '+20% damage, +5% lifesteal.', 'hex', { damagePct: 20, lifestealPct: 5 }], ['deathless', 'Deathless', '−15% damage taken, +15% max HP.', 'skull', { dmgTakenPct: -15, maxHpPct: 15 }]]],
  ]);

path('runeblade', 'duelist', 'Duelist', 'Parry master (PvP)', 'Read every swing; answer every mistake.',
  ['riposte', 'Riposte', 'Perfect parries refund all stamina and strike back automatically.', 'blade', { special: ['riposte'] }],
  ['feint', 'Feint', 'A false swing: your next real hit within 3 s deals 40% more.', 'blade', { act: { mana: 10, cd: 8, anim: 'attack1', cast: 0.05, effects: [buff('empower', 3, { magnitude: 40 })] } }],
  ['perfect_guard', 'Perfect Guard', 'For 1.5 s every hit you take counts as a perfect parry.', 'shield', { act: { mana: 16, cd: 16, anim: 'cast', cast: 0.0, effects: [buff('fortify', 1.5, { magnitude: 100 })], mods: { special: ['perfect_guard'] } } }],
  ['thousand_cuts', 'Thousand Cuts', 'A blinding flurry: twelve cuts in a moment.', 'blade', { ult: { mana: 40, cd: 70, anim: 'attack3', cast: 0.1, effects: [melee(3.4, 120, 0.9, { hits: 12, posture: 6, visual: 'slash' })] } }],
  [
    [30, [['footwork', 'Footwork', 'Dodging costs 25% less stamina.', 'dash', { special: ['cheap_dodge'] }], ['precision', 'Precision', '+10% crit chance.', 'eye', { critChance: 10 }]]],
    [40, [['long_feint', 'Long Feint', 'Feint cooldown −40%.', 'blade', { abilityCdr: { feint: 40 } }], ['iron_guard', 'Iron Guard', 'Perfect Guard cooldown −35%.', 'shield', { abilityCdr: { perfect_guard: 35 } }],
      ['lunge', 'Duelist Lunge', 'A lightning-fast lunge that staggers.', 'dash', { act: { mana: 12, cd: 6, anim: 'thrust', cast: 0.05, effects: [{ kind: 'dash', distance: 6, damage: 2.4 }, melee(2.5, 40, 0.5, { posture: 30 })] } }]]],
    [50, [['endless_cuts', 'Endless Cuts', 'Thousand Cuts cooldown −30%.', 'blade', { abilityCdr: { thousand_cuts: 30 } }], ['showman', 'Showman', 'Perfect parries grant Empower for 3 s.', 'sun', { special: ['parry_empower'] }]]],
    [60, [['parry_heal_d', 'Second Wind', 'Perfect parries heal you for 5%.', 'heart', { special: ['parry_heal'] }], ['dancer', 'Dancer', '+10% movement speed.', 'dash', { moveSpeedPct: 10 }]]],
    [70, [['blade_master', 'Blade Master', '+15 Finesse.', 'blade', { stats: { finesse: 15 } }], ['gladiator', 'Gladiator', '+15% damage against players.', 'helmet', { special: ['pvp_damage'] }], ['cutthroat', 'Cutthroat', '+20% crit damage.', 'blade', { critDmgPct: 20 }]]],
    [80, [['flurry', 'Flurry', '+12% attack speed.', 'dash', { attackSpeedPct: 12 }], ['counterplay', 'Counterplay', 'Riposte strikes deal double damage.', 'blade', { special: ['riposte_boost'] }]]],
    [90, [['untouchable', 'Untouchable', 'Dodge i-frames last 30% longer.', 'shadow', { special: ['long_iframes'] }], ['duelist_resolve', 'Resolve', '−10% damage taken.', 'shield', { dmgTakenPct: -10 }]]],
    [100, [['kharons_champion', "Kharon-Vel's Champion", '+20% damage and +10% crit chance.', 'blade', { damagePct: 20, critChance: 10 }], ['perfect_form', 'Perfect Form', 'The parry window is 50% wider.', 'shield', { special: ['wide_parry'] }]]],
  ]);

// =============================================================================================== STARCALLER
path('starcaller', 'astromancer', 'Astromancer', 'Heavy magic artillery', 'Bring the heavens down on their heads.',
  ['supernova', 'Supernova', 'Every 5th ability explodes around its target.', 'sun', { special: ['supernova'] }],
  ['starfall', 'Starfall', 'Stars rain on an area for 2 s.', 'star', { act: { mana: 24, cd: 10, anim: 'channel', cast: 0.35, effects: [aoe(6, 1.1, 'target', { ticks: 5, interval: 0.4, dtype: 'magic', visual: 'star' })] } }],
  ['black_hole', 'Black Hole', 'Tear open space: pulls enemies together and crushes them.', 'vortex', { act: { mana: 30, cd: 16, anim: 'channel', cast: 0.4, effects: [aoe(9, 0.9, 'target', { pull: 10, ticks: 6, interval: 0.5, dtype: 'void', visual: 'void' }), aoe(4, 3.5, 'target', { delay: 3, dtype: 'void', visual: 'void', posture: 40 })] } }],
  ['wrath_of_astraia', 'Wrath of Astraia', 'Astraia hurls a constellation at the ground ahead.', 'sun', { ult: { mana: 45, cd: 80, anim: 'channel', cast: 0.5, effects: [aoe(10, 8, 'forward', { offset: 8, delay: 1.0, dtype: 'magic', posture: 60, knock: 8, visual: 'star' })] } }],
  [
    [30, [['stellar_power', 'Stellar Power', '+12% magic damage.', 'star', { magicPct: 12 }], ['bright_stars', 'Bright Stars', 'Your orbiting stars deal 40% more.', 'star', { special: ['star_power'] }]]],
    [40, [['meteor_rain', 'Meteor Rain', 'Starfall deals 35% more damage.', 'star', { abilityDamage: { starfall: 35 } }], ['event_mass', 'Event Mass', 'Black Hole cooldown −35%.', 'vortex', { abilityCdr: { black_hole: 35 } }],
      ['nova_bolt', 'Nova Bolt', 'A collapsing star that explodes.', 'sun', { act: { mana: 18, cd: 6, anim: 'cast', cast: 0.25, effects: [proj(2.8, { speed: 34, range: 40, aoe: 4, dtype: 'magic', visual: 'star', size: 1.6 })] } }]]],
    [50, [['astraias_favour', "Astraia's Favour", 'Wrath of Astraia cooldown −30%.', 'sun', { abilityCdr: { wrath_of_astraia: 30 } }], ['hypernova', 'Hypernova', 'Supernova triggers every 4th ability.', 'sun', { special: ['fast_supernova'] }]]],
    [60, [['orbit', 'Wide Orbit', '+1 maximum orbiting star.', 'star', { special: ['star_extra'] }], ['astral_mind', 'Astral Mind', '+10% cooldown reduction.', 'spark', { cdrPct: 10 }]]],
    [70, [['starborn', 'Starborn', '+15 Arcana.', 'star', { stats: { arcana: 15 } }], ['zenith', 'Zenith', '+10% damage.', 'sun', { damagePct: 10 }], ['twinkle', 'Twinkle', '+8% crit chance.', 'eye', { critChance: 8 }]]],
    [80, [['singularity', 'Singularity', 'Black Hole deals 50% more damage.', 'vortex', { abilityDamage: { black_hole: 50 } }], ['starstorm', 'Starstorm', 'Starfall cooldown −40%.', 'star', { abilityCdr: { starfall: 40 } }]]],
    [90, [['cosmic_shell', 'Cosmic Shell', '−10% damage taken.', 'ward', { dmgTakenPct: -10 }], ['radiant', 'Radiant', '+20% crit damage.', 'sun', { critDmgPct: 20 }]]],
    [100, [['heavenfall', 'Heavenfall', '+25% magic damage.', 'sun', { magicPct: 25 }], ['astral_lord', 'Astral Lord', '+15% damage, −15% mana cost.', 'star', { damagePct: 15, manaCostPct: -15 }]]],
  ]);

path('starcaller', 'fateweaver', 'Fateweaver', 'Support and debuff', 'Pulls the threads that decide who lives.',
  ['threads_of_fate', 'Threads of Fate', 'Buffs and heals you cast on yourself also reach your nearest ally.', 'thread', { special: ['threads'] }],
  ['doom_mark', 'Doom Mark', 'Mark a foe for doom: it takes 25% more damage from everyone.', 'eye', { act: { mana: 16, cd: 12, anim: 'cast', cast: 0.2, effects: [proj(0.8, { speed: 60, range: 40, homing: true, status: 'curse', statusDur: 10, dtype: 'magic', visual: 'void' })] } }],
  ['twist_fate', 'Twist Fate', 'Swap places with your target.', 'swap', { act: { mana: 14, cd: 10, anim: 'cast', cast: 0.1, effects: [{ kind: 'swap', range: 25 }] } }],
  ['destinys_end', "Destiny's End", 'Seal the fate of everything nearby: heavy Curse and stun, then heal allies.', 'eye', { ult: { mana: 45, cd: 80, anim: 'channel', cast: 0.4, effects: [aoe(10, 3.5, 'self', { status: 'stun', statusDur: 1.5, dtype: 'magic', visual: 'holy' }), buff('curse', 8, { radius: 10, target: 'enemies' }), { kind: 'heal', amount: 0.3, radius: 12, pct: true }] } }],
  [
    [30, [['weaver', 'Weaver', '+15% healing done.', 'heart', { healPct: 15 }], ['ill_omen', 'Ill Omen', 'Hits have a 20% chance to Curse.', 'eye', { onHit: { status: 'curse', chance: 0.2, duration: 6 } }]]],
    [40, [['deep_doom', 'Deep Doom', 'Doom Mark cooldown −35%.', 'eye', { abilityCdr: { doom_mark: 35 } }], ['fickle', 'Fickle Fate', 'Twist Fate cooldown −40%.', 'swap', { abilityCdr: { twist_fate: 40 } }],
      ['star_mend', 'Star Mend', 'Heal allies around you.', 'heart', { act: { mana: 20, cd: 10, anim: 'channel', cast: 0.3, effects: [{ kind: 'heal', amount: 0.22, radius: 12, pct: true }] } }]]],
    [50, [['final_destiny', 'Final Destiny', "Destiny's End cooldown −30%.", 'eye', { abilityCdr: { destinys_end: 30 } }], ['protected', 'Protected by Fate', 'Once per minute, survive a killing blow at 1 HP.', 'wing', { special: ['cheat_death'] }]]],
    [60, [['guiding_star', 'Guiding Star', 'Allies near you deal 8% more damage.', 'star', { special: ['ally_damage_aura'] }], ['fortune', 'Fortune', '+10% crit chance.', 'eye', { critChance: 10 }]]],
    [70, [['loom', 'The Loom', '+15 Spirit.', 'thread', { stats: { spirit: 15 } }], ['norn', 'Norn', '+10% cooldown reduction.', 'spark', { cdrPct: 10 }], ['fate_armor', 'Fate Armor', '−10% damage taken.', 'ward', { dmgTakenPct: -10 }]]],
    [80, [['doomsayer', 'Doomsayer', 'Doom Mark deals 100% more damage.', 'eye', { abilityDamage: { doom_mark: 100 } }], ['life_thread', 'Life Thread', 'Allies near you regenerate health.', 'heart', { special: ['heal_aura'] }]]],
    [90, [['destined', 'Destined', '+12% max HP.', 'heart', { maxHpPct: 12 }], ['omen', 'Omen', '+15% damage to cursed enemies.', 'eye', { special: ['curse_bonus'] }]]],
    [100, [['astraias_hand', "Astraia's Hand", '+30% healing, +15% cooldown reduction.', 'sun', { healPct: 30, cdrPct: 15 }], ['fate_sealed', 'Fate Sealed', '+20% damage.', 'eye', { damagePct: 20 }]]],
  ]);

path('starcaller', 'voidwalker', 'Voidwalker', 'Mobile skirmisher', 'Steps between the stars and never where you aim.',
  ['phase', 'Phase', 'Your dashes pass through attacks (full i-frames).', 'void', { special: ['phase'] }],
  ['rift_shot', 'Rift Shot', 'A void arrow that rips a slowing rift where it lands.', 'void', { act: { mana: 16, cd: 6, anim: 'shoot', cast: 0.2, effects: [proj(2.4, { speed: 65, range: 55, aoe: 3, status: 'slow', statusDur: 3, dtype: 'void', visual: 'void' })] } }],
  ['void_step', 'Void Step', 'Step forward through the void; you snap back to where you started after 3 s.', 'blink', { act: { mana: 12, cd: 8, anim: 'cast', cast: 0.0, effects: [{ kind: 'teleport', distance: 12, recall: 3 }] } }],
  ['event_horizon', 'Event Horizon', 'Collapse a singularity around you: pulls enemies in, then detonates.', 'vortex', { ult: { mana: 45, cd: 75, anim: 'channel', cast: 0.4, effects: [aoe(12, 1, 'self', { pull: 12, ticks: 4, interval: 0.5, dtype: 'void', visual: 'void' }), aoe(6, 6.5, 'self', { delay: 2.2, dtype: 'void', posture: 60, knock: 8, visual: 'void' })] } }],
  [
    [30, [['void_touched', 'Void-touched', '+12% magic damage.', 'void', { magicPct: 12 }], ['fleet', 'Fleet', '+10% movement speed.', 'dash', { moveSpeedPct: 10 }]]],
    [40, [['rift_mastery', 'Rift Mastery', 'Rift Shot deals 35% more damage.', 'void', { abilityDamage: { rift_shot: 35 } }], ['comet_trail', 'Comet Trail', 'Comet Dash cooldown −35%.', 'comet', { abilityCdr: { comet_dash: 35 } }],
      ['blink_strike', 'Blink Strike', 'Blink to your target and strike.', 'blink', { act: { mana: 14, cd: 7, anim: 'attack3', cast: 0.0, effects: [{ kind: 'teleport', distance: 20, toTarget: true }, melee(2.6, 90, 2.4, { posture: 20, dtype: 'void', visual: 'void' })] } }]]],
    [50, [['horizon_mastery', 'Beyond the Horizon', 'Event Horizon cooldown −30%.', 'vortex', { abilityCdr: { event_horizon: 30 } }], ['phase_shift', 'Phase Shift', 'After dashing, your next attack deals 30% more.', 'void', { special: ['dodge_empower'] }]]],
    [60, [['quick_step', 'Quick Step', 'Dodging costs 25% less stamina.', 'dash', { special: ['cheap_dodge'] }], ['dark_matter', 'Dark Matter', '+10% damage.', 'void', { damagePct: 10 }]]],
    [70, [['void_mind', 'Void Mind', '+15 Finesse.', 'void', { stats: { finesse: 15 } }], ['slipstream', 'Slipstream', '+12% attack speed.', 'dash', { attackSpeedPct: 12 }], ['null_shell', 'Null Shell', '−10% damage taken.', 'ward', { dmgTakenPct: -10 }]]],
    [80, [['rift_storm', 'Rift Storm', 'Rift Shot cooldown −40%.', 'void', { abilityCdr: { rift_shot: 40 } }], ['long_step', 'Long Step', 'Void Step cooldown −40%.', 'blink', { abilityCdr: { void_step: 40 } }]]],
    [90, [['vanishing_point', 'Vanishing Point', '+20% crit damage.', 'void', { critDmgPct: 20 }], ['outer_dark', 'Outer Dark', '+8% crit chance.', 'eye', { critChance: 8 }]]],
    [100, [['walker_between', 'Walker Between', '+20% damage, +10% movement speed.', 'void', { damagePct: 20, moveSpeedPct: 10 }], ['the_void_answers', 'The Void Answers', '+20% magic damage and 10% cooldown reduction.', 'vortex', { magicPct: 20, cdrPct: 10 }]]],
  ]);

/** Minor nodes every 5 levels between tiers: small automatic bonuses. */
export const MINOR_NODES: Record<number, { stat: 'vigor' | 'might' | 'arcana' | 'finesse' | 'fortitude' | 'spirit' | 'class'; amount: number; label: string }> = {
  5: { stat: 'vigor', amount: 3, label: '+3 Vigor' },
  15: { stat: 'class', amount: 3, label: '+3 to your class’s main stat' },
  25: { stat: 'fortitude', amount: 4, label: '+4 Fortitude' },
  35: { stat: 'class', amount: 4, label: '+4 to your class’s main stat' },
  45: { stat: 'vigor', amount: 5, label: '+5 Vigor' },
  55: { stat: 'spirit', amount: 5, label: '+5 Spirit' },
  65: { stat: 'class', amount: 6, label: '+6 to your class’s main stat' },
  75: { stat: 'fortitude', amount: 6, label: '+6 Fortitude' },
  85: { stat: 'vigor', amount: 7, label: '+7 Vigor' },
  95: { stat: 'class', amount: 8, label: '+8 to your class’s main stat' },
};
