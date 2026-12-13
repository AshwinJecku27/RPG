import type { RealtimeChannel } from '@supabase/supabase-js';
import { getSupabase } from './supabaseClient';

/** What every client advertises through presence. */
export interface PeerInfo {
  id: string;
  name: string;
  joinedAt: number;
  level: number;
  cls: string | null;
  zone: string;
  party: string | null;
}

/** A network message. `to` addresses one peer; everyone else ignores it. */
export interface Msg {
  t: string;
  from?: string;
  to?: string;
  [k: string]: unknown;
}

export interface Transport {
  readonly kind: 'supabase' | 'local' | 'solo';
  readonly selfId: string;
  connect(info: PeerInfo): Promise<void>;
  updatePresence(info: Partial<PeerInfo>): void;
  send(msg: Msg): void;
  onMessage: (m: Msg) => void;
  onPeers: (peers: PeerInfo[]) => void;
  close(): void;
}

/** Single-player: the local client is alone and always the authority. */
export class SoloTransport implements Transport {
  readonly kind = 'solo' as const;
  onMessage: (m: Msg) => void = () => {};
  onPeers: (peers: PeerInfo[]) => void = () => {};
  private info!: PeerInfo;
  constructor(readonly selfId: string) {}
  async connect(info: PeerInfo): Promise<void> { this.info = info; this.onPeers([info]); }
  updatePresence(info: Partial<PeerInfo>): void { Object.assign(this.info, info); this.onPeers([this.info]); }
  send(): void {}
  close(): void {}
}

/**
 * Same-browser multiplayer over BroadcastChannel (open the game in two tabs with ?net=local).
 * Used for development and automated tests without touching the real backend.
 */
export class LocalTransport implements Transport {
  readonly kind = 'local' as const;
  onMessage: (m: Msg) => void = () => {};
  onPeers: (peers: PeerInfo[]) => void = () => {};
  private ch = new BroadcastChannel('ithera-local');
  private info!: PeerInfo;
  private peers = new Map<string, { info: PeerInfo; seen: number }>();
  private timer = 0;

  constructor(readonly selfId: string) {}

  async connect(info: PeerInfo): Promise<void> {
    this.info = { ...info };
    this.ch.onmessage = (e: MessageEvent<Msg>) => {
      const m = e.data;
      if (m.t === '_hb') {
        const p = m.info as PeerInfo;
        const isNew = !this.peers.has(p.id);
        this.peers.set(p.id, { info: p, seen: performance.now() });
        if (isNew) { this.beat(); this.emitPeers(); }
        else this.emitPeersThrottled();
        return;
      }
      if (m.t === '_bye') { this.peers.delete(m.from as string); this.emitPeers(); return; }
      if (m.to && m.to !== this.selfId) return;
      this.onMessage(m);
    };
    this.timer = window.setInterval(() => {
      this.beat();
      const now = performance.now();
      let changed = false;
      for (const [id, p] of this.peers) if (now - p.seen > 4000) { this.peers.delete(id); changed = true; }
      if (changed) this.emitPeers();
    }, 1000);
    window.addEventListener('beforeunload', () => this.close());
    this.beat();
    this.emitPeers();
  }

  private beat(): void { this.ch.postMessage({ t: '_hb', info: this.info }); }
  private lastEmit = 0;
  private emitPeersThrottled(): void {
    const now = performance.now();
    if (now - this.lastEmit > 900) this.emitPeers();
  }
  private emitPeers(): void {
    this.lastEmit = performance.now();
    this.onPeers([this.info, ...[...this.peers.values()].map((p) => p.info)]);
  }

  updatePresence(info: Partial<PeerInfo>): void { Object.assign(this.info, info); this.beat(); this.emitPeers(); }
  send(msg: Msg): void { msg.from = this.selfId; this.ch.postMessage(msg); }
  close(): void {
    clearInterval(this.timer);
    try { this.ch.postMessage({ t: '_bye', from: this.selfId }); } catch { /* closed */ }
    this.ch.close();
  }
}

/** The real thing: one Supabase Realtime channel with Presence (who is online) and Broadcast (game traffic). */
export class SupabaseTransport implements Transport {
  readonly kind = 'supabase' as const;
  onMessage: (m: Msg) => void = () => {};
  onPeers: (peers: PeerInfo[]) => void = () => {};
  private channel: RealtimeChannel | null = null;
  private info!: PeerInfo;
  private trackTimer = 0;

  constructor(readonly selfId: string, private room = 'ithera-world') {}

  async connect(info: PeerInfo): Promise<void> {
    this.info = { ...info };
    const sb = await getSupabase();
    const ch = sb.channel(this.room, { config: { presence: { key: this.selfId }, broadcast: { self: false, ack: false } } });
    this.channel = ch;
    ch.on('presence', { event: 'sync' }, () => {
      const state = ch.presenceState<PeerInfo>();
      const list: PeerInfo[] = [];
      for (const key of Object.keys(state)) {
        const metas = state[key];
        if (metas && metas[0]) list.push(metas[0] as unknown as PeerInfo);
      }
      if (!list.some((p) => p.id === this.selfId)) list.push(this.info);
      this.onPeers(list);
    });
    ch.on('broadcast', { event: 'm' }, ({ payload }) => {
      const m = payload as Msg;
      if (m.to && m.to !== this.selfId) return;
      this.onMessage(m);
    });
    await new Promise<void>((resolve, reject) => {
      const to = setTimeout(() => reject(new Error('Realtime timed out')), 12000);
      ch.subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          clearTimeout(to);
          await ch.track(this.info);
          resolve();
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          clearTimeout(to);
          reject(new Error(`Realtime ${status}`));
        }
      });
    });
  }

  updatePresence(info: Partial<PeerInfo>): void {
    Object.assign(this.info, info);
    // presence updates are relatively expensive; coalesce them
    clearTimeout(this.trackTimer);
    this.trackTimer = window.setTimeout(() => { void this.channel?.track(this.info); }, 400);
  }

  send(msg: Msg): void {
    msg.from = this.selfId;
    void this.channel?.send({ type: 'broadcast', event: 'm', payload: msg });
  }

  close(): void {
    if (this.channel) { void this.channel.untrack(); void this.channel.unsubscribe(); }
    this.channel = null;
  }
}

/** Watch who is online without joining the game (used on the login screen). */
export async function watchOnline(cb: (names: string[]) => void): Promise<() => void> {
  const sb = await getSupabase();
  const ch = sb.channel('ithera-world', { config: { presence: { key: `watch_${Math.random().toString(36).slice(2)}` } } });
  ch.on('presence', { event: 'sync' }, () => {
    const st = ch.presenceState<PeerInfo>();
    const names = Object.values(st).map((m) => (m[0] as unknown as PeerInfo)?.name).filter((n): n is string => !!n);
    cb(names);
  });
  ch.subscribe();
  return () => { void ch.unsubscribe(); };
}
