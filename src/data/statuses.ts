import type { StatusId } from './types';
import type { RGB } from './zones';

/** Status effect definitions. magnitude meaning depends on the status (noted per entry). */
export interface StatusDef {
  id: StatusId;
  name: string;
  color: RGB;
  /** damage per second as a fraction of the applier's base damage (DoTs) */
  dps?: number;
  /** move speed multiplier while active */
  speedMul?: number;
  /** can act? */
  disables?: boolean;
  /** stacks needed to convert into another status */
  stacksTo?: { stacks: number; status: StatusId; duration: number };
  maxStacks: number;
  buff: boolean;
  desc: string;
}

export const STATUSES: Record<StatusId, StatusDef> = {
  burn: { id: 'burn', name: 'Burn', color: [1, 0.45, 0.15], dps: 0.18, maxStacks: 3, buff: false, desc: 'Takes fire damage over time.' },
  chill: { id: 'chill', name: 'Chill', color: [0.6, 0.85, 1], speedMul: 0.7, maxStacks: 3, stacksTo: { stacks: 3, status: 'freeze', duration: 1.8 }, buff: false, desc: 'Slowed. Three stacks freeze.' },
  freeze: { id: 'freeze', name: 'Freeze', color: [0.7, 0.95, 1], speedMul: 0, disables: true, maxStacks: 1, buff: false, desc: 'Frozen solid.' },
  poison: { id: 'poison', name: 'Poison', color: [0.55, 0.85, 0.3], dps: 0.12, maxStacks: 5, buff: false, desc: 'Takes poison damage over time; stacks.' },
  bleed: { id: 'bleed', name: 'Bleed', color: [0.85, 0.15, 0.15], dps: 0.15, maxStacks: 5, buff: false, desc: 'Bleeds; damage grows with stacks.' },
  slow: { id: 'slow', name: 'Slow', color: [0.6, 0.6, 0.8], speedMul: 0.6, maxStacks: 1, buff: false, desc: 'Moves slower.' },
  stun: { id: 'stun', name: 'Stun', color: [1, 0.95, 0.5], speedMul: 0, disables: true, maxStacks: 1, buff: false, desc: 'Cannot act.' },
  curse: { id: 'curse', name: 'Curse', color: [0.55, 0.25, 0.7], maxStacks: 3, buff: false, desc: 'Takes 8% more damage per stack.' },
  shield: { id: 'shield', name: 'Shield', color: [0.9, 0.85, 0.5], maxStacks: 1, buff: true, desc: 'Absorbs incoming damage.' },
  mark: { id: 'mark', name: 'Marked', color: [0.8, 0.9, 1], maxStacks: 1, buff: false, desc: 'Takes extra damage from the marker.' },
  shaken: { id: 'shaken', name: 'Shaken', color: [0.5, 0.45, 0.4], maxStacks: 1, buff: false, desc: 'Deals 10% less damage after a PvP death.' },
  haste: { id: 'haste', name: 'Haste', color: [0.6, 1, 0.7], speedMul: 1.3, maxStacks: 1, buff: true, desc: 'Moves faster.' },
  empower: { id: 'empower', name: 'Empowered', color: [1, 0.6, 0.3], maxStacks: 1, buff: true, desc: 'Deals more damage.' },
  regen: { id: 'regen', name: 'Regeneration', color: [0.5, 1, 0.6], maxStacks: 1, buff: true, desc: 'Restores health over time.' },
  invisible: { id: 'invisible', name: 'Unseen', color: [0.4, 0.4, 0.6], maxStacks: 1, buff: true, desc: 'Enemies lose track of you.' },
  taunt: { id: 'taunt', name: 'Taunted', color: [1, 0.3, 0.2], maxStacks: 1, buff: false, desc: 'Must attack the taunter.' },
  reverse: { id: 'reverse', name: 'Siren song', color: [0.4, 0.8, 0.9], maxStacks: 1, buff: false, desc: 'Movement controls are reversed.' },
  fortify: { id: 'fortify', name: 'Fortified', color: [0.85, 0.7, 0.4], maxStacks: 1, buff: true, desc: 'Takes less damage.' },
};
