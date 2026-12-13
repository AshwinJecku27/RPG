import { Matrix, Vector3, type Camera, type Engine, type Scene } from '@babylonjs/core';
import { h } from './dom';

export type PlateKind = 'player' | 'party' | 'hostile' | 'enemy' | 'elite' | 'npc' | 'pet' | 'object';

interface Plate {
  el: HTMLElement;
  name: HTMLElement;
  sub: HTMLElement;
  hp: HTMLElement | null;
  fill: HTMLElement | null;
  pos: Vector3;
  visible: boolean;
  range: number;
}

interface Floater { el: HTMLElement; pos: Vector3; t: number; life: number; vx: number }

const tmp = new Vector3();

/**
 * World-anchored DOM labels: nameplates with HP bars, floating damage numbers, interaction prompts.
 * Everything is projected once per frame from world space.
 */
export class Overlay {
  readonly el: HTMLElement;
  private plates = new Map<string, Plate>();
  private floaters: Floater[] = [];
  private prompt: HTMLElement;
  private promptKey: HTMLElement;
  private promptText: HTMLElement;
  private promptPos: Vector3 | null = null;
  private viewProj = Matrix.Identity();
  private w = 1;
  private hgt = 1;

  constructor(root: HTMLElement, private scene: Scene, private camera: Camera, private engine: Engine) {
    this.promptKey = h('kbd', {}, 'E');
    this.promptText = h('span');
    this.prompt = h('div', { class: 'prompt' }, this.promptKey, this.promptText);
    this.el = h('div', { class: 'overlay' }, this.prompt);
    root.prepend(this.el);
  }

  add(key: string, name: string, kind: PlateKind, opts: { sub?: string; hp?: boolean; range?: number } = {}): void {
    this.remove(key);
    const nm = h('div', { class: 'pn' }, name);
    const sub = h('div', { class: 'ps' }, opts.sub ?? '');
    let hp: HTMLElement | null = null, fill: HTMLElement | null = null;
    if (opts.hp) { fill = h('i'); hp = h('div', { class: 'phb' }, fill); }
    const el = h('div', { class: `plate ${kind}` }, sub, nm, hp);
    this.el.append(el);
    this.plates.set(key, { el, name: nm, sub, hp, fill, pos: new Vector3(), visible: false, range: opts.range ?? 60 });
  }

  has(key: string): boolean { return this.plates.has(key); }

  set(key: string, pos: Vector3, visible: boolean, hpFrac?: number): void {
    const p = this.plates.get(key);
    if (!p) return;
    p.pos.copyFrom(pos);
    p.visible = visible;
    if (p.fill && hpFrac !== undefined) p.fill.style.width = `${Math.max(0, Math.min(1, hpFrac)) * 100}%`;
  }

  rename(key: string, name: string, sub?: string, kind?: PlateKind): void {
    const p = this.plates.get(key);
    if (!p) return;
    if (p.name.textContent !== name) p.name.textContent = name;
    if (sub !== undefined && p.sub.textContent !== sub) p.sub.textContent = sub;
    if (kind) p.el.className = `plate ${kind}`;
  }

  remove(key: string): void {
    const p = this.plates.get(key);
    if (p) { p.el.remove(); this.plates.delete(key); }
  }

  /** Floating combat text. */
  number(pos: Vector3, text: string, style: 'dmg' | 'crit' | 'heal' | 'taken' | 'xp' | 'info' | 'parry' | 'block' = 'dmg'): void {
    if (this.floaters.length > 60) this.floaters.shift()?.el.remove();
    const el = h('div', { class: `float ${style}` }, text);
    this.el.append(el);
    this.floaters.push({ el, pos: pos.clone(), t: 0, life: style === 'crit' ? 1.25 : 1.0, vx: (Math.random() - 0.5) * 40 });
  }

  setPrompt(text: string | null, pos?: Vector3, key = 'E'): void {
    if (!text) { this.promptPos = null; this.prompt.classList.remove('show'); return; }
    if (this.promptText.textContent !== text) this.promptText.textContent = text;
    if (this.promptKey.textContent !== key) this.promptKey.textContent = key;
    this.promptPos = pos ?? null;
    this.prompt.classList.add('show');
  }

  private project(pos: Vector3): { x: number; y: number; ok: boolean; z: number } {
    Vector3.ProjectToRef(pos, Matrix.IdentityReadOnly, this.viewProj, this.camera.viewport.toGlobal(this.w, this.hgt), tmp);
    return { x: tmp.x, y: tmp.y, z: tmp.z, ok: tmp.z > 0 && tmp.z < 1 };
  }

  update(dt: number): void {
    this.w = this.engine.getRenderWidth();
    this.hgt = this.engine.getRenderHeight();
    const sx = this.el.clientWidth / this.w, sy = this.el.clientHeight / this.hgt;
    this.viewProj.copyFrom(this.scene.getTransformMatrix());
    const cam = this.camera.globalPosition;
    for (const p of this.plates.values()) {
      if (!p.visible || Vector3.Distance(cam, p.pos) > p.range) { if (p.el.style.display !== 'none') p.el.style.display = 'none'; continue; }
      const s = this.project(p.pos);
      if (!s.ok) { p.el.style.display = 'none'; continue; }
      p.el.style.display = '';
      p.el.style.transform = `translate(${(s.x * sx).toFixed(1)}px, ${(s.y * sy).toFixed(1)}px) translate(-50%, -100%)`;
    }
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.t += dt;
      if (f.t > f.life) { f.el.remove(); this.floaters.splice(i, 1); continue; }
      const s = this.project(f.pos);
      if (!s.ok) { f.el.style.opacity = '0'; continue; }
      const k = f.t / f.life;
      f.el.style.opacity = String(k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3);
      f.el.style.transform = `translate(${(s.x * sx + f.vx * k).toFixed(1)}px, ${(s.y * sy - 30 - 50 * k).toFixed(1)}px) translate(-50%, -50%) scale(${(1 + Math.max(0, 0.25 - f.t) * 2).toFixed(2)})`;
    }
    if (this.promptPos) {
      const s = this.project(this.promptPos);
      this.prompt.style.transform = s.ok ? `translate(${(s.x * sx).toFixed(1)}px, ${(s.y * sy).toFixed(1)}px) translate(-50%, -50%)` : 'translate(50vw, 70vh) translate(-50%, -50%)';
    } else if (this.prompt.classList.contains('show')) {
      this.prompt.style.transform = 'translate(50vw, 66vh) translate(-50%, -50%)';
    }
  }

  clear(): void {
    for (const k of [...this.plates.keys()]) this.remove(k);
    for (const f of this.floaters) f.el.remove();
    this.floaters = [];
  }
}
