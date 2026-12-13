import type { RGB } from './zones';

/** Data-driven look for procedural stylized humanoids. Swap for a GLB later via CharacterModel. */
export interface Appearance {
  skin: RGB;
  hair: RGB;
  eyes: RGB;
  tunic: RGB;
  tunicTrim: RGB;
  belt: RGB;
  boots: RGB;
  /** optional bronze cuirass colour */
  armor?: RGB;
  helmet?: 'corinthian' | 'hood' | 'none';
  crest?: RGB;
  hairStyle: 'short' | 'long' | 'bald' | 'tied';
  build: number; // 0.9 .. 1.15 shoulder/torso scale
  height: number; // overall scale
  weapon?: 'oar' | 'spear' | 'sword' | 'greatsword' | 'daggers' | 'bow' | 'staff' | 'orb' | 'starbow' | 'none';
  offhand?: 'shield' | 'quiver' | 'tome' | 'runestone' | 'astrolabe' | 'none';
  glowEyes?: RGB;
  /** whole-body material override, e.g. marble statues or driftwood husks */
  material?: 'marble' | 'driftwood';
}

export const APPEARANCES: Record<string, Appearance> = {
  castaway: {
    skin: [0.84, 0.62, 0.46], hair: [0.2, 0.13, 0.08], eyes: [0.08, 0.06, 0.05],
    tunic: [0.22, 0.42, 0.56], tunicTrim: [0.85, 0.75, 0.5], belt: [0.38, 0.24, 0.14], boots: [0.42, 0.28, 0.17],
    hairStyle: 'short', build: 1.0, height: 1.0, weapon: 'oar', offhand: 'none', helmet: 'none',
  },
  remote_a: {
    skin: [0.62, 0.42, 0.3], hair: [0.08, 0.06, 0.05], eyes: [0.06, 0.05, 0.04],
    tunic: [0.62, 0.22, 0.16], tunicTrim: [0.9, 0.78, 0.45], belt: [0.3, 0.2, 0.12], boots: [0.32, 0.22, 0.14],
    armor: [0.72, 0.5, 0.25], helmet: 'corinthian', crest: [0.7, 0.12, 0.1],
    hairStyle: 'short', build: 1.1, height: 1.03, weapon: 'spear', offhand: 'shield',
  },
  husk: {
    skin: [0.36, 0.27, 0.2], hair: [0.18, 0.3, 0.2], eyes: [0.1, 0.1, 0.1], tunic: [0.3, 0.24, 0.18],
    tunicTrim: [0.22, 0.34, 0.24], belt: [0.2, 0.3, 0.22], boots: [0.28, 0.2, 0.15],
    hairStyle: 'long', build: 0.95, height: 0.95, weapon: 'none', offhand: 'none', helmet: 'none',
    glowEyes: [0.4, 1.0, 0.85], material: 'driftwood',
  },
};

/** The five gods of the Pentarchy, used for statues and (later) class selection. */
export interface GodDef {
  id: string;
  name: string;
  domain: string;
  classId: string;
  className: string;
  color: RGB;
  weapon: NonNullable<Appearance['weapon']>;
  offhand: NonNullable<Appearance['offhand']>;
}

export const PENTARCHY: GodDef[] = [
  { id: 'areon', name: 'Areon', domain: 'War and the spear', classId: 'myrmidon', className: 'Myrmidon', color: [0.86, 0.36, 0.18], weapon: 'spear', offhand: 'shield' },
  { id: 'lyssa', name: 'Lyssa', domain: 'The hunt and the moon', classId: 'stalker', className: 'Stalker', color: [0.62, 0.78, 1.0], weapon: 'bow', offhand: 'quiver' },
  { id: 'theonis', name: 'Theonis', domain: 'Knowledge and the arcane', classId: 'magus', className: 'Magus', color: [0.66, 0.4, 1.0], weapon: 'staff', offhand: 'tome' },
  { id: 'kharon_vel', name: 'Kharon-Vel', domain: "Oaths and the blade's edge", classId: 'runeblade', className: 'Runeblade', color: [0.2, 0.9, 0.82], weapon: 'sword', offhand: 'runestone' },
  { id: 'astraia', name: 'Astraia', domain: 'Stars and fate', classId: 'starcaller', className: 'Starcaller', color: [1.0, 0.82, 0.36], weapon: 'starbow', offhand: 'astrolabe' },
];
