import type { Msg, PeerInfo, Transport } from './Transport';
import { getSupabase } from './supabaseClient';
import { NET } from '../data/net';

type Handler = (m: Msg) => void;

/**
 * Routes game messages and elects the World Authority: the longest-connected client (smallest joinedAt).
 * The authority simulates enemies/bosses and validates hits. When signed in it also holds a database
 * lease (`claim_authority`) so only it can write world_state.
 */
export class NetSession {
  peers: PeerInfo[] = [];
  authorityId = '';
  private handlers = new Map<string, Handler[]>();
  private leaseTimer = 0;
  onPeers: ((peers: PeerInfo[]) => void) | null = null;
  onAuthorityChange: ((isAuthority: boolean) => void) | null = null;

  constructor(readonly transport: Transport, readonly signedIn: boolean) {
    transport.onMessage = (m) => this.dispatch(m);
    transport.onPeers = (p) => this.setPeers(p);
  }

  get selfId(): string { return this.transport.selfId; }
  get isAuthority(): boolean { return this.authorityId === this.selfId || this.authorityId === ''; }
  get online(): boolean { return this.transport.kind !== 'solo'; }

  async connect(info: PeerInfo): Promise<void> {
    await this.transport.connect(info);
  }

  on(type: string, fn: Handler): void {
    const list = this.handlers.get(type) ?? [];
    list.push(fn);
    this.handlers.set(type, list);
  }

  private dispatch(m: Msg): void {
    const list = this.handlers.get(m.t);
    if (list) for (const fn of list) fn(m);
  }

  /** Broadcast to everyone else. */
  send(m: Msg): void { this.transport.send(m); }

  /** Send to one peer (delivered locally if it is us). */
  sendTo(id: string, m: Msg): void {
    if (id === this.selfId) { m.from = this.selfId; this.dispatch(m); return; }
    m.to = id;
    this.transport.send(m);
  }

  /** Ask the authority to do something (runs locally when we are the authority). */
  toAuthority(m: Msg): void { this.sendTo(this.authorityId || this.selfId, m); }

  /** Broadcast and also handle locally. */
  sendAll(m: Msg): void { this.send({ ...m }); m.from = this.selfId; this.dispatch(m); }

  updatePresence(info: Partial<PeerInfo>): void { this.transport.updatePresence(info); }

  peer(id: string): PeerInfo | undefined { return this.peers.find((p) => p.id === id); }

  private setPeers(list: PeerInfo[]): void {
    this.peers = list.slice().sort((a, b) => a.joinedAt - b.joinedAt || (a.id < b.id ? -1 : 1));
    const prev = this.authorityId;
    this.authorityId = this.peers[0]?.id ?? this.selfId;
    this.onPeers?.(this.peers);
    if (prev !== this.authorityId) {
      const mine = this.authorityId === this.selfId;
      if (mine) this.startLease(); else this.stopLease();
      this.onAuthorityChange?.(mine);
    }
  }

  private startLease(): void {
    if (!this.signedIn || this.transport.kind !== 'supabase') return;
    const claim = async (): Promise<void> => {
      try {
        const sb = await getSupabase();
        await sb.rpc('claim_authority', { p_lease_seconds: NET.leaseSeconds });
      } catch { /* offline */ }
    };
    void claim();
    clearInterval(this.leaseTimer);
    this.leaseTimer = window.setInterval(claim, (NET.leaseSeconds * 1000) / 3);
  }
  private stopLease(): void { clearInterval(this.leaseTimer); }

  /** Persist a world_state key (only succeeds while we hold the lease). */
  async setWorldState(key: string, value: unknown): Promise<void> {
    if (!this.signedIn || this.transport.kind !== 'supabase' || !this.isAuthority) {
      try { localStorage.setItem(`ithera.world.${key}`, JSON.stringify(value)); } catch { /* quota */ }
      return;
    }
    try {
      const sb = await getSupabase();
      await sb.rpc('set_world_state', { p_key: key, p_value: value });
    } catch { /* offline */ }
  }

  async getWorldState<T>(key: string): Promise<T | null> {
    if (this.transport.kind !== 'supabase') {
      try { const r = localStorage.getItem(`ithera.world.${key}`); return r ? JSON.parse(r) as T : null; } catch { return null; }
    }
    try {
      const sb = await getSupabase();
      const { data } = await sb.from('world_state').select('value').eq('key', key).maybeSingle();
      return (data?.value as T | undefined) ?? null;
    } catch { return null; }
  }

  close(): void { this.stopLease(); this.transport.close(); }
}
