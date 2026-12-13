/** Clean stroke SVG icons (rarity borders/colours are applied by the slot). */
const wrap = (d: string): string =>
  `<svg viewBox="0 0 32 32" fill="none" stroke="#f6e8c2" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;

export const ICONS = {
  flame: wrap('<path d="M16 4c4 6 8 10 8 15a8 8 0 0 1-16 0c0-5 4-9 8-15z"/><path d="M16 15c2 2.5 3 4.3 3 6a3 3 0 0 1-6 0c0-1.7 1-3.5 3-6z"/>'),
  lock: wrap('<rect x="8" y="14" width="16" height="12" rx="2"/><path d="M11 14v-3a5 5 0 0 1 10 0v3"/>'),
  sun: wrap('<circle cx="16" cy="16" r="6"/><path d="M16 3v4M16 25v4M3 16h4M25 16h4M6.8 6.8l2.8 2.8M22.4 22.4l2.8 2.8M6.8 25.2l2.8-2.8M22.4 9.6l2.8-2.8"/>'),
  dodge: wrap('<path d="M6 22c4-10 12-14 20-12"/><path d="M21 6l5 4-5 4"/><circle cx="9" cy="24" r="2"/>'),
  sword: wrap('<path d="M22 4l6 0 0 6-14 14-6-6z"/><path d="M8 18l-3 3 6 6 3-3M5 27l-2 2"/>'),
  shield: wrap('<path d="M16 4l10 4v7c0 7-5 11-10 13C11 26 6 22 6 15V8z"/><path d="M16 9v14"/>'),
};
