import { Vector3 } from '@babylonjs/core';
import type { Game } from '../core/Game';
import type { NetSession } from './NetSession';
import { CLASSES } from '../data/classes';
import type { RemotePlayer } from '../entities/RemotePlayer';

export const PARTY_MAX = 6;
/** Turning PvP off is delayed so nobody escapes a fight. */
export const PVP_OFF_DELAY = 60;
const DUEL_RANGE = 60;

/**
 * Parties (up to 6, membership travels with presence + full snapshots), duels in the Arena of Glory (or anywhere,
 * no death penalty), Glory from PvP kills, kill streaks, titles and the PvP toggle.
 */
export class Social {
  partyId: string | null = null;
  duel: { with: string; name: string; start: number; countdown: number } | null = null;
  pvpOffAt = 0;
  private pendingInvite: { from: string; pid: string; name: string } | null = null;
  private pendingDuel: { from: string; name: string } | null = null;
  private outgoingDuel: string | null = null;

  constructor(private game: Game, private net: NetSession) {
    this.partyId = null;
    game.player.party = null;
    game.player.pvp = game.save.data.pvp;
    net.on('pinv', (m) => {
      this.pendingInvite = { from: m.from as string, pid: m.pid as string, name: m.n as string };
      game.ui.prompt(`${m.n as string} invites you to their party.`, 'Join', 'Decline', (ok) => {
        const inv = this.pendingInvite;
        this.pendingInvite = null;
        if (!inv) return;
        if (!ok) { net.sendTo(inv.from, { t: 'pno', n: game.save.name }); return; }
        if (this.members(inv.pid).length >= PARTY_MAX) { game.toasts.show('That party is full', 'warn'); return; }
        this.setParty(inv.pid);
        net.sendTo(inv.from, { t: 'pyes', n: game.save.name });
      });
    });
    net.on('pyes', (m) => game.toasts.show(`${m.n as string} joined your party`, 'good'));
    net.on('pno', (m) => game.toasts.show(`${m.n as string} declined your invite`, 'info'));
    net.on('pkick', () => { this.setParty(null); game.toasts.show('You were removed from the party', 'info'); });
    // duels
    net.on('dreq', (m) => {
      this.pendingDuel = { from: m.from as string, name: m.n as string };
      game.ui.prompt(`${m.n as string} challenges you to a duel. No death penalty: first to fall loses.`, 'Accept', 'Decline', (ok) => {
        const d = this.pendingDuel;
        this.pendingDuel = null;
        if (!d) return;
        if (!ok) { net.sendTo(d.from, { t: 'dno', n: game.save.name }); return; }
        net.sendTo(d.from, { t: 'dyes', n: game.save.name });
        this.beginDuel(d.from, d.name);
      });
    });
    net.on('dyes', (m) => { if (this.outgoingDuel === m.from) this.beginDuel(m.from as string, m.n as string); });
    net.on('dno', (m) => { this.outgoingDuel = null; game.toasts.show(`${m.n as string} declined the duel`, 'info'); });
    net.on('dend', (m) => {
      if (!this.duel || this.duel.with !== m.from) return;
      this.endDuel(m.w === game.net?.selfId);
    });
    // a player we killed in PvP drops part of their bag for us
    net.on('pvploot', (m) => {
      game.drops.spawn(new Vector3(m.x as number, m.y as number, m.z as number), m.items as never, 0);
      game.toasts.show(`${m.n as string} dropped their spoils`, 'loot');
    });
    game.player.deathGuard = (hit) => {
      if (!this.duel || hit.sourceId !== this.duel.with) return false;
      net.sendTo(this.duel.with, { t: 'dend', w: this.duel.with });
      this.endDuel(false);
      return true;
    };
  }

  // ------------------------------------------------------------------ party
  members(pid: string | null = this.partyId): string[] {
    if (!pid) return [];
    const ids = this.net.peers.filter((p) => p.party === pid).map((p) => p.id);
    for (const r of this.game.sync?.remotes.values() ?? []) if (r.party === pid && !ids.includes(r.id)) ids.push(r.id);
    if (this.partyId === pid && !ids.includes(this.net.selfId)) ids.push(this.net.selfId);
    return ids;
  }
  partyMembers(): string[] { return this.members().filter((id) => id !== this.net.selfId); }

  setParty(pid: string | null): void {
    this.partyId = pid;
    this.game.player.party = pid;
    this.net.transport.updatePresence({ party: pid });
    this.game.sync?.forceFull();
    if (pid) this.game.toasts.show('You joined a party. Party members share XP and cannot hurt each other.', 'good', 4000);
  }

  invite(r: RemotePlayer): void {
    if (!this.partyId) this.setParty(`pt_${this.net.selfId.slice(0, 6)}_${Date.now().toString(36)}`);
    if (this.members().length >= PARTY_MAX) { this.game.toasts.show(`Parties hold up to ${PARTY_MAX}`, 'warn'); return; }
    if (r.party && r.party === this.partyId) return;
    this.net.sendTo(r.id, { t: 'pinv', pid: this.partyId, n: this.game.save.name });
    this.game.toasts.show(`Invited ${r.name}`, 'info');
  }

  leave(): void {
    if (!this.partyId) return;
    this.partyId = null;
    this.game.player.party = null;
    this.net.transport.updatePresence({ party: null });
    this.game.sync?.forceFull();
    this.game.toasts.show('You left the party', 'info');
  }

  partyFrames(): { name: string; hp: number; maxHp: number; level: number; cls: string }[] {
    if (!this.partyId) return [];
    const out: { name: string; hp: number; maxHp: number; level: number; cls: string }[] = [];
    for (const r of this.game.sync?.remotes.values() ?? []) {
      if (r.party !== this.partyId) continue;
      out.push({ name: r.name, hp: r.hp, maxHp: r.maxHp || 1, level: r.level, cls: r.cls ? CLASSES[r.cls].name : 'Castaway' });
    }
    return out;
  }

  onLeave(id: string): void {
    if (this.duel?.with === id) this.endDuel(true);
  }

  // ------------------------------------------------------------------ duels
  challenge(r: RemotePlayer): void {
    if (this.duel) { this.game.toasts.show('You are already in a duel', 'warn'); return; }
    if (Vector3.Distance(r.position, this.game.player.position) > DUEL_RANGE) { this.game.toasts.show('Too far away to challenge', 'warn'); return; }
    this.outgoingDuel = r.id;
    this.net.sendTo(r.id, { t: 'dreq', n: this.game.save.name });
    this.game.toasts.show(`You challenged ${r.name}`, 'info');
  }

  private beginDuel(id: string, name: string): void {
    this.outgoingDuel = null;
    this.duel = { with: id, name, start: performance.now() + 3000, countdown: 3 };
    this.game.toasts.show(`Duel with ${name} in 3…`, 'boss', 2500);
    this.game.player.hp = this.game.player.maxHp;
  }

  private endDuel(won: boolean): void {
    if (!this.duel) return;
    const name = this.duel.name;
    this.duel = null;
    this.game.player.hp = Math.max(this.game.player.hp, this.game.player.maxHp * 0.5);
    if (won) {
      this.game.toasts.show(`You won the duel against ${name}! +3 Glory`, 'good', 5000);
      this.game.save.glory += 3;
      this.game.story.setFlag('won_duel');
      this.game.audio.levelUp();
    } else this.game.toasts.show(`${name} won the duel`, 'info', 4000);
  }

  inDuel(a: string, b: string): boolean {
    const d = this.duel;
    if (!d || performance.now() < d.start) return false;
    const me = this.net.selfId;
    return (a === me && b === d.with) || (b === me && a === d.with);
  }

  // ------------------------------------------------------------------ pvp
  /** toggle the PvP flag: off is only allowed in town and takes a minute */
  togglePvp(): void {
    const s = this.game.save;
    if (!s.data.pvp) { s.data.pvp = true; this.pvpOffAt = 0; this.game.player.pvp = true; this.game.sync?.forceFull(); this.game.toasts.show('PvP enabled', 'warn'); return; }
    const p = this.game.player.position;
    if (!this.game.world.hm.zoneAt(p.x, p.z).safe) { this.game.toasts.show('You can only turn PvP off inside the Agora', 'warn'); return; }
    this.pvpOffAt = performance.now() + PVP_OFF_DELAY * 1000;
    this.game.toasts.show(`PvP turns off in ${PVP_OFF_DELAY} s`, 'info');
  }

  onPvpKill(victimId: string, victimName: string): void {
    const s = this.game.save;
    s.data.streak++;
    const glory = 1 + Math.min(5, Math.floor(s.data.streak / 3));
    s.glory += glory;
    this.game.toasts.show(`You defeated ${victimName}! +${glory} Glory (streak ${s.data.streak})`, 'good', 4500);
    if (this.game.cs.mods.special?.includes('bloodsport')) {
      const p = this.game.player;
      p.stamina = p.maxStamina;
      p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.2);
    }
    void victimId;
  }

  /** we were killed by a player: lose the streak, drop half our materials and gems, get Shaken */
  onPvpDeath(killerId: string): void {
    const g = this.game;
    const s = g.save;
    s.data.streak = 0;
    const inv = g.cs.inv;
    const dropped: ReturnType<typeof inv.bag> = [];
    for (const it of inv.bag()) {
      const kind = it.def.startsWith('mat_') ? 'mat' : it.def.startsWith('g_') ? 'gem' : null;
      if (!kind) continue;
      const n = Math.floor(it.qty * 0.5);
      if (n <= 0) continue;
      it.qty -= n;
      dropped.push({ ...it, uid: `${it.uid}_d`, qty: n });
    }
    const loose = inv.bag().filter((it) => it.rarity !== 'mythic' && (it.def.startsWith('w_') || it.def.startsWith('a_') || it.def.startsWith('t_') || it.def.startsWith('o_')));
    if (loose.length && Math.random() < 0.3) {
      const it = loose[Math.floor(Math.random() * loose.length)];
      inv.removeUid(it.uid);
      dropped.push(it);
    }
    s.items = s.items.filter((i) => i.qty > 0);
    inv.onChange?.();
    if (dropped.length) {
      const p = g.player.position;
      this.net.sendTo(killerId, { t: 'pvploot', items: dropped, x: +p.x.toFixed(1), y: +p.y.toFixed(1), z: +p.z.toFixed(1), n: s.name });
    }
    g.player.statuses.apply('shaken', 180, 10);
  }

  title(): string { return (this.game.save.flags.title as string) ?? ''; }

  update(_dt: number): void {
    if (this.pvpOffAt && performance.now() >= this.pvpOffAt) {
      this.pvpOffAt = 0;
      this.game.save.data.pvp = false;
      this.game.player.pvp = false;
      this.game.sync?.forceFull();
      this.game.toasts.show('PvP disabled', 'good');
    }
    if (this.duel && this.duel.countdown > 0) {
      const left = Math.ceil((this.duel.start - performance.now()) / 1000);
      if (left < this.duel.countdown) { this.duel.countdown = left; this.game.toasts.show(left > 0 ? `${left}…` : 'Fight!', 'boss', 900); }
    }
    if (this.duel && performance.now() > this.duel.start) {
      const r = this.game.sync?.remotes.get(this.duel.with);
      if (!r || Vector3.Distance(r.position, this.game.player.position) > DUEL_RANGE * 2) { this.game.toasts.show('The duel was abandoned', 'info'); this.duel = null; }
    }
  }
}
