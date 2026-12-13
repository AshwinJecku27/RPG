import { Color3, MeshBuilder, StandardMaterial, TransformNode, Vector3, type Mesh, type Scene } from '@babylonjs/core';
import { RARITIES, type ItemInstance, type Rarity } from '../data/types';
import { PropBuilder } from '../world/meshKit';
import { toonify } from '../core/ToonPlugin';

const BEAM: Record<Rarity, [number, number, number]> = {
  common: [0.9, 0.85, 0.75], uncommon: [0.5, 1.2, 0.4], rare: [0.4, 0.8, 1.5], epic: [1.1, 0.55, 1.5], legendary: [1.6, 0.9, 0.25], mythic: [1.7, 0.3, 0.25],
};

interface Drop { node: TransformNode; beam: Mesh; items: ItemInstance[]; gold: number; t: number; pos: Vector3; rarity: Rarity }

/**
 * Personal loot: each kill drops a little bronze-bound pouch with a light beam in the colour of its best item.
 * Only the player who earned it sees it. Walking over it collects everything.
 */
export class LootDrops {
  private drops: Drop[] = [];
  private mat: StandardMaterial;
  private beamMats = new Map<Rarity, StandardMaterial>();
  private pouch: Mesh;
  onCollect: ((items: ItemInstance[], gold: number, pos: Vector3) => ItemInstance[]) | null = null;

  constructor(private scene: Scene) {
    this.mat = new StandardMaterial('dropMat', scene);
    this.mat.diffuseColor = Color3.White();
    toonify(this.mat, 1.2);
    const b = new PropBuilder(scene);
    b.sphere([0.62, 0.42, 0.24], 0.5, 10, { scale: [1, 0.85, 1] });
    b.cyl([0.85, 0.65, 0.3], 0.1, 0.22, 0.3, 10, { pos: [0, 0.22, 0] });
    b.sphere([0.95, 0.8, 0.4], 0.12, 6, { pos: [0, 0.3, 0] });
    this.pouch = b.build('pouch', this.mat, false);
    this.pouch.setEnabled(false);
    for (const r of RARITIES) {
      const m = new StandardMaterial(`beam_${r}`, scene);
      m.disableLighting = true;
      m.emissiveColor = new Color3(...BEAM[r]);
      m.alpha = 0.45;
      m.disableDepthWrite = true;
      this.beamMats.set(r, m);
    }
  }

  spawn(pos: Vector3, items: ItemInstance[], gold: number): void {
    if (!items.length && gold <= 0) return;
    const best = items.reduce<Rarity>((b, it) => (RARITIES.indexOf(it.rarity) > RARITIES.indexOf(b) ? it.rarity : b), 'common');
    const node = new TransformNode('drop', this.scene);
    const p = pos.add(new Vector3((Math.random() - 0.5) * 1.5, 0, (Math.random() - 0.5) * 1.5));
    node.position.copyFrom(p);
    const inst = this.pouch.clone('pouchI', node)!;
    inst.setEnabled(true);
    inst.position.y = 0.3;
    inst.renderOutline = true;
    inst.outlineWidth = 0.02;
    inst.outlineColor = new Color3(0.1, 0.06, 0.03);
    const tall = best === 'common' ? 1.6 : best === 'uncommon' ? 2.5 : 4 + RARITIES.indexOf(best);
    const beam = MeshBuilder.CreateCylinder('beam', { height: tall, diameterTop: 0.05, diameterBottom: 0.35, tessellation: 8 }, this.scene);
    beam.parent = node;
    beam.position.y = tall / 2;
    beam.material = this.beamMats.get(best)!;
    beam.isPickable = false;
    this.drops.push({ node, beam, items, gold, t: 0, pos: p, rarity: best });
  }

  update(dt: number, playerPos: Vector3, alive: boolean): void {
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.t += dt;
      d.node.getChildMeshes()[0].rotation.y += dt * 1.5;
      d.node.getChildMeshes()[0].position.y = 0.3 + Math.sin(d.t * 3) * 0.08;
      const dist = Vector3.Distance(playerPos, d.pos);
      if (alive && d.t > 0.4 && dist < 2.6) {
        const left = this.onCollect?.(d.items, d.gold, d.pos) ?? [];
        d.gold = 0;
        if (left.length) { d.items = left; continue; }
        d.node.dispose(false, false);
        this.drops.splice(i, 1);
      } else if (d.t > 600) { d.node.dispose(); this.drops.splice(i, 1); }
    }
  }

  get count(): number { return this.drops.length; }
}
