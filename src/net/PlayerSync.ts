import { Vector3, type Scene } from '@babylonjs/core';
import type { NetSession } from './NetSession';
import { RemotePlayer, type PlayerSnap } from '../entities/RemotePlayer';
import type { Overlay } from '../ui/Overlay';
import type { Renderer } from '../core/Renderer';
import { NET } from '../data/net';

/** Sends our snapshots and keeps a RemotePlayer for every other client. */
export class PlayerSync {
  readonly remotes = new Map<string, RemotePlayer>();
  private acc = 0;
  private count = 0;
  /** filled by the game each frame */
  makeSnap: (() => Omit<PlayerSnap, 't' | 'ts'>) | null = null;
  makeFull: (() => Partial<PlayerSnap>) | null = null;
  /** decides nameplate colour */
  relation: ((r: RemotePlayer) => 'party' | 'player' | 'hostile') | null = null;
  onJoin: ((r: RemotePlayer) => void) | null = null;
  onLeave: ((r: RemotePlayer) => void) | null = null;

  constructor(private scene: Scene, private net: NetSession, private overlay: Overlay, private renderer: Renderer) {
    net.on('s', (m) => this.onSnap(m as unknown as PlayerSnap & { from: string }));
    net.on('bye', (m) => this.drop(m.from as string));
  }

  private onSnap(s: PlayerSnap & { from: string }): void {
    let r = this.remotes.get(s.from);
    if (!r) {
      if (!s.nm) { this.needFull = true; return; } // wait for a full snapshot so we know who it is
      r = new RemotePlayer(this.scene, s.from);
      r.onRebuilt = (m) => this.renderer.addShadowCasters(m.meshes);
      this.remotes.set(s.from, r);
      this.overlay.add(`p_${s.from}`, s.nm, 'player', { hp: true, range: NET.viewRadius, sub: '' });
      r.pushSnap(s);
      this.renderer.addShadowCasters(r.model.meshes);
      this.needFull = true;
      this.onJoin?.(r);
      return;
    }
    r.pushSnap(s);
  }
  private needFull = false;
  /** send our name/class/party details with the next snapshot */
  forceFull(): void { this.needFull = true; }

  private drop(id: string): void {
    const r = this.remotes.get(id);
    if (!r) return;
    this.onLeave?.(r);
    this.renderer.removeShadowCasters(r.model.meshes);
    r.dispose();
    this.remotes.delete(id);
    this.overlay.remove(`p_${id}`);
  }

  update(dt: number, camPos: Vector3): void {
    // send
    this.acc += dt;
    if (this.makeSnap && this.acc >= 1 / NET.snapshotHz) {
      this.acc = 0;
      this.count++;
      const snap: PlayerSnap = { t: 's', ts: performance.now() / 1000, ...this.makeSnap() };
      if ((this.count % 12 === 1 || this.needFull) && this.makeFull) { Object.assign(snap, this.makeFull()); this.needFull = false; }
      this.net.send(snap as unknown as { t: string });
    }
    // receive
    const live = new Set(this.net.peers.map((p) => p.id));
    for (const [id, r] of this.remotes) {
      if ((!live.has(id) && this.net.transport.kind !== 'solo') || performance.now() - r.lastSeen > 15000) { this.drop(id); continue; }
      const far = Vector3.Distance(r.position, camPos) > NET.viewRadius;
      r.model.setEnabled(!far);
      r.update(dt);
      const rel = this.relation?.(r) ?? 'player';
      this.overlay.rename(`p_${id}`, r.name, `Lv ${r.level}${r.title ? ` · ${r.title}` : ''}`, rel);
      this.overlay.set(`p_${id}`, r.aimPoint.add(new Vector3(0, 1.05, 0)), !far && r.model.root.isEnabled(), r.maxHp > 0 ? r.hp / r.maxHp : 1);
    }
  }

  clear(): void { for (const id of [...this.remotes.keys()]) this.drop(id); }
}
