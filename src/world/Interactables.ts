import { Vector3 } from '@babylonjs/core';

/** Anything the player can use with the interact key: NPCs, shrines, stations, chests, nodes, doors. */
export interface Interactable {
  id: string;
  pos: Vector3;
  radius: number;
  label: string | (() => string);
  /** prompt height above pos */
  height?: number;
  enabled?: () => boolean;
  act: () => void;
}

export class Interactables {
  private list = new Map<string, Interactable>();
  add(i: Interactable): Interactable { this.list.set(i.id, i); return i; }
  remove(id: string): void { this.list.delete(id); }
  get(id: string): Interactable | undefined { return this.list.get(id); }
  all(): IterableIterator<Interactable> { return this.list.values(); }

  nearest(pos: Vector3, facing?: Vector3): Interactable | null {
    let best: Interactable | null = null, bd = Infinity;
    for (const i of this.list.values()) {
      if (i.enabled && !i.enabled()) continue;
      const dx = i.pos.x - pos.x, dz = i.pos.z - pos.z, dy = i.pos.y - pos.y;
      if (Math.abs(dy) > 4 + (i.height ?? 0)) continue;
      const d = Math.hypot(dx, dz);
      if (d > i.radius) continue;
      let score = d;
      if (facing && d > 0.5) score -= ((dx * facing.x + dz * facing.z) / d) * 0.8;
      if (score < bd) { bd = score; best = i; }
    }
    return best;
  }
}
