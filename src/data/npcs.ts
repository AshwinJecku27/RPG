import type { Appearance } from './appearances';
import type { ClassId, UnlockRule } from './types';

/**
 * NPCs and their branching dialogue. Dialogue is a graph of nodes; an NPC picks its first `talk` entry whose
 * condition passes. Options can be gated with conditions and fire actions (flags, quests, shops, gifts…).
 */

export type Cond = UnlockRule & {
  /** quest is active and at this step index */
  questAt?: [string, number];
  questActive?: string;
  questDone?: string;
  questNotStarted?: string;
  hasItem?: [string, number];
  minGold?: number;
  night?: boolean;
  /** all listed flags set */
  flags?: string[];
  notClass?: ClassId;
};

export type DAction =
  | { setFlag: string; value?: number | string | boolean }
  | { startQuest: string }
  | { advance: string }
  | { open: 'shop' | 'forge' | 'workbench' | 'jeweler' | 'alchemy' | 'bank' | 'stable' | 'glory' | 'cartographer' | 'arena' | 'respec' | 'travel' | 'skills' }
  | { shop: string }
  | { give: [string, number] }
  | { take: [string, number] }
  | { gold: number }
  | { xp: number }
  | { unlock: string }
  | { teleport: 'vault' | 'agora' };

export interface DOption { text: string; next?: string; cond?: Cond; actions?: DAction[] }
export interface DNode { text: string | string[]; options: DOption[]; speaker?: string }

export interface NpcDef {
  id: string;
  name: string;
  title: string;
  x: number;
  z: number;
  /** absolute height (otherwise ground) */
  y?: number;
  yaw: number;
  look: Partial<Appearance>;
  talk: [Cond | null, string][];
  /** only exists once this rule passes */
  appear?: Cond;
  /** pale ghostly look */
  ghost?: boolean;
  /** wanders slowly within this radius */
  wander?: number;
  /** short line floating above them */
  bark?: string;
}

const L = (o: Partial<Appearance>): Partial<Appearance> => o;
const END: DOption = { text: 'Farewell.' };

export const NPCS: NpcDef[] = [
  // ------------------------------------------------------------------ opening
  {
    id: 'nereus_shore', name: 'Old Nereus', title: 'The last priest', x: 64, z: -955, yaw: Math.PI, ghost: true,
    look: L({ skin: [0.75, 0.85, 0.95], hair: [0.95, 0.95, 1], tunic: [0.82, 0.86, 0.92], tunicTrim: [0.6, 0.75, 0.95], hairStyle: 'long', weapon: 'staff', offhand: 'none', glowEyes: [0.6, 0.9, 1] }),
    appear: { forbidsFlag: 'chose_class' },
    talk: [[{ questAt: ['q_wake', 0] }, 'ner_wake0'], [{ questAt: ['q_wake', 1] }, 'ner_wake1'], [null, 'ner_wake2']],
    bark: 'Wake, traveller…',
  },
  {
    id: 'nereus_shrine', name: 'Old Nereus', title: 'The last priest', x: 118, z: -652, yaw: 0.3, ghost: true,
    look: L({ skin: [0.75, 0.85, 0.95], hair: [0.95, 0.95, 1], tunic: [0.82, 0.86, 0.92], tunicTrim: [0.6, 0.75, 0.95], hairStyle: 'long', weapon: 'staff', offhand: 'none', glowEyes: [0.6, 0.9, 1] }),
    talk: [[{ forbidsFlag: 'chose_class' }, 'ner_shrine0'], [{ questAt: ['q_wake', 3] }, 'ner_shrine1'], [null, 'ner_shrine2']],
  },
  // ------------------------------------------------------------------ Agora
  {
    id: 'nereus', name: 'Old Nereus', title: 'Keeper of the five flames', x: 8, z: 26, yaw: Math.PI, ghost: true,
    look: L({ skin: [0.75, 0.85, 0.95], hair: [0.95, 0.95, 1], tunic: [0.82, 0.86, 0.92], tunicTrim: [0.6, 0.75, 0.95], hairStyle: 'long', weapon: 'staff', offhand: 'none', glowEyes: [0.6, 0.9, 1] }),
    appear: { requiresFlag: 'chose_class' },
    talk: [
      [{ questAt: ['q_agora', 1] }, 'ner_agora'],
      [{ questAt: ['q_vault_key', 0] }, 'ner_key'],
      [{ questAt: ['q_epilogue', 0] }, 'ner_end'],
      [null, 'ner_idle'],
    ],
  },
  {
    id: 'daphne', name: 'Daphne', title: 'Smith of the Agora', x: 70, z: -24, yaw: -Math.PI / 2,
    look: L({ skin: [0.66, 0.44, 0.3], hair: [0.5, 0.18, 0.08], tunic: [0.38, 0.26, 0.18], tunicTrim: [0.7, 0.5, 0.26], hairStyle: 'tied', build: 1.08, weapon: 'greatsword', offhand: 'none', armor: [0.46, 0.32, 0.18] }),
    talk: [[{ questAt: ['q_agora', 2] }, 'daph_intro'], [{ questAt: ['sq_starmetal', 1] }, 'daph_star_done'], [null, 'daph_idle']],
    bark: 'Bronze or iron, I can work it.',
  },
  {
    id: 'iskander', name: 'Iskander', title: 'Jeweler', x: 70, z: 18, yaw: -Math.PI / 2,
    look: L({ skin: [0.58, 0.4, 0.28], hair: [0.12, 0.1, 0.08], tunic: [0.4, 0.18, 0.42], tunicTrim: [0.95, 0.8, 0.3], hairStyle: 'bald', build: 0.94, weapon: 'none', offhand: 'none' }),
    talk: [[{ questAt: ['sq_iskander', 1] }, 'isk_confront'], [null, 'isk_idle']],
    bark: 'Gems sing, if you know how to listen.',
  },
  {
    id: 'melia', name: 'Melia', title: 'Merchant', x: 46, z: -46, yaw: -2.4,
    look: L({ skin: [0.86, 0.66, 0.5], hair: [0.25, 0.14, 0.06], tunic: [0.86, 0.6, 0.22], tunicTrim: [0.5, 0.25, 0.12], hairStyle: 'long', weapon: 'none', offhand: 'none' }),
    talk: [[{ questAt: ['sq_olives', 1] }, 'mel_olives_done'], [null, 'mel_idle']],
    bark: 'Fresh draughts! Honey cakes!',
  },
  {
    id: 'theron', name: 'Captain Theron', title: 'Master of the Arena of Glory', x: -54, z: -70, yaw: 0.8,
    look: L({ skin: [0.62, 0.42, 0.3], hair: [0.3, 0.3, 0.3], tunic: [0.55, 0.12, 0.1], tunicTrim: [0.85, 0.7, 0.4], armor: [0.75, 0.55, 0.28], helmet: 'corinthian', crest: [0.85, 0.75, 0.3], hairStyle: 'short', build: 1.14, weapon: 'spear', offhand: 'shield' }),
    talk: [[null, 'ther_idle']],
    bark: 'Who wants glory?',
  },
  {
    id: 'eudora', name: 'Eudora', title: 'Cartographer', x: -70, z: 12, yaw: Math.PI / 2,
    look: L({ skin: [0.9, 0.72, 0.58], hair: [0.7, 0.5, 0.25], tunic: [0.26, 0.4, 0.36], tunicTrim: [0.85, 0.8, 0.6], hairStyle: 'tied', weapon: 'none', offhand: 'tome' }),
    talk: [[{ questAt: ['sq_survey', 1] }, 'eud_survey_done'], [null, 'eud_idle']],
    bark: 'Every coastline tells a story.',
  },
  {
    id: 'kleon', name: 'Kleon', title: 'Banker', x: -70, z: -22, yaw: Math.PI / 2,
    look: L({ skin: [0.74, 0.54, 0.4], hair: [0.6, 0.6, 0.6], tunic: [0.2, 0.22, 0.36], tunicTrim: [0.9, 0.78, 0.4], hairStyle: 'short', build: 1.1, weapon: 'none', offhand: 'none' }),
    talk: [[null, 'kle_idle']],
  },
  {
    id: 'pyrrha', name: 'Pyrrha', title: 'Beastkeeper', x: -40, z: 46, yaw: 2.2,
    look: L({ skin: [0.8, 0.58, 0.42], hair: [0.65, 0.3, 0.1], tunic: [0.4, 0.5, 0.24], tunicTrim: [0.75, 0.6, 0.3], hairStyle: 'long', weapon: 'none', offhand: 'none', helmet: 'hood' }),
    talk: [[{ questAt: ['sq_first_pet', 1] }, 'pyr_pet_done'], [null, 'pyr_idle']],
    bark: 'Easy now…',
  },
  {
    id: 'hesper', name: 'Hesper', title: 'Herbalist', x: 30, z: -58, yaw: -2.8,
    look: L({ skin: [0.7, 0.5, 0.36], hair: [0.3, 0.35, 0.2], tunic: [0.34, 0.46, 0.3], tunicTrim: [0.7, 0.75, 0.45], hairStyle: 'long', weapon: 'staff', offhand: 'none' }),
    talk: [[null, 'hes_idle']],
  },
  // temple priests (class / path trainers)
  ...(([
    ['areon', 'Priest of Areon', -16, [0.86, 0.36, 0.18]],
    ['lyssa', 'Priestess of Lyssa', -8, [0.62, 0.78, 1.0]],
    ['theonis', 'Priest of Theonis', 0, [0.66, 0.4, 1.0]],
    ['kharon', 'Priest of Kharon-Vel', 8, [0.2, 0.9, 0.82]],
    ['astraia', 'Priestess of Astraia', 16, [1.0, 0.82, 0.36]],
  ] as const).map(([god, title, x, c]): NpcDef => ({
    id: `priest_${god}`, name: title.split(' of ')[0] === 'Priestess' ? 'Priestess' : 'Priest', title, x, z: 82, yaw: Math.PI,
    look: L({ skin: [0.72, 0.52, 0.38], hair: [0.85, 0.85, 0.85], tunic: [0.92, 0.9, 0.84], tunicTrim: [c[0], c[1], c[2]], hairStyle: title.startsWith('Priestess') ? 'long' : 'bald', weapon: 'staff', offhand: 'none' }),
    talk: [[null, 'priest']],
  }))),
  // ------------------------------------------------------------------ out in the world (hidden NPCs)
  {
    id: 'phaedra', name: 'Phaedra', title: 'Hermit of the olives', x: 596, z: -232, yaw: 0.6,
    look: L({ skin: [0.76, 0.56, 0.4], hair: [0.88, 0.88, 0.84], tunic: [0.5, 0.42, 0.28], tunicTrim: [0.4, 0.55, 0.25], hairStyle: 'long', weapon: 'staff', offhand: 'none', helmet: 'hood' }),
    talk: [[null, 'phae_idle']],
  },
  {
    id: 'charon', name: 'The Ferryman', title: 'Who waits at the black water', x: -470, z: 410, yaw: 2.0, ghost: true,
    look: L({ skin: [0.5, 0.5, 0.55], hair: [0.1, 0.1, 0.12], tunic: [0.12, 0.12, 0.16], tunicTrim: [0.35, 0.3, 0.45], hairStyle: 'bald', helmet: 'hood', weapon: 'oar', offhand: 'none', glowEyes: [0.6, 0.5, 1] }),
    talk: [[{ forbidsFlag: 'paid_ferryman' }, 'char_0'], [null, 'char_1']],
  },
  {
    id: 'siren_echo', name: 'The Siren’s Echo', title: 'What remains', x: -690, z: -690, yaw: 0, ghost: true,
    look: L({ skin: [0.6, 0.85, 0.9], hair: [0.25, 0.65, 0.7], tunic: [0.4, 0.75, 0.8], tunicTrim: [0.9, 0.95, 1], hairStyle: 'long', weapon: 'none', offhand: 'none', glowEyes: [0.6, 1, 1] }),
    appear: { requiresFlag: 'boss_siren', forbidsFlag: 'siren_decided' },
    talk: [[null, 'siren_0']],
  },
  {
    id: 'captive', name: 'Ariadne', title: 'Captive of the maze', x: -742, z: -48, yaw: 1.5,
    look: L({ skin: [0.84, 0.64, 0.5], hair: [0.75, 0.5, 0.2], tunic: [0.85, 0.82, 0.76], tunicTrim: [0.85, 0.3, 0.2], hairStyle: 'long', weapon: 'none', offhand: 'none' }),
    appear: { requiresFlag: 'boss_minotaur', forbidsFlag: 'freed_captives' },
    talk: [[null, 'ari_0']],
  },
  {
    id: 'aelia', name: 'Aelia', title: 'Feather-seeker', x: 60, z: 610, yaw: -0.6,
    look: L({ skin: [0.82, 0.66, 0.54], hair: [0.95, 0.95, 0.9], tunic: [0.5, 0.56, 0.75], tunicTrim: [0.95, 0.9, 0.6], hairStyle: 'tied', weapon: 'bow', offhand: 'quiver' }),
    talk: [[{ questAt: ['sq_pegasus', 1] }, 'ael_feathers'], [{ questAt: ['sq_pegasus', 2] }, 'ael_aeth'], [null, 'ael_0']],
  },
  {
    id: 'lykos_wanted', name: 'Wanted poster', title: 'Lykos the bandit', x: 22, z: -168, yaw: Math.PI,
    look: L({ skin: [0.6, 0.5, 0.4], tunic: [0.6, 0.5, 0.35], tunicTrim: [0.6, 0.5, 0.35], hairStyle: 'bald', weapon: 'none', offhand: 'none', material: 'driftwood', build: 0.6, height: 0.6 }),
    talk: [[null, 'poster']],
  },
];

export const DIALOGUE: Record<string, DNode> = {
  // ---------------------------------------------------------------- shore
  ner_wake0: {
    text: ['You live. Good. The sea gave you back, and the island chose you.', 'I am Nereus. Or what is left of him. The husks in the sand are what becomes of those it does not choose.', 'Take up that oar. Strike with the left hand of your mind, guard with the right. Roll away from what you cannot block.'],
    options: [
      { text: 'Who are you, really?', next: 'ner_wake_who' },
      { text: 'I’ll deal with the husks.', actions: [{ advance: 'q_wake' }] },
    ],
  },
  ner_wake_who: {
    text: ['The last priest of the Pentarchy: Areon, Lyssa, Theonis, Kharon-Vel, Astraia. Five gods, five flames, one seal.', 'The flames are guttering. Beneath us the Titan Kronaxis stirs. You will help me, or the island will drown us all.'],
    options: [
      { text: 'I trust you, old man.', actions: [{ setFlag: 'trusted_nereus' }, { advance: 'q_wake' }] },
      { text: 'I’ll decide that myself.', actions: [{ advance: 'q_wake' }] },
    ],
  },
  ner_wake1: { text: 'Three husks, maybe four. Light attacks chain; hold for a heavy. Tap your guard just as a blow lands to parry.', options: [END] },
  ner_wake2: { text: 'Up the cliff path, to the north. The Shrine of Five Flames waits. Follow the blue fire.', options: [END] },
  ner_shrine0: {
    text: ['Five altars. Five gods. Touch the one that calls to you, and it will answer.', 'Choose well. A god does not take back a gift.'],
    options: [{ text: 'Tell me about the gods.', next: 'ner_gods' }, END],
  },
  ner_gods: {
    text: ['Areon, of war and the spear, makes Myrmidons who hold the line.', 'Lyssa, of the hunt and the moon, makes Stalkers who never fight fair.', 'Theonis, of the arcane, makes Magi who bend space.', 'Kharon-Vel, of oaths, makes Runeblades whose steel writes spells.', 'Astraia, of stars and fate, makes Starcallers who fight beside their own constellations.'],
    options: [END],
  },
  ner_shrine1: {
    text: ['So. A god has answered. I felt the flame flicker brighter.', 'Go down to the Agora, the town at the island’s heart. I will meet you by the fountain. A dead man travels quickly.'],
    options: [{ text: 'To the Agora, then.', actions: [{ advance: 'q_wake' }] }],
  },
  ner_shrine2: { text: 'The Agora lies north, where every road meets.', options: [END] },
  // ---------------------------------------------------------------- Agora
  ner_agora: {
    text: ['Welcome to the last safe place on Ithera. The flames guard these walls, for now.', 'The first flame, Areon’s, is choked by roots. The Grove Mother has rotted the Olive Groves to the east.', 'Before you go, see Daphne the Smith in the east stoa. Bare hands do not fell dryads.'],
    options: [{ text: 'I’ll see Daphne.', actions: [{ advance: 'q_agora' }] }],
  },
  ner_key: {
    text: ['Six guardians fallen. Feel it? The flames burn true again, and the seal answers to you.', 'Take this key. Beneath the Temple of the Pentarchy is a door no living priest has opened. Kronaxis waits there.', 'Do not go alone.'],
    options: [{ text: 'Give me the key.', actions: [{ give: ['k_vault', 1] }, { setFlag: 'vault_open' }, { advance: 'q_vault_key' }] }],
  },
  ner_end: {
    text: ['It is done. The Titan is sealed again, and this time the seal is you: all of you, who chose to stand together.', 'There will always be more beneath Ithera than we know. Ruins unexplored. Tablets with names chiselled out. Go and find them.'],
    options: [{ text: 'Rest well, Nereus.', actions: [{ advance: 'q_epilogue' }] }],
  },
  ner_idle: {
    text: 'The flames are counting on you. Check your quest log (J) if you have lost the thread.',
    options: [
      { text: 'Tell me about the gods.', next: 'ner_gods' },
      { text: 'What lies beneath the island?', next: 'ner_titan' },
      END,
    ],
  },
  ner_titan: { text: ['Kronaxis, the Titan who would have drowned the world. The Pentarchy could not kill him, only bind him.', 'There is an old story of a sixth god. I do not tell it. No one does.'], options: [END] },
  daph_intro: {
    text: ['Nereus sent you? Then you are the one the gods picked. Hm. Skinny.', 'Here: a little bronze and a draught or two. My forge is behind me; bring me metal and I’ll make you something worth swinging.'],
    options: [{ text: 'Thank you, Daphne.', actions: [{ give: ['mat_bronze', 4] }, { give: ['c_potion_small', 3] }, { advance: 'q_agora' }] }],
  },
  daph_idle: {
    text: 'Forge is hot. What do you need?',
    options: [
      { text: 'Use the forge.', actions: [{ open: 'forge' }] },
      { text: 'Use the workbench.', actions: [{ open: 'workbench' }] },
      { text: 'Any work for me?', next: 'daph_quest', cond: { questNotStarted: 'sq_starmetal', minLevel: 30 } },
      { text: 'Any work for me?', next: 'daph_ore', cond: { questNotStarted: 'sq_ore' } },
      END,
    ],
  },
  daph_ore: {
    text: 'My bronze stocks are thin. Bring me ten bronze ingots from the veins in the groves and I’ll pay you in coin and sharper steel.',
    options: [{ text: 'I’ll find bronze.', actions: [{ startQuest: 'sq_ore' }] }, END],
  },
  daph_quest: {
    text: ['There’s a metal that falls from the sky: starmetal. It craters the peaks around Stormspire.', 'Bring me three pieces. I’ll show you how a smith says thank you.'],
    options: [{ text: 'I’ll bring starmetal.', actions: [{ startQuest: 'sq_starmetal' }] }, END],
  },
  daph_star_done: {
    text: 'Starmetal. Real starmetal! I owe you, chosen one. Here, let me temper that armour of yours.',
    options: [{ text: 'Glad to help.', cond: { hasItem: ['mat_starmetal', 3] }, actions: [{ take: ['mat_starmetal', 3] }, { setFlag: 'helped_daphne' }, { advance: 'sq_starmetal' }] }, END],
  },
  isk_idle: {
    text: 'Gems, sockets, settings. What will it be?',
    options: [
      { text: 'Open the jeweler’s bench.', actions: [{ open: 'jeweler' }] },
      { text: 'Anything I can do for you?', next: 'isk_quest', cond: { questNotStarted: 'sq_iskander', minLevel: 12 } },
      END,
    ],
  },
  isk_quest: {
    text: ['A bandit captain, Lykos, wears a sapphire that was mine. Stolen, of course. Bring it back?'],
    options: [{ text: 'I’ll find Lykos.', actions: [{ startQuest: 'sq_iskander' }] }, END],
  },
  isk_confront: {
    text: ['You have it! And… you read the letter Lykos carried. Yes. I sold the bandits the plans to the southern gate.', 'They threatened my daughter. Please. Say nothing to the guard.'],
    options: [
      { text: 'Your secret is safe. (Spare him)', actions: [{ setFlag: 'spared_iskander' }, { advance: 'sq_iskander' }] },
      { text: 'The guard will hear of this.', actions: [{ setFlag: 'reported_iskander' }, { gold: 200 }, { advance: 'sq_iskander' }] },
    ],
  },
  mel_idle: {
    text: 'Draughts, bait, rope and luck. Mostly draughts.',
    options: [
      { text: 'Show me your wares.', actions: [{ shop: 'melia' }] },
      { text: 'Need anything?', next: 'mel_quest', cond: { questNotStarted: 'sq_olives' } },
      END,
    ],
  },
  mel_quest: { text: 'The olive harvest is rotting on the trees since the Grove Mother woke. Bring me twelve olives and I’ll make it worth your while.', options: [{ text: 'Twelve olives.', actions: [{ startQuest: 'sq_olives' }] }, END] },
  mel_olives_done: { text: 'Lovely, lovely. Here, as promised.', options: [{ text: 'Here you go.', cond: { hasItem: ['mat_olive', 12] }, actions: [{ take: ['mat_olive', 12] }, { advance: 'sq_olives' }] }, END] },
  ther_idle: {
    text: ['The Arena of Glory! Step into the yard behind me to duel: no death penalty, only honour.', 'Win fights against players anywhere outside the walls and earn Glory. Spend it with me.'],
    options: [
      { text: 'Show me the Glory shop.', actions: [{ open: 'glory' }] },
      { text: 'How do duels work?', next: 'ther_duel' },
      { text: 'I want a challenge.', next: 'ther_q', cond: { questNotStarted: 'sq_glory' } },
      END,
    ],
  },
  ther_duel: { text: 'Look at another player and press P to open the social menu, then challenge them. Duels can happen anywhere, even in town.', options: [END] },
  ther_q: { text: 'Win a duel, any duel. Then come tell me about it.', options: [{ text: 'Done deal.', actions: [{ startQuest: 'sq_glory' }] }, END] },
  eud_idle: {
    text: 'Maps, charts, rumours. I sell all three.',
    options: [
      { text: 'Show me your charts.', actions: [{ open: 'cartographer' }] },
      { text: 'Any hints about secrets?', next: 'eud_hint' },
      { text: 'Can I help?', next: 'eud_q', cond: { questNotStarted: 'sq_survey' } },
      END,
    ],
  },
  eud_hint: {
    text: ['They say the Elder Olive in the groves is hollow, if you walk around it at the right time.', 'Five tablets lie scattered with a name chiselled away. Whoever finds them all will learn something the priests forgot on purpose.', 'And at night, look up at Stormspire. Some stars line up with old altars.'],
    options: [END],
  },
  eud_q: { text: 'Light four fast-travel shrines and my map grows four times richer. Will you?', options: [{ text: 'I will.', actions: [{ startQuest: 'sq_survey' }] }, END] },
  eud_survey_done: { text: 'Marvellous. These notes will keep us all from getting lost.', options: [{ text: 'You’re welcome.', actions: [{ advance: 'sq_survey' }] }] },
  kle_idle: { text: 'Banked goods are never lost, not even to death. What will it be?', options: [{ text: 'Open my vault.', actions: [{ open: 'bank' }] }, END] },
  pyr_idle: {
    text: 'Weaken a wild animal, then offer it bait and hold your interact key. Be patient. They bite.',
    options: [
      { text: 'Open the stable.', actions: [{ open: 'stable' }] },
      { text: 'I want a companion.', next: 'pyr_q', cond: { questNotStarted: 'sq_first_pet' } },
      { text: 'Sell me some bait.', actions: [{ shop: 'pyrrha' }] },
      END,
    ],
  },
  pyr_q: { text: 'Take these honey cakes and tame any animal you like. Goats are forgiving. Come back and show me.', options: [{ text: 'Thank you.', actions: [{ give: ['bait_honey', 3] }, { startQuest: 'sq_first_pet' }] }] },
  pyr_pet_done: { text: 'Look at that! You two will get along. Take this, for the both of you.', options: [{ text: 'Thanks, Pyrrha.', actions: [{ advance: 'sq_first_pet' }] }] },
  hes_idle: { text: 'Herbs, tonics, tinctures. My alembics are yours.', options: [{ text: 'Use the alchemy table.', actions: [{ open: 'alchemy' }] }, END] },
  priest: {
    text: 'The gods watch every choice you make. What do you seek?',
    options: [
      { text: 'Show me my path (skill tree).', actions: [{ open: 'skills' }] },
      { text: 'Reset my stat points (100 gold).', cond: { minGold: 100 }, actions: [{ gold: -100 }, { open: 'respec' }] },
      { text: 'Tell me of the paths.', next: 'priest_paths' },
      END,
    ],
  },
  priest_paths: { text: ['At level 20 every hero walks one of three paths. Each path has a signature gift, new abilities and a choice every ten levels.', 'You may only walk one. Choose in the skill tree (K).'], options: [END] },
  // ---------------------------------------------------------------- world
  phae_idle: {
    text: ['The Elder Olive was old when the Titan was young. It remembers.', 'Walk its roots at dusk and it may open for you.'],
    options: [{ text: 'Can I help the grove?', next: 'phae_q', cond: { questNotStarted: 'sq_grove_heart' } }, END],
  },
  phae_q: { text: 'Six corrupted thralls guard the old roots. Free them, and the grove will thank you.', options: [{ text: 'I’ll do it.', actions: [{ startQuest: 'sq_grove_heart' }] }, END] },
  char_0: {
    text: ['Every soul pays the toll. You are not dead yet. But you will be. Pay now, and I will remember.', 'Fifty coins.'],
    options: [
      { text: 'Pay fifty gold.', cond: { minGold: 50 }, actions: [{ gold: -50 }, { setFlag: 'paid_ferryman' }] },
      { text: 'Not today.' },
    ],
  },
  char_1: { text: 'I remember your coin. When death comes for you, it will hesitate.', options: [END] },
  siren_0: {
    text: ['You broke my song… but you could not break the sea. I was a priestess once. Theonis’ own.', 'End me, or let me sing for you instead.'],
    options: [
      { text: 'Sing, then. (Spare her)', actions: [{ setFlag: 'spared_siren' }, { setFlag: 'siren_decided' }] },
      { text: 'Be silent forever.', actions: [{ setFlag: 'silenced_siren' }, { setFlag: 'siren_decided' }] },
    ],
  },
  ari_0: {
    text: 'The king is dead? Then we can leave. There are six of us chained in the eastern cells. Please.',
    options: [{ text: 'Go. You’re free.', actions: [{ setFlag: 'freed_captives' }, { xp: 3000 }] }],
  },
  ael_0: {
    text: ['They say a golden foal was born where the storms meet the stars. Its mother was Aetheros’ prey.', 'Bring me five storm feathers and I’ll show you where to look.'],
    options: [{ text: 'Five feathers.', cond: { questNotStarted: 'sq_pegasus', minLevel: 55 }, actions: [{ startQuest: 'sq_pegasus' }] }, END],
  },
  ael_feathers: { text: 'Feathers! Good. Now the hard part: Aetheros herself must fall.', options: [{ text: 'Here.', cond: { hasItem: ['mat_feather', 5] }, actions: [{ take: ['mat_feather', 5] }, { advance: 'sq_pegasus' }] }, END] },
  ael_aeth: { text: 'Aetheros is gone? Then the foal is free. Go north, to the very top. Be gentle. Bring ambrosia.', options: [{ text: 'I’ll go.', cond: { requiresFlag: 'boss_aetheros' }, actions: [{ setFlag: 'harpy_feather' }, { setFlag: 'pegasus_quest' }, { advance: 'sq_pegasus' }] }, END] },
  poster: { text: ['WANTED: Lykos, bandit captain. Last seen in the hills between the Agora and the groves.', '500 drachmae, dead or alive.'], options: [{ text: 'I’ll take the bounty.', cond: { questNotStarted: 'sq_lykos', minLevel: 8 }, actions: [{ startQuest: 'sq_lykos' }] }, END] },
};
