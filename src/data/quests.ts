/**
 * Quests. Steps advance automatically when their condition is met (kills, items, flags, places, levels) or
 * through dialogue actions ({ advance: questId }) for `talk` steps. Hints are area hints, never exact markers.
 */
export type QuestStep =
  | { text: string; hint: string; talk: string }
  | { text: string; hint: string; kill: string[]; count: number }
  | { text: string; hint: string; collect: string; count: number }
  | { text: string; hint: string; flag: string }
  | { text: string; hint: string; reach: [number, number, number] }
  | { text: string; hint: string; level: number }
  | { text: string; hint: string; shrines: number }
  | { text: string; hint: string; secrets: number; kind?: string };

export interface QuestDef {
  id: string;
  name: string;
  kind: 'main' | 'side';
  act?: 1 | 2 | 3;
  desc: string;
  steps: QuestStep[];
  rewards: { xp: number; gold: number; items?: [string, number][]; unlock?: string; flag?: string };
  /** started automatically when the previous one finishes */
  next?: string;
  /** rough location for the compass hint (x, z) */
  area?: [number, number];
}

export const QUESTS: QuestDef[] = [
  // ------------------------------------------------------------------ main
  {
    id: 'q_wake', name: 'Washed ashore', kind: 'main', act: 1, desc: 'The storm threw you onto Ithera. A ghostly priest is waiting.', area: [60, -960],
    steps: [
      { text: 'Speak with the ghost on the beach', hint: 'He waits near the wreck.', talk: 'nereus_shore' },
      { text: 'Defeat the driftwood husks (3)', hint: 'They shamble on the sand around the wreck.', kill: ['driftwood_husk'], count: 3 },
      { text: 'Climb to the Shrine of Five Flames', hint: 'Follow the cliff path north from the beach.', reach: [122, -640, 30] },
      { text: 'Choose your god at one of the five altars', hint: 'Touch an altar in the shrine.', flag: 'chose_class' },
      { text: 'Speak with Nereus at the shrine', hint: 'He stands by the central monolith.', talk: 'nereus_shrine' },
    ],
    rewards: { xp: 120, gold: 20, items: [['c_potion_small', 2]] }, next: 'q_agora',
  },
  {
    id: 'q_agora', name: 'The last safe place', kind: 'main', act: 1, desc: 'Nereus wants to meet you in the Agora, the town at the island’s heart.', area: [0, 0],
    steps: [
      { text: 'Travel to the Agora', hint: 'Every road leads north to the town.', reach: [0, 0, 120] },
      { text: 'Speak with Nereus by the fountain', hint: 'The fountain in the centre of the plaza.', talk: 'nereus' },
      { text: 'Visit Daphne the Smith', hint: 'Her forge is in the east colonnade.', talk: 'daphne' },
      { text: 'Light the Agora Hearth shrine', hint: 'A brazier shrine near the fountain. Interact with it.', flag: 'shrine_sh_agora' },
    ],
    rewards: { xp: 300, gold: 50 }, next: 'q_groves',
  },
  {
    id: 'q_groves', name: 'Roots of rot', kind: 'main', act: 1, desc: 'Areon’s flame is choked by roots. The Grove Mother has corrupted the Olive Groves to the east.', area: [620, -200],
    steps: [
      { text: 'Reach the Olive Groves', hint: 'East of the Agora.', reach: [560, -180, 160] },
      { text: 'Cut down dryad thralls (5)', hint: 'They lurk among the twisted olives.', kill: ['dryad_thrall'], count: 5 },
      { text: 'Reach level 13', hint: 'The Grove Mother is strong. Hunt, gather and quest.', level: 13 },
      { text: 'Defeat the Grove Mother', hint: 'She rests beneath the Elder Olive.', flag: 'boss_grove' },
    ],
    rewards: { xp: 3000, gold: 200 }, next: 'q_necro',
  },
  {
    id: 'q_necro', name: 'The Herald’s march', kind: 'main', act: 1, desc: 'Lyssa’s flame burns cold in the Necropolis. Thanatos’ Herald raises an army.', area: [-560, 480],
    steps: [
      { text: 'Enter the Whispering Necropolis', hint: 'North-west of the Agora.', reach: [-520, 440, 180] },
      { text: 'Destroy skeleton hoplites (6)', hint: 'They march between the tombs.', kill: ['skeleton_hoplite', 'skeleton_archer'], count: 6 },
      { text: 'Reach level 22', hint: 'The Herald does not fight fair.', level: 22 },
      { text: 'Defeat Thanatos’ Herald', hint: 'The Herald dwells beneath the old tombs, by the black obelisk.', flag: 'boss_herald' },
    ],
    rewards: { xp: 9000, gold: 450 }, next: 'q_sunken',
  },
  {
    id: 'q_sunken', name: 'Song beneath the waves', kind: 'main', act: 2, desc: 'Theonis’ flame is drowned. A siren sings in the flooded temple to the south-west.', area: [-640, -640],
    steps: [
      { text: 'Find the Sunken Temple', hint: 'South-west, where the colonnade rises from the lagoon.', reach: [-640, -640, 200] },
      { text: 'Defeat drowned priests (4)', hint: 'They chant in the flooded halls.', kill: ['drowned_priest'], count: 4 },
      { text: 'Reach level 32', hint: 'Her song will turn your feet against you.', level: 32 },
      { text: 'Silence the Drowned Siren', hint: 'At the heart of the lagoon.', flag: 'boss_siren' },
    ],
    rewards: { xp: 22000, gold: 800 }, next: 'q_caldera',
  },
  {
    id: 'q_caldera', name: 'Heart of embers', kind: 'main', act: 2, desc: 'Kharon-Vel’s flame is swallowed by lava. Pyrrhos the Ember Colossus guards the caldera.', area: [640, 560],
    steps: [
      { text: 'Climb the Ember Caldera', hint: 'The smoking volcano to the north-east.', reach: [600, 520, 200] },
      { text: 'Scatter the cinder cultists (5)', hint: 'They feed the caldera with offerings.', kill: ['fire_cultist'], count: 5 },
      { text: 'Reach level 46', hint: 'Its weak points glow on its back.', level: 46 },
      { text: 'Topple Pyrrhos, the Ember Colossus', hint: 'In the crater.', flag: 'boss_pyrrhos' },
    ],
    rewards: { xp: 60000, gold: 1500 }, next: 'q_maze',
  },
  {
    id: 'q_maze', name: 'The king in the maze', kind: 'main', act: 2, desc: 'Astraia’s flame is lost in the Labyrinth to the west. The Minotaur King rules it.', area: [-760, -60],
    steps: [
      { text: 'Enter the Labyrinth', hint: 'West of the Agora, behind the high walls.', reach: [-700, -60, 140] },
      { text: 'Destroy bronze automatons (4)', hint: 'They patrol the corridors.', kill: ['bronze_automaton', 'labyrinth_minotaur'], count: 4 },
      { text: 'Reach level 56', hint: 'The king breaks walls. Do not stand behind them.', level: 56 },
      { text: 'Slay the Minotaur King', hint: 'At the centre of the maze.', flag: 'boss_minotaur' },
    ],
    rewards: { xp: 120000, gold: 2500 }, next: 'q_storm',
  },
  {
    id: 'q_storm', name: 'Eye of the storm', kind: 'main', act: 3, desc: 'Five flames burn again, but the seal will not close while Aetheros rules the sky.', area: [0, 820],
    steps: [
      { text: 'Climb Stormspire Peak', hint: 'The tallest peak, far to the north.', reach: [0, 760, 200] },
      { text: 'Ground storm harpies (6)', hint: 'They circle the summit.', kill: ['storm_harpy'], count: 6 },
      { text: 'Reach level 70', hint: 'Mind the edges. The wind is her ally.', level: 70 },
      { text: 'Defeat Aetheros, the Storm Harpy Queen', hint: 'On the summit, beneath the storm crystal.', flag: 'boss_aetheros' },
    ],
    rewards: { xp: 260000, gold: 4000 }, next: 'q_vault_key',
  },
  {
    id: 'q_vault_key', name: 'Five flames burning', kind: 'main', act: 3, desc: 'Return to Nereus. The seal answers to you now.', area: [0, 0],
    steps: [{ text: 'Speak with Nereus in the Agora', hint: 'By the fountain.', talk: 'nereus' }],
    rewards: { xp: 20000, gold: 500 }, next: 'q_vault',
  },
  {
    id: 'q_vault', name: 'The Sealed Titan', kind: 'main', act: 3, desc: 'Descend beneath the Temple of the Pentarchy and face Kronaxis. Bring friends.', area: [0, 80],
    steps: [
      { text: 'Reach level 85', hint: 'Kronaxis remembers every god who chained him.', level: 85 },
      { text: 'Enter the Titan’s Vault', hint: 'The sealed door at the back of the temple.', flag: 'entered_vault' },
      { text: 'Defeat Kronaxis, the Sealed Titan', hint: 'At the heart of the Vault.', flag: 'boss_kronaxis' },
    ],
    rewards: { xp: 600000, gold: 10000 }, next: 'q_epilogue',
  },
  {
    id: 'q_epilogue', name: 'After the seal', kind: 'main', act: 3, desc: 'It is over. Nereus would like a word.', area: [0, 0],
    steps: [{ text: 'Speak with Nereus', hint: 'By the fountain.', talk: 'nereus' }],
    rewards: { xp: 50000, gold: 2000, items: [['c_potion_divine', 3]], flag: 'story_complete' },
  },
  {
    id: 'q_road', name: 'Every road', kind: 'main', act: 1, desc: 'Nereus asked you to light the island’s shrines so the chosen can travel freely.', area: [0, 0],
    steps: [{ text: 'Activate fast-travel shrines (3)', hint: 'Every zone has one. Look for blue braziers.', shrines: 3 }],
    rewards: { xp: 1500, gold: 100 },
  },
  // ------------------------------------------------------------------ side
  {
    id: 'sq_ore', name: 'Thin stocks', kind: 'side', desc: 'Daphne needs bronze for the forge.', area: [520, -120],
    steps: [{ text: 'Mine bronze (10)', hint: 'Bronze veins glitter among the grove rocks.', collect: 'mat_bronze', count: 10 }],
    rewards: { xp: 900, gold: 120, items: [['c_potion', 2]] },
  },
  {
    id: 'sq_starmetal', name: 'Metal from the sky', kind: 'side', desc: 'Daphne wants starmetal from the peaks around Stormspire.', area: [0, 700],
    steps: [
      { text: 'Collect starmetal (3)', hint: 'Craters on the high slopes of Stormspire.', collect: 'mat_starmetal', count: 3 },
      { text: 'Bring the starmetal to Daphne', hint: 'Her forge in the Agora.', talk: 'daphne' },
    ],
    rewards: { xp: 60000, gold: 800 },
  },
  {
    id: 'sq_iskander', name: 'The stolen sapphire', kind: 'side', desc: 'Iskander wants his sapphire back from the bandit captain Lykos.', area: [260, -330],
    steps: [
      { text: 'Defeat Lykos the bandit captain', hint: 'Bandit camps in the hills between the Agora and the groves.', kill: ['bandit_captain'], count: 1 },
      { text: 'Return to Iskander', hint: 'His bench in the east colonnade.', talk: 'iskander' },
    ],
    rewards: { xp: 4000, gold: 300, items: [['g_sapphire_2', 1]] },
  },
  {
    id: 'sq_lykos', name: 'Wanted: Lykos', kind: 'side', desc: 'A bounty on the bandit captain.', area: [260, -330],
    steps: [{ text: 'Defeat Lykos', hint: 'Bandit camps in the hills between the Agora and the groves.', kill: ['bandit_captain'], count: 1 }],
    rewards: { xp: 2500, gold: 500 },
  },
  {
    id: 'sq_olives', name: 'Rotting harvest', kind: 'side', desc: 'Melia wants olives from the groves.', area: [560, -200],
    steps: [
      { text: 'Gather olives (12)', hint: 'Old olive trees, amphorae and crates.', collect: 'mat_olive', count: 12 },
      { text: 'Bring them to Melia', hint: 'Her stall south-east of the plaza.', talk: 'melia' },
    ],
    rewards: { xp: 800, gold: 150, items: [['bait_olive', 3]] },
  },
  {
    id: 'sq_glory', name: 'First blood', kind: 'side', desc: 'Captain Theron wants to see you win a duel.', area: [-62, -78],
    steps: [{ text: 'Win a duel against another player', hint: 'Challenge someone with P.', flag: 'won_duel' }],
    rewards: { xp: 2000, gold: 200, unlock: 'gladiator_poise' },
  },
  {
    id: 'sq_survey', name: 'Charting the isle', kind: 'side', desc: 'Eudora wants you to light four shrines across the island.', area: [0, 0],
    steps: [
      { text: 'Activate fast-travel shrines (4)', hint: 'One in every zone.', shrines: 4 },
      { text: 'Return to Eudora', hint: 'West colonnade.', talk: 'eudora' },
    ],
    rewards: { xp: 3000, gold: 250 },
  },
  {
    id: 'sq_first_pet', name: 'A friend in the wild', kind: 'side', desc: 'Pyrrha the Beastkeeper wants you to tame an animal.', area: [-40, 46],
    steps: [
      { text: 'Tame any animal', hint: 'Weaken it below 30% health, then hold the interact key with bait.', flag: 'tamed_pet' },
      { text: 'Show Pyrrha your companion', hint: 'Her stable is north-west of the fountain.', talk: 'pyrrha' },
    ],
    rewards: { xp: 1200, gold: 100, items: [['bait_olive', 3]] },
  },
  {
    id: 'sq_grove_heart', name: 'Old roots', kind: 'side', desc: 'Phaedra the hermit asks you to free the corrupted thralls.', area: [600, -230],
    steps: [{ text: 'Free dryad thralls (6)', hint: 'Around the Elder Olive.', kill: ['dryad_thrall'], count: 6 }],
    rewards: { xp: 2500, gold: 120, items: [['mat_moly', 2]] },
  },
  {
    id: 'sq_wolves', name: 'Pale hunters', kind: 'side', desc: 'Wolves are taking sheep from the grove farms.', area: [700, -260],
    steps: [{ text: 'Hunt grove wolves (8)', hint: 'Packs roam the eastern groves.', kill: ['grove_wolf'], count: 8 }],
    rewards: { xp: 1500, gold: 90, items: [['mat_hide', 4]] },
  },
  {
    id: 'sq_shades', name: 'Restless dead', kind: 'side', desc: 'Lay the restless shades of the Necropolis to rest.', area: [-560, 480],
    steps: [{ text: 'Banish restless shades (6)', hint: 'They drift between the graves at night.', kill: ['restless_shade'], count: 6 }],
    rewards: { xp: 7000, gold: 300 },
  },
  {
    id: 'sq_drowned', name: 'Sailors’ rest', kind: 'side', desc: 'Your old crewmates walk the shore as drowned sailors. Give them peace.', area: [60, -960],
    steps: [{ text: 'Defeat drowned sailors (5)', hint: 'Along the shipwreck shore.', kill: ['drowned_sailor'], count: 5 }],
    rewards: { xp: 500, gold: 60 },
  },
  {
    id: 'sq_cult', name: 'Cinder cult', kind: 'side', desc: 'Break the cultists’ hold on the caldera.', area: [600, 500],
    steps: [{ text: 'Defeat ashborn brutes (3)', hint: 'Huge figures in the ash fields.', kill: ['caldera_brute'], count: 3 }],
    rewards: { xp: 45000, gold: 900 },
  },
  {
    id: 'sq_tablets', name: 'Lore of Ithera', kind: 'side', desc: 'Old tablets lie all over the island. Read them.', area: [0, 0],
    steps: [{ text: 'Read lore tablets (8)', hint: 'Stone tablets glow faintly in every zone.', secrets: 8, kind: 'tablet' }],
    rewards: { xp: 12000, gold: 500, items: [['rs_nectar', 1]] },
  },
  {
    id: 'sq_erased', name: 'The erased name', kind: 'side', desc: 'Five tablets with a name chiselled away. Together they might spell something.', area: [0, 0],
    steps: [{ text: 'Find the Erased Tablets (5)', hint: 'Hidden in five different zones.', secrets: 5, kind: 'erased' }],
    rewards: { xp: 100000, gold: 3000, flag: 'erased_all' },
  },
  {
    id: 'sq_pegasus', name: 'Golden wings', kind: 'side', desc: 'Aelia seeks a golden pegasus foal said to live above the storms.', area: [0, 820],
    steps: [
      { text: 'Collect storm feathers (5)', hint: 'Storm harpies and eagles on Stormspire.', collect: 'mat_feather', count: 5 },
      { text: 'Bring the feathers to Aelia', hint: 'She camps on the lower slopes of Stormspire.', talk: 'aelia' },
      { text: 'Defeat Aetheros, then return to Aelia', hint: 'The summit.', talk: 'aelia' },
      { text: 'Tame the Golden Pegasus Foal', hint: 'The very top of Stormspire. Bring ambrosia.', flag: 'tamed_pet_pegasus' },
    ],
    rewards: { xp: 200000, gold: 3000 },
  },
];

export const QUEST_BY_ID: Record<string, QuestDef> = Object.fromEntries(QUESTS.map((q) => [q.id, q]));
