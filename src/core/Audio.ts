/**
 * Procedural audio (no asset downloads needed): surf and wind ambience, a generative
 * lyre-and-drone score in D Dorian, and synthesized combat/UI sounds.
 * CC0 sample packs can replace these later via /public/assets/audio.
 */
export class Audio {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private music!: GainNode;
  private sfx!: GainNode;
  private ambient!: GainNode;
  private surfGain!: GainNode;
  private surfFilter!: BiquadFilterNode;
  private windGain!: GainNode;
  private noiseBuf!: AudioBuffer;
  private nextNote = 0;
  private t = 0;
  volumes = { master: 0.8, music: 0.6, sfx: 0.8, ambient: 0.7 };
  private started = false;

  /** Must be called from a user gesture. */
  start(): void {
    if (this.started) { void this.ctx?.resume(); return; }
    this.started = true;
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.connect(ctx.destination);
    this.music = ctx.createGain(); this.music.connect(this.master);
    this.sfx = ctx.createGain(); this.sfx.connect(this.master);
    this.ambient = ctx.createGain(); this.ambient.connect(this.master);
    this.applyVolumes();

    // shared noise buffer (brown-ish)
    const len = ctx.sampleRate * 4;
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3.5;
    }
    // surf
    const surf = ctx.createBufferSource();
    surf.buffer = this.noiseBuf; surf.loop = true;
    this.surfFilter = ctx.createBiquadFilter();
    this.surfFilter.type = 'lowpass'; this.surfFilter.frequency.value = 600;
    this.surfGain = ctx.createGain(); this.surfGain.gain.value = 0;
    surf.connect(this.surfFilter).connect(this.surfGain).connect(this.ambient);
    surf.start();
    // wind
    const wind = ctx.createBufferSource();
    wind.buffer = this.noiseBuf; wind.loop = true; wind.playbackRate.value = 1.7;
    const wf = ctx.createBiquadFilter();
    wf.type = 'bandpass'; wf.frequency.value = 500; wf.Q.value = 0.6;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0.05;
    wind.connect(wf).connect(this.windGain).connect(this.ambient);
    wind.start();
    // drone
    for (const [f, g] of [[73.42, 0.05], [110, 0.03], [146.83, 0.015]] as const) {
      const o = ctx.createOscillator();
      o.type = 'sine'; o.frequency.value = f;
      const og = ctx.createGain(); og.gain.value = g;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07 + Math.random() * 0.05;
      const lg = ctx.createGain(); lg.gain.value = g * 0.6;
      lfo.connect(lg).connect(og.gain);
      o.connect(og).connect(this.music);
      o.start(); lfo.start();
    }
  }

  applyVolumes(): void {
    if (!this.ctx) return;
    this.master.gain.value = this.volumes.master;
    this.music.gain.value = this.volumes.music * 0.8;
    this.sfx.gain.value = this.volumes.sfx;
    this.ambient.gain.value = this.volumes.ambient;
  }

  /** seaProximity 0..1, altitude metres */
  update(dt: number, seaProximity: number, altitude: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    this.t += dt;
    const swell = 0.55 + 0.45 * Math.sin(this.t * 0.55) * Math.sin(this.t * 0.21 + 1);
    this.surfGain.gain.setTargetAtTime(0.5 * seaProximity * swell, ctx.currentTime, 0.3);
    this.surfFilter.frequency.setTargetAtTime(300 + 700 * swell, ctx.currentTime, 0.3);
    this.windGain.gain.setTargetAtTime(0.04 + Math.min(0.25, altitude / 600), ctx.currentTime, 0.5);
    // generative lyre
    if (ctx.currentTime > this.nextNote) {
      const scale = [293.66, 329.63, 349.23, 392.0, 440.0, 493.88, 523.25, 587.33];
      const n = scale[Math.floor(Math.random() * scale.length)] * (Math.random() < 0.2 ? 0.5 : 1);
      this.pluck(n, 0.07 + Math.random() * 0.04);
      if (Math.random() < 0.3) this.pluck(n * 1.5, 0.04, 0.18);
      this.nextNote = ctx.currentTime + 0.7 + Math.random() * 2.2;
    }
  }

  private pluck(freq: number, gain: number, delay = 0): void {
    const ctx = this.ctx!;
    const t0 = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = 'triangle'; o.frequency.value = freq;
    const o2 = ctx.createOscillator();
    o2.type = 'sine'; o2.frequency.value = freq * 2.01;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.4);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.setValueAtTime(freq * 6, t0); f.frequency.exponentialRampToValueAtTime(freq * 1.5, t0 + 1.2);
    o.connect(f); o2.connect(f); f.connect(g).connect(this.music);
    o.start(t0); o2.start(t0); o.stop(t0 + 2.5); o2.stop(t0 + 2.5);
  }

  private noiseBurst(dur: number, freq: number, q: number, gain: number, sweepTo?: number, type: BiquadFilterType = 'bandpass'): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t0 = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.playbackRate.value = 2.5;
    const f = ctx.createBiquadFilter();
    f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(freq, t0);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f).connect(g).connect(this.sfx);
    src.start(t0, Math.random() * 3);
    src.stop(t0 + dur + 0.05);
  }

  swing(): void { this.noiseBurst(0.22, 600, 1.2, 0.6, 2400); }
  dodge(): void { this.noiseBurst(0.35, 300, 0.8, 0.5, 1200); }
  footstep(sand: boolean): void { this.noiseBurst(0.09, sand ? 700 : 1100, 1.5, 0.22, undefined, 'lowpass'); }
  jump(): void { this.noiseBurst(0.15, 500, 1, 0.25, 900); }

  hit(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t0 = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(180, t0);
    o.frequency.exponentialRampToValueAtTime(55, t0 + 0.18);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.7, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
    o.connect(g).connect(this.sfx);
    o.start(t0); o.stop(t0 + 0.25);
    this.noiseBurst(0.12, 1800, 0.9, 0.4);
  }

  click(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t0 = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'triangle'; o.frequency.setValueAtTime(880, t0); o.frequency.exponentialRampToValueAtTime(660, t0 + 0.06);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.12, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.09);
    o.connect(g).connect(this.sfx);
    o.start(t0); o.stop(t0 + 0.1);
  }

  private tone(type: OscillatorType, f0: number, f1: number, dur: number, gain: number, delay = 0): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t0);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(this.sfx);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }
  crit(): void { this.hit(); this.tone('square', 1400, 700, 0.12, 0.08); }
  block(): void { this.tone('triangle', 520, 300, 0.12, 0.25); this.noiseBurst(0.08, 2600, 2, 0.35); }
  parry(): void { this.tone('triangle', 1900, 1500, 0.35, 0.22); this.tone('sine', 2850, 2600, 0.4, 0.12, 0.01); this.noiseBurst(0.06, 4000, 2, 0.4); }
  boom(): void { this.tone('sine', 120, 35, 0.5, 0.6); this.noiseBurst(0.4, 400, 0.7, 0.5, 120, 'lowpass'); }
  zap(): void { this.noiseBurst(0.18, 3000, 4, 0.4, 600); this.tone('sawtooth', 900, 200, 0.15, 0.07); }
  magic(): void { this.tone('sine', 600, 1200, 0.25, 0.12); this.noiseBurst(0.2, 2400, 1.5, 0.15, 5000); }
  shoot(): void { this.noiseBurst(0.12, 1400, 1.2, 0.35, 3000); this.tone('triangle', 300, 120, 0.1, 0.12); }
  levelUp(): void { [523, 659, 784, 1046].forEach((f, i) => this.tone('triangle', f, f * 1.01, 0.5, 0.16, i * 0.11)); }
  pickup(): void { this.tone('sine', 900, 1300, 0.12, 0.12); this.tone('sine', 1350, 1800, 0.15, 0.08, 0.07); }
  hurt(): void { this.tone('sawtooth', 220, 90, 0.18, 0.12); this.noiseBurst(0.1, 900, 1, 0.3); }
  death(): void { [392, 330, 262, 196].forEach((f, i) => this.tone('triangle', f, f * 0.98, 0.7, 0.14, i * 0.25)); }
  quest(): void { [659, 784, 988].forEach((f, i) => this.tone('sine', f, f, 0.35, 0.14, i * 0.09)); }
  bossHorn(): void { this.tone('sawtooth', 110, 104, 1.6, 0.22); this.tone('sawtooth', 165, 160, 1.6, 0.12, 0.05); }
}
