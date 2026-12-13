import { h } from './dom';
import type { Settings, GameSettings } from '../core/Settings';
import { DEFAULT_KEYBINDS, ACTION_LABELS, keyLabel, type Action } from '../data/keybinds';

/** Base modal with backdrop; Escape closes. */
export class Modal {
  protected back: HTMLElement;
  protected box: HTMLElement;
  onClose: (() => void) | null = null;
  private static stack: Modal[] = [];
  private keyHandler = (e: KeyboardEvent): void => {
    if (e.code !== 'Escape' || Modal.stack[Modal.stack.length - 1] !== this) return;
    e.stopImmediatePropagation();
    this.close();
  };

  constructor(protected root: HTMLElement, title: string) {
    this.box = h('div', { class: 'panel modal interactive', role: 'dialog', 'aria-label': title }, h('h2', {}, title));
    this.back = h('div', { class: 'modal-back' }, this.box);
    this.back.addEventListener('mousedown', (e) => { if (e.target === this.back) this.close(); });
  }

  open(): void {
    this.root.append(this.back);
    Modal.stack.push(this);
    window.addEventListener('keydown', this.keyHandler, true);
    (this.box.querySelector('button') as HTMLButtonElement | null)?.focus({ preventScroll: true });
  }

  close(): void {
    if (!this.back.isConnected) return;
    this.back.remove();
    Modal.stack = Modal.stack.filter((m) => m !== this);
    window.removeEventListener('keydown', this.keyHandler, true);
    this.onClose?.();
  }

  get isOpen(): boolean { return this.back.isConnected; }
  static get anyOpen(): boolean { return Modal.stack.length > 0; }
}

export class SettingsModal extends Modal {
  private body: HTMLElement;
  private tab: 'graphics' | 'audio' | 'controls' = 'graphics';
  private tabBtns: HTMLButtonElement[] = [];

  constructor(root: HTMLElement, private settings: Settings, private detected: () => string) {
    super(root, 'Settings');
    const tabs = h('div', { class: 'tabs', role: 'tablist' });
    for (const [id, label] of [['graphics', 'Graphics'], ['audio', 'Audio'], ['controls', 'Controls']] as const) {
      const b = h('button', { type: 'button', role: 'tab', onclick: () => { this.tab = id; this.render(); } }, label);
      b.dataset.id = id;
      this.tabBtns.push(b);
      tabs.append(b);
    }
    this.body = h('div');
    this.box.append(tabs, this.body, h('div', { class: 'modal-actions' }, h('button', { class: 'btn', type: 'button', onclick: () => this.close() }, 'Done')));
  }

  open(): void { this.render(); super.open(); }

  private seg<K extends keyof GameSettings>(key: K, options: [GameSettings[K], string][]): HTMLElement {
    const wrap = h('div', { class: 'seg' });
    for (const [v, label] of options) {
      const b = h('button', { type: 'button', 'aria-pressed': String(this.settings.data[key] === v), onclick: () => { this.settings.set(key, v); this.render(); } }, label);
      wrap.append(b);
    }
    return wrap;
  }

  private slider(key: 'masterVolume' | 'musicVolume' | 'sfxVolume' | 'ambientVolume' | 'sensitivity' | 'fov', min: number, max: number, step: number): HTMLElement {
    const i = h('input', { type: 'range', min, max, step, value: String(this.settings.data[key]) }) as HTMLInputElement;
    i.addEventListener('input', () => this.settings.set(key, Number(i.value)));
    return i;
  }

  private check(key: 'invertY' | 'showFps'): HTMLElement {
    const i = h('input', { type: 'checkbox' }) as HTMLInputElement;
    i.checked = this.settings.data[key];
    i.addEventListener('change', () => this.settings.set(key, i.checked));
    return i;
  }

  private row(label: string, ctrl: HTMLElement, note?: string): HTMLElement {
    return h('div', { class: 'row' }, h('label', {}, label, note ? h('small', {}, note) : null), ctrl);
  }

  private render(): void {
    for (const b of this.tabBtns) b.setAttribute('aria-selected', String(b.dataset.id === this.tab));
    const s = this.settings.data;
    let content: HTMLElement[] = [];
    if (this.tab === 'graphics') {
      content = [
        this.row('Quality', this.seg('graphics', [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']]),
          s.graphics === 'auto' ? `Auto picked ${this.detected()} for this device` : 'Low suits older laptops'),
        this.row('Field of view', this.slider('fov', 50, 85, 1)),
        this.row('Show frame rate', this.check('showFps')),
      ];
    } else if (this.tab === 'audio') {
      content = [
        this.row('Master volume', this.slider('masterVolume', 0, 1, 0.01)),
        this.row('Music', this.slider('musicVolume', 0, 1, 0.01)),
        this.row('Effects', this.slider('sfxVolume', 0, 1, 0.01)),
        this.row('Ambience', this.slider('ambientVolume', 0, 1, 0.01)),
      ];
    } else {
      const actions: Action[] = ['forward', 'back', 'left', 'right', 'jump', 'sprint', 'walk', 'dodge', 'lockOn', 'interact', 'ability1', 'ability2', 'ability3', 'ability4', 'ultimate', 'inventory', 'skillTree', 'loadout', 'map', 'questLog', 'bossTracker', 'pet', 'help'];
      const keys = h('div', { class: 'keys' });
      keys.append(h('span', {}, 'Attack'), h('kbd', {}, 'LMB'), h('span', {}, 'Block, tap to parry'), h('kbd', {}, 'RMB'), h('span', {}, 'Lock on'), h('kbd', {}, 'MMB'));
      for (const a of actions) keys.append(h('span', {}, ACTION_LABELS[a] ?? a), h('kbd', {}, DEFAULT_KEYBINDS[a].slice(0, 1).map(keyLabel).join(' ')));
      content = [
        this.row('Mouse sensitivity', this.slider('sensitivity', 0.3, 2.5, 0.05)),
        this.row('Invert vertical look', this.check('invertY')),
        h('div', { style: 'margin-top:18px' }, keys),
        h('p', { style: 'font-size:12px;color:rgba(244,238,227,.55);margin-top:14px' }, 'Key rebinding arrives with the settings update. Some keys open screens that unlock in later milestones.'),
      ];
    }
    this.body.replaceChildren(...content);
  }
}

export class PauseModal extends Modal {
  constructor(root: HTMLElement, actions: { resume(): void; settings(): void; controls(): void; quit(): void }) {
    super(root, 'Paused');
    const b = (label: string, fn: () => void): HTMLElement => h('button', { class: 'btn', type: 'button', onclick: fn }, label);
    this.box.style.width = 'min(400px, 92vw)';
    this.box.append(h('div', { class: 'pause-list' },
      b('Resume', () => { this.close(); }),
      b('Settings', actions.settings),
      b('Controls', actions.controls),
      b('Return to title', actions.quit),
    ));
    this.onClose = actions.resume;
  }
}

export class CreditsModal extends Modal {
  constructor(root: HTMLElement) {
    super(root, 'About the island');
    this.box.classList.add('credits');
    this.box.append(
      h('p', {}, 'Ithera is a shared island built for a small band of friends. Long ago the Pentarchy, five gods of war, the hunt, knowledge, oaths and the stars, sealed the Titan Kronaxis beneath its heart. Their five flames are failing.'),
      h('p', {}, 'This build lays the foundation: the island, the Agora, Shipwreck Shore and the shrine where you will choose your god. Accounts, combat, classes and the rest arrive milestone by milestone.'),
      h('p', {}, 'Built with Babylon.js and Havok physics. Type set in Cinzel and Inter (SIL Open Font License). Every model, texture and sound in this build is generated in code.'),
      h('div', { class: 'modal-actions' }, h('button', { class: 'btn', type: 'button', onclick: () => this.close() }, 'Close')),
    );
  }
}
