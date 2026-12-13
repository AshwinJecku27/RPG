import { h } from './dom';

export interface MenuActions {
  onPlay(): void;
  onSettings(): void;
  onCredits(): void;
  onClick(): void;
}

/** Title screen: the logo set like a temple lintel over the orbiting island. */
export class MainMenu {
  readonly el: HTMLElement;
  private playBtn: HTMLButtonElement;
  private status = h('div', { class: 'menu-status', role: 'status' });

  constructor(root: HTMLElement, actions: MenuActions) {
    const btn = (label: string, fn: () => void): HTMLButtonElement =>
      h('button', { class: 'interactive', type: 'button', onclick: () => { actions.onClick(); fn(); } }, label);
    this.playBtn = btn('Enter the Isle', actions.onPlay);
    this.el = h('div', { id: 'menu', class: 'hidden' },
      h('div', { class: 'logo' },
        h('span', { class: 'word' }, 'ITHERA'),
        h('div', { class: 'rule' }),
        h('div', { class: 'sub' }, 'Isle of the Sealed Titan'),
      ),
      h('ul', { class: 'menu-list' },
        h('li', {}, this.playBtn),
        h('li', {}, btn('Settings', actions.onSettings)),
        h('li', {}, btn('About the island', actions.onCredits)),
      ),
      h('p', { class: 'menu-foot' }, 'Five gods sealed a Titan beneath this island. Their flames are going out. Wash ashore, find your friends, and relight them together.'),
      this.status,
      h('div', { class: 'menu-version' }, 'Version 1.0'),
    );
    root.append(this.el);
  }

  show(): void {
    this.el.classList.remove('hidden');
    setTimeout(() => this.playBtn.focus({ preventScroll: true }), 300);
  }
  hide(): void { this.el.classList.add('hidden'); }
  setStatus(text: string): void { this.status.textContent = text; }
  setPlayLabel(text: string): void { this.playBtn.textContent = text; }
}
