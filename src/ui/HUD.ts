import { Matrix, Vector3, type Scene, type Camera, type Engine } from '@babylonjs/core';
import { h } from './dom';
import { ICONS } from './icons';
import { SURFACE_ZONES, type ZoneDef } from '../data/zones';
import { DEFAULT_KEYBINDS, ACTION_LABELS, keyLabel, type Action } from '../data/keybinds';
import type { Heightmap } from '../world/Heightmap';

export interface HudState {
  hp: number; maxHp: number;
  stamina: number; maxStamina: number;
  mana: number; maxMana: number;
  posture: number; maxPosture: number;
  playerPos: Vector3;
  playerYaw: number;
  cameraYaw: number;
  zone: ZoneDef;
  timeLabel: string;
  lockName: string | null;
  lockPoint: Vector3 | null;
}

interface Bar { el: HTMLElement; fill: HTMLElement; lag: HTMLElement; val: HTMLElement | null }

/** In-game heads-up display. */
export class HUD {
  readonly el: HTMLElement;
  private bars: Record<'hp' | 'st' | 'mp' | 'po', Bar>;
  private compass: HTMLCanvasElement;
  private cctx: CanvasRenderingContext2D;
  private mini: HTMLCanvasElement;
  private mctx: CanvasRenderingContext2D;
  private zoneEl: HTMLElement;
  private clockEl: HTMLElement;
  private banner: HTMLElement;
  private bannerTimer = 0;
  private reticle: HTMLElement;
  private reticleLabel: HTMLElement;
  private postureEl: HTMLElement;
  private hint: HTMLElement;
  private fps: HTMLElement;
  private clickHint: HTMLElement;
  private mapImg: HTMLCanvasElement | null = null;
  private lastZone = '';
  private dpr = Math.min(2, window.devicePixelRatio || 1);
  private hm: Heightmap | null = null;
  showFps = false;

  constructor(root: HTMLElement) {
    const mkBar = (cls: string, thin = false, withVal = true): Bar => {
      const fill = h('div', { class: 'fill' });
      const lag = h('div', { class: 'lag' });
      const val = withVal ? h('span', { class: 'val' }) : null;
      const el = h('div', { class: `bar ${cls}${thin ? ' thin' : ''}` }, lag, fill, val);
      return { el, fill, lag, val };
    };
    this.bars = { hp: mkBar('hp'), st: mkBar('st', true, false), mp: mkBar('mp', true, false), po: mkBar('po', true, false) };
    this.compass = h('canvas');
    this.cctx = this.compass.getContext('2d')!;
    this.mini = h('canvas');
    this.mctx = this.mini.getContext('2d')!;
    this.zoneEl = h('div', { class: 'zone' });
    this.clockEl = h('div', { class: 'clock' });
    this.banner = h('div', { class: 'banner' });
    this.reticleLabel = h('span');
    this.reticle = h('div', { class: 'reticle' }, this.reticleLabel);
    this.postureEl = h('div', { class: 'posture' }, this.bars.po.el);
    this.fps = h('div', { class: 'fps' });
    this.clickHint = h('div', { class: 'click-hint' }, 'Click to look around');

    const slot = (key: string, ult = false, locked = true): HTMLElement =>
      h('div', { class: `slot${ult ? ' ult' : ''}${locked ? ' locked' : ''}`, html: ICONS.lock }, h('span', { class: 'key' }, key));
    const mini = (key: string, icon: string, title: string): HTMLElement =>
      h('div', { class: 'slot mini', title, html: icon }, h('span', { class: 'key' }, key));

    const keys: Action[] = ['forward', 'left', 'back', 'right', 'sprint', 'jump', 'dodge', 'lockOn', 'walk'];
    const keyRows = keys.flatMap((a) => [h('span', {}, ACTION_LABELS[a] ?? a), h('kbd', {}, DEFAULT_KEYBINDS[a].slice(0, 1).map(keyLabel).join(' '))]);
    keyRows.push(h('span', {}, 'Attack'), h('kbd', {}, 'LMB'), h('span', {}, 'Block'), h('kbd', {}, 'RMB'), h('span', {}, 'Zoom'), h('kbd', {}, 'Wheel'));
    this.hint = h('div', { class: 'hint panel hidden' }, h('div', { class: 'keys' }, ...keyRows), h('div', { class: 'close' }, 'Press H to hide or show'));

    this.el = h('div', { id: 'hud', class: 'hidden' },
      h('div', { class: 'compass' }, this.compass),
      h('div', { class: 'minimap' },
        h('div', { class: 'disc' }, this.mini, h('div', { class: 'n' }, 'N')),
        this.zoneEl, this.clockEl,
      ),
      h('div', { class: 'vitals' },
        h('div', { class: 'name' }, 'Castaway', h('span', {}, 'Level 1')),
        this.bars.hp.el, this.bars.st.el, this.bars.mp.el,
      ),
      this.postureEl,
      h('div', { class: 'ability-note' }, 'Choose a god at the Shrine of Five Flames to unlock abilities'),
      h('div', { class: 'abilities' },
        mini('Q', ICONS.dodge, 'Dodge roll'),
        slot('1'), slot('2'), slot('3'), slot('4'), slot('R', true),
        mini('LMB', ICONS.sword, 'Attack'),
      ),
      this.banner, this.reticle, this.hint, this.fps, this.clickHint,
    );
    root.append(this.el);
    this.resizeCanvases();
    window.addEventListener('resize', () => this.resizeCanvases());
  }

  setMap(img: HTMLCanvasElement, hm: Heightmap): void { this.mapImg = img; this.hm = hm; }

  private resizeCanvases(): void {
    const set = (c: HTMLCanvasElement): void => {
      const r = c.getBoundingClientRect();
      c.width = Math.max(1, Math.round((r.width || 176) * this.dpr));
      c.height = Math.max(1, Math.round((r.height || 44) * this.dpr));
    };
    set(this.compass);
    set(this.mini);
  }

  show(): void { this.el.classList.remove('hidden'); this.lastZone = ''; requestAnimationFrame(() => this.resizeCanvases()); }
  hide(): void { this.el.classList.add('hidden'); }
  toggleHint(force?: boolean): void { this.hint.classList.toggle('hidden', force === undefined ? undefined : !force); }
  setClickHint(on: boolean): void { this.clickHint.classList.toggle('show', on); }

  showBanner(zone: ZoneDef): void {
    this.banner.replaceChildren(
      h('div', { class: 'title' }, zone.name),
      h('div', { class: 'line' }),
      h('div', { class: 'subtitle' }, zone.subtitle),
      h('div', { class: 'lv' }, zone.safe ? 'Sanctuary: no fighting here' : zone.levels),
    );
    this.banner.classList.add('show');
    this.bannerTimer = 4.5;
  }

  private setBar(b: Bar, v: number, max: number, label = true): void {
    const pct = `${Math.max(0, Math.min(100, (v / max) * 100))}%`;
    b.fill.style.width = pct;
    b.lag.style.width = pct;
    if (b.val && label) b.val.textContent = `${Math.ceil(v)} / ${max}`;
  }

  update(dt: number, s: HudState, scene: Scene, camera: Camera, engine: Engine): void {
    this.setBar(this.bars.hp, s.hp, s.maxHp);
    this.setBar(this.bars.st, s.stamina, s.maxStamina);
    this.setBar(this.bars.mp, s.mana, s.maxMana);
    this.setBar(this.bars.po, s.posture, s.maxPosture);
    this.postureEl.classList.toggle('show', s.posture > 1);

    if (s.zone.id !== this.lastZone) {
      if (this.lastZone) this.showBanner(s.zone);
      this.lastZone = s.zone.id;
      this.zoneEl.textContent = s.zone.name;
    }
    this.clockEl.textContent = s.timeLabel;
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.banner.classList.remove('show');
    }

    this.drawCompass(s);
    this.drawMinimap(s);

    // lock-on reticle
    if (s.lockPoint) {
      const w = engine.getRenderWidth(), hh = engine.getRenderHeight();
      const p = Vector3.Project(s.lockPoint, Matrix.Identity(), scene.getTransformMatrix(), camera.viewport.toGlobal(w, hh));
      const sx = (p.x / w) * window.innerWidth, sy = (p.y / hh) * window.innerHeight;
      this.reticle.style.left = `${sx}px`;
      this.reticle.style.top = `${sy}px`;
      this.reticle.classList.toggle('show', p.z > 0 && p.z < 1);
      this.reticleLabel.textContent = s.lockName ?? '';
    } else this.reticle.classList.remove('show');

    if (this.showFps) this.fps.textContent = `${engine.getFps().toFixed(0)} fps`;
    else this.fps.textContent = '';
  }

  private drawCompass(s: HudState): void {
    const c = this.cctx, W = this.compass.width, H = this.compass.height, d = this.dpr;
    c.clearRect(0, 0, W, H);
    const grad = c.createLinearGradient(0, 0, W, 0);
    grad.addColorStop(0, 'rgba(20,14,9,0)');
    grad.addColorStop(0.15, 'rgba(20,14,9,0.6)');
    grad.addColorStop(0.85, 'rgba(20,14,9,0.6)');
    grad.addColorStop(1, 'rgba(20,14,9,0)');
    c.fillStyle = grad;
    c.fillRect(0, 8 * d, W, 24 * d);
    c.strokeStyle = 'rgba(217,178,95,0.5)';
    c.lineWidth = 1 * d;
    c.beginPath(); c.moveTo(W * 0.1, 8 * d); c.lineTo(W * 0.9, 8 * d); c.moveTo(W * 0.1, 32 * d); c.lineTo(W * 0.9, 32 * d); c.stroke();
    const fov = Math.PI; // degrees visible across the strip
    const yaw = s.cameraYaw;
    const toX = (bearing: number): number | null => {
      const dlt = Math.atan2(Math.sin(bearing - yaw), Math.cos(bearing - yaw));
      if (Math.abs(dlt) > fov / 2) return null;
      return W / 2 + (dlt / (fov / 2)) * (W / 2) * 0.92;
    };
    const fadeAt = (x: number): number => 1 - Math.pow(Math.abs(x - W / 2) / (W / 2), 3);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (let deg = 0; deg < 360; deg += 15) {
      const b = (deg * Math.PI) / 180;
      const x = toX(b);
      if (x === null) continue;
      c.globalAlpha = fadeAt(x);
      const cardinal = deg % 90 === 0;
      if (cardinal) {
        c.fillStyle = deg === 0 ? '#f0c86a' : '#f6e8c2';
        c.font = `700 ${13 * d}px Cinzel, serif`;
        c.fillText(['N', 'E', 'S', 'W'][deg / 90], x, 20 * d);
      } else {
        c.strokeStyle = 'rgba(246,232,194,0.6)';
        c.beginPath(); c.moveTo(x, (deg % 45 === 0 ? 14 : 17) * d); c.lineTo(x, (deg % 45 === 0 ? 26 : 23) * d); c.stroke();
      }
    }
    // zone markers
    for (const z of SURFACE_ZONES) {
      if (z.id === s.zone.id) continue;
      const b = Math.atan2(z.center[0] - s.playerPos.x, z.center[1] - s.playerPos.z);
      const x = toX(b);
      if (x === null) continue;
      c.globalAlpha = fadeAt(x);
      const agora = z.id === 'agora';
      c.fillStyle = agora ? '#f0c86a' : 'rgba(246,232,194,0.85)';
      c.save(); c.translate(x, 38 * d); c.rotate(Math.PI / 4);
      const sz = (agora ? 4.5 : 3.2) * d;
      c.fillRect(-sz, -sz, sz * 2, sz * 2);
      c.restore();
    }
    if (s.lockPoint) {
      const b = Math.atan2(s.lockPoint.x - s.playerPos.x, s.lockPoint.z - s.playerPos.z);
      const x = toX(b);
      if (x !== null) { c.globalAlpha = 1; c.fillStyle = '#e2784a'; c.beginPath(); c.arc(x, 38 * d, 3.5 * d, 0, Math.PI * 2); c.fill(); }
    }
    c.globalAlpha = 1;
    c.fillStyle = '#f0c86a';
    c.beginPath(); c.moveTo(W / 2, 4 * d); c.lineTo(W / 2 - 5 * d, -1 * d); c.lineTo(W / 2 + 5 * d, -1 * d); c.fill();
  }

  private drawMinimap(s: HudState): void {
    const c = this.mctx, W = this.mini.width, H = this.mini.height;
    c.fillStyle = '#1d4f6c';
    c.fillRect(0, 0, W, H);
    if (this.mapImg && this.hm) {
      const metersAcross = 420;
      const img = this.mapImg;
      const pxPerMeter = img.width / this.hm.size;
      const u = (s.playerPos.x + this.hm.half) * pxPerMeter;
      const v = (this.hm.half - s.playerPos.z) * pxPerMeter;
      const scale = W / (metersAcross * pxPerMeter);
      c.save();
      c.translate(W / 2, H / 2);
      c.rotate(-s.cameraYaw);
      c.scale(scale, scale);
      c.drawImage(img, -u, -v);
      c.restore();
    }
    // player arrow (relative to camera)
    const rel = s.playerYaw - s.cameraYaw;
    c.save();
    c.translate(W / 2, H / 2);
    c.rotate(rel);
    const d = this.dpr;
    c.fillStyle = '#f6e8c2';
    c.strokeStyle = '#3a2a1c';
    c.lineWidth = 1.5 * d;
    c.beginPath(); c.moveTo(0, -8 * d); c.lineTo(5.5 * d, 6 * d); c.lineTo(0, 3 * d); c.lineTo(-5.5 * d, 6 * d); c.closePath();
    c.fill(); c.stroke();
    c.restore();
    // north indicator rotates with the camera
    const n = this.el.querySelector('.minimap .n') as HTMLElement;
    const r = 80;
    n.style.transform = `translate(calc(-50% + ${Math.sin(-s.cameraYaw) * r}px), ${r - Math.cos(-s.cameraYaw) * r}px)`;
    // vignette ring
    const g = c.createRadialGradient(W / 2, H / 2, W * 0.36, W / 2, H / 2, W * 0.5);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(18,12,8,0.55)');
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
  }
}
