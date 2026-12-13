import { h } from './dom';

/** Small stacked notices (joins, loot, quest updates). */
export class Toasts {
  readonly el: HTMLElement;
  constructor(root: HTMLElement) {
    this.el = h('div', { class: 'toasts', 'aria-live': 'polite' });
    root.append(this.el);
  }

  show(text: string, kind: 'info' | 'good' | 'warn' | 'loot' | 'quest' | 'boss' = 'info', ms = 4200, color?: string): void {
    const t = h('div', { class: `toast ${kind}` }, text);
    if (color) t.style.setProperty('--tc', color);
    this.el.append(t);
    while (this.el.children.length > 6) this.el.firstElementChild?.remove();
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 500); }, ms);
  }
}
