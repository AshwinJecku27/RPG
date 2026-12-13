/**
 * Secrets placed around the island. Each is tracked per character (`save.secrets`) and counted per zone on the map.
 * Positions are world x/z; y follows the ground (nudged inland if it lands in the sea) unless set.
 */
export type SecretKind = 'tablet' | 'erased' | 'chest' | 'shrine' | 'scroll' | 'puzzle' | 'node' | 'constellation';

export interface SecretDef {
  id: string;
  name: string;
  kind: SecretKind;
  zone: string;
  x: number;
  z: number;
  y?: number;
  text?: string[];
  reward: { xp?: number; gold?: number; item?: [string, number]; loot?: string; level?: number };
  /** only usable at night / dusk */
  night?: boolean;
  dusk?: boolean;
  /** braziers to light (puzzle) */
  braziers?: [number, number][];
}

const T = (id: string, zone: string, x: number, z: number, name: string, text: string[], xp = 400): SecretDef =>
  ({ id, name, kind: 'tablet', zone, x, z, text, reward: { xp } });

export const SECRETS: SecretDef[] = [
  // ---------------------------------------------------------------- lore tablets
  T('tab_shore_1', 'shipwreck_shore', 150, -1010, 'Tablet of the drowned', ['“Every ship that breaks on Ithera was called. None were called kindly.”'], 150),
  T('tab_shore_2', 'shipwreck_shore', -40, -880, 'Tablet of the first landing', ['“We came for olives and found gods. We should have taken the olives.”'], 150),
  T('tab_agora_1', 'agora', 30, 96, 'Tablet of the Pentarchy', ['“Five who chained one. Areon held the spear to its throat; Lyssa pinned its shadow; Theonis wrote the binding; Kharon-Vel swore it; Astraia set it in the stars.”'], 200),
  T('tab_agora_2', 'agora', -120, 60, 'Tablet of the walls', ['“The Agora was built on the Titan’s breastbone. That is why the fountain never runs dry: it is his blood, cooled.”'], 200),
  T('tab_groves_1', 'olive_groves', 760, -120, 'Tablet of the first olive', ['“Athena did not plant the first olive here. A mother did, weeping over a son swallowed by the Titan.”'], 600),
  T('tab_groves_2', 'olive_groves', 520, -360, 'Tablet of the dryads', ['“The dryads loved the grove. Love turns to rot when it is fed only fear.”'], 600),
  T('tab_necro_1', 'necropolis', -640, 560, 'Tablet of the Herald', ['“Thanatos does not send heralds. Something else wore his mask.”'], 1500),
  T('tab_necro_2', 'necropolis', -420, 600, 'Tablet of the ferryman', ['“He rows nowhere. He waits. Pay him anyway.”'], 1500),
  T('tab_sunken_1', 'sunken_temple', -760, -560, 'Tablet of Theonis’ priestess', ['“She sang the binding every dawn. When the sea rose, she kept singing.”'], 4000),
  T('tab_caldera_1', 'ember_caldera', 520, 660, 'Tablet of the forge god', ['“Pyrrhos was a forge before it was a monster. Somebody fed it the wrong metal.”'], 8000),
  T('tab_maze_1', 'labyrinth', -820, 40, 'Tablet of the builder', ['“I built a maze to hold a king. I did not build a door.”'], 12000),
  T('tab_storm_1', 'stormspire', -90, 760, 'Tablet of the storm', ['“Aetheros was the wind that carried the gods’ ships. Now she carries only lightning.”'], 20000),
  T('tab_vault_1', 'titans_vault', -40, -60, 'Tablet of the sixth', ['“There were six.”', '(The rest of the tablet has been chiselled smooth.)'], 30000),
  // ---------------------------------------------------------------- erased tablets (secret boss)
  { id: 'erased_1', name: 'Erased tablet (groves)', kind: 'erased', zone: 'olive_groves', x: 880, z: -300, reward: { item: ['k_erased', 1], xp: 2000 }, text: ['“…and the sixth, ______, who wrote the first word…”'] },
  { id: 'erased_2', name: 'Erased tablet (necropolis)', kind: 'erased', zone: 'necropolis', x: -720, z: 420, reward: { item: ['k_erased', 1], xp: 4000 }, text: ['“…______ was struck from every stone, every song…”'] },
  { id: 'erased_3', name: 'Erased tablet (sunken)', kind: 'erased', zone: 'sunken_temple', x: -560, z: -800, reward: { item: ['k_erased', 1], xp: 8000 }, text: ['“…the Pentarchy feared ______ more than the Titan…”'] },
  { id: 'erased_4', name: 'Erased tablet (caldera)', kind: 'erased', zone: 'ember_caldera', x: 780, z: 460, reward: { item: ['k_erased', 1], xp: 12000 }, text: ['“…bound beneath the Titan, so that one prison would hold two…”'] },
  { id: 'erased_5', name: 'Erased tablet (stormspire)', kind: 'erased', zone: 'stormspire', x: 110, z: 940, reward: { item: ['k_erased', 1], xp: 20000 }, night: true, text: ['“…when all five pieces are joined, speak the blank name at the bottom of the Vault.”'] },
  // ---------------------------------------------------------------- hidden shrines (rare passives)
  { id: 'elder_olive_hollow', name: 'Hollow of the Elder Olive', kind: 'shrine', zone: 'olive_groves', x: 640, z: -210, dusk: true, reward: { xp: 3000 }, text: ['The roots part. Inside the hollow, the tree breathes slowly with you.', 'You learned Elder Olive Vigor (Relics).'] },
  { id: 'owl_roost', name: 'Owl roost', kind: 'shrine', zone: 'necropolis', x: -600, z: 640, night: true, reward: { xp: 6000 }, text: ['A hundred owls watch you without blinking. You start seeing in the dark.', 'You learned Owl’s Night Sight (Relics).'] },
  { id: 'shrine_tides', name: 'Shrine of the Tides', kind: 'shrine', zone: 'sunken_temple', x: -820, z: -700, reward: { xp: 10000 }, text: ['Water stands upright around the altar, like walls of glass.', 'You learned a tidal gift (Relics).'] },
  { id: 'shrine_embers', name: 'Shrine of Embers', kind: 'shrine', zone: 'ember_caldera', x: 760, z: 640, reward: { xp: 15000 }, text: ['The altar is warm as a hearth. Something in your blood catches fire, gently.', 'You learned an ember gift (Relics).'] },
  { id: 'labyrinth_heart', name: 'Heart of the Labyrinth', kind: 'shrine', zone: 'labyrinth', x: -760, z: -20, reward: { xp: 20000 }, text: ['A red thread lies across the stones. You know, suddenly, every way out.', 'You learned Thread of Ariadne (Relics).'] },
  // ---------------------------------------------------------------- chests
  { id: 'chest_shore', name: 'Smuggler’s chest', kind: 'chest', zone: 'shipwreck_shore', x: 210, z: -900, reward: { loot: 'chest_small', gold: 40, level: 4 } },
  { id: 'chest_agora_roof', name: 'Rooftop cache', kind: 'chest', zone: 'agora', x: -100, z: -100, reward: { loot: 'chest_small', gold: 60, level: 8 } },
  { id: 'chest_groves', name: 'Bandit hoard', kind: 'chest', zone: 'olive_groves', x: 300, z: -420, reward: { loot: 'chest_rare', gold: 150, level: 12 } },
  { id: 'chest_necro', name: 'Tomb offering', kind: 'chest', zone: 'necropolis', x: -360, z: 540, reward: { loot: 'chest_rare', gold: 300, level: 22 } },
  { id: 'chest_sunken', name: 'Drowned reliquary', kind: 'chest', zone: 'sunken_temple', x: -440, z: -720, reward: { loot: 'chest_rare', gold: 500, level: 32 } },
  { id: 'chest_caldera', name: 'Cultist strongbox', kind: 'chest', zone: 'ember_caldera', x: 440, z: 640, reward: { loot: 'chest_rare', gold: 900, level: 46 } },
  { id: 'chest_maze', name: 'Builder’s chest', kind: 'chest', zone: 'labyrinth', x: -900, z: -140, reward: { loot: 'chest_rare', gold: 1200, level: 56 } },
  { id: 'chest_storm', name: 'Eyrie treasure', kind: 'chest', zone: 'stormspire', x: -140, z: 900, reward: { loot: 'chest_rare', gold: 2000, level: 70 } },
  // ---------------------------------------------------------------- scrolls
  { id: 'scroll_ember_band', name: 'Recipe scroll', kind: 'scroll', zone: 'ember_caldera', x: 700, z: 420, reward: { item: ['rs_ember_band', 1] } },
  { id: 'scroll_moon_locket', name: 'Recipe scroll', kind: 'scroll', zone: 'necropolis', x: -700, z: 300, night: true, reward: { item: ['rs_moon_locket', 1] } },
  { id: 'scroll_star_ring', name: 'Recipe scroll', kind: 'scroll', zone: 'stormspire', x: 140, z: 720, reward: { item: ['rs_star_ring', 1] } },
  { id: 'scroll_war_torc', name: 'Recipe scroll', kind: 'scroll', zone: 'olive_groves', x: 820, z: -60, reward: { item: ['rs_war_torc', 1] } },
  { id: 'scroll_ambrosia', name: 'Recipe scroll', kind: 'scroll', zone: 'labyrinth', x: -620, z: -200, reward: { item: ['rs_ambrosia', 1] } },
  // ---------------------------------------------------------------- puzzles
  { id: 'puzzle_braziers_groves', name: 'Three braziers', kind: 'puzzle', zone: 'olive_groves', x: 450, z: -40, braziers: [[438, -52], [462, -52], [450, -26]], reward: { loot: 'chest_rare', gold: 200, level: 14, xp: 2500 } },
  { id: 'puzzle_braziers_necro', name: 'Five grave lamps', kind: 'puzzle', zone: 'necropolis', x: -480, z: 300, braziers: [[-492, 290], [-468, 290], [-500, 312], [-460, 312], [-480, 326]], reward: { loot: 'chest_rare', gold: 400, level: 24, xp: 6000 } },
  { id: 'constellation_storm', name: 'Altar of the aligned stars', kind: 'constellation', zone: 'stormspire', x: -40, z: 640, night: true, reward: { item: ['g_rune_focus', 1], xp: 25000 }, text: ['The stars above the altar slide into a crown. A gem falls from the sky into your palm.'] },
  // ---------------------------------------------------------------- rare nodes
  { id: 'node_starmetal_cliff', name: 'Fallen star', kind: 'node', zone: 'stormspire', x: 180, z: 860, reward: { item: ['mat_starmetal', 3], xp: 4000 } },
  { id: 'node_orichalcum_lagoon', name: 'Orichalcum seam', kind: 'node', zone: 'sunken_temple', x: -880, z: -560, reward: { item: ['mat_orichalcum', 4], xp: 3000 } },
  { id: 'node_moly_hollow', name: 'Moly patch', kind: 'node', zone: 'necropolis', x: -760, z: 560, reward: { item: ['mat_moly', 4], xp: 1500 } },
];

export const SECRET_BY_ID: Record<string, SecretDef> = Object.fromEntries(SECRETS.map((s) => [s.id, s]));

/** Shops (gold or glory). */
export interface ShopEntry { item?: string; unlock?: string; title?: string; price: number; minLevel?: number; name?: string; desc?: string }
export const SHOPS: Record<string, { name: string; currency: 'gold' | 'glory'; entries: ShopEntry[] }> = {
  melia: {
    name: 'Melia’s stall', currency: 'gold', entries: [
      { item: 'c_potion_small', price: 12 }, { item: 'c_potion', price: 40, minLevel: 15 }, { item: 'c_mana', price: 30, minLevel: 5 },
      { item: 'c_stamina', price: 18 }, { item: 'bait_honey', price: 20 }, { item: 'bait_olive', price: 60, minLevel: 10 },
      { item: 'mat_linen', price: 6 }, { item: 'mat_herb', price: 5 }, { item: 'mat_wood', price: 4 },
    ],
  },
  pyrrha: { name: 'Pyrrha’s bait', currency: 'gold', entries: [{ item: 'bait_honey', price: 18 }, { item: 'bait_olive', price: 55 }, { item: 'bait_ambrosia', price: 900, minLevel: 50 }] },
  glory: {
    name: 'Captain Theron’s Glory shop', currency: 'glory', entries: [
      { unlock: 'gladiator_poise', price: 20, name: "Gladiator's Poise", desc: 'Passive: take 10% less damage from players.' },
      { unlock: 'bloodsport', price: 40, name: 'Bloodsport', desc: 'Passive: player kills restore stamina and 20% health.' },
      { unlock: 'challengers_mark', price: 60, name: "Challenger's Mark", desc: 'Active: mark a foe; they take more damage from you.' },
      { unlock: 'arena_rush', price: 80, name: 'Arena Rush', desc: 'Active: a gap-closing charge built for duels.' },
      { title: 'the Bold', price: 10, name: 'Title: the Bold' },
      { title: 'Gladiator', price: 50, name: 'Title: Gladiator' },
      { title: 'Champion of the Agora', price: 150, name: 'Title: Champion of the Agora' },
    ],
  },
};

/** The Cartographer sells a zone's map (reveals its fog). */
export const MAP_PRICE = (zoneLevel: number): number => 30 + zoneLevel * 6;
