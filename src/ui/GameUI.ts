import { WORLD } from '../data/world';
import { h } from './dom';
import { icon } from './icons';
import type { Game } from '../core/Game';
import { ABILITIES } from '../data/abilities';
import { PATHS, MINOR_NODES } from '../data/paths';
import { CLASSES } from '../data/classes';
import { WEAPON_TYPES } from '../data/weapons';
import { itemDef } from '../data/items';
import { RECIPES, JEWELER, type Station } from '../data/recipes';
import { SHOPS, MAP_PRICE, SECRETS } from '../data/secrets';
import { QUESTS, type QuestStep } from '../data/quests';
import { BOSS_LIST, type BossDef } from '../data/bosses';
import { LOOT } from '../data/loot';
import { SHRINES } from '../data/shrines';
import { PETS } from '../data/pets';
import { SURFACE_ZONES, zoneLevel } from '../data/zones';
import { STAT_IDS, EQUIP_SLOTS, type AbilityDef, type ClassId, type EquipSlot, type ItemInstance, type StatId } from '../data/types';
import { describeItem, rarityColor, rollItem, cap, BAG_SIZE, BANK_SIZE } from '../items/Inventory';
import { MAX_LEVEL } from '../data/xpCurve';

export type PanelId = 'inventory' | 'character' | 'skills' | 'loadout' | 'map' | 'quests' | 'bosses' | 'craft' | 'shop' | 'bank' | 'stable' | 'travel' | 'cartographer' | 'social' | 'arena';

const STAT_LABEL: Record<StatId, [string, string]> = {
  vigor: ['Vigor', 'Max health'], might: ['Might', 'Melee and physical damage'], arcana: ['Arcana', 'Magic damage, max mana'],
  finesse: ['Finesse', 'Ranged damage, crit, attack speed'], fortitude: ['Fortitude', 'Armor, posture, block'], spirit: ['Spirit', 'Mana regen, healing, cooldowns'],
};
const SLOT_LABEL: Record<EquipSlot, string> = { helmet: 'Helmet', chest: 'Chest', legs: 'Legs', weapon: 'Weapon', offhand: 'Offhand', trinket1: 'Trinket', trinket2: 'Trinket' };
const SLOT_ICON: Record<EquipSlot, string> = { helmet: 'helmet', chest: 'chest', legs: 'legs', weapon: 'sword', offhand: 'shield', trinket1: 'ring', trinket2: 'ring' };
const KEYS: Record<string, PanelId> = { KeyI: 'inventory', KeyC: 'character', KeyK: 'skills', KeyL: 'loadout', KeyM: 'map', KeyJ: 'quests', KeyB: 'bosses', KeyP: 'social', KeyN: 'stable' };
const TITLES: Record<PanelId, string> = {
  inventory: 'Inventory', character: 'Character', skills: 'Skill tree', loadout: 'Loadout', map: 'Map of Ithera', quests: 'Quest log', bosses: 'Boss tracker',
  craft: 'Crafting', shop: 'Shop', bank: 'Bank', stable: 'Companions', travel: 'Fast travel', cartographer: 'Cartographer', social: 'Players and party', arena: 'Arena',
};
const fmt = (n: number): string => (n >= 10000 ? `${(n / 1000).toFixed(n >= 100000 ? 0 : 1)}k` : `${Math.round(n)}`);
const rgb = (c: [number, number, number]): string => `rgb(${c.map((v) => Math.round(Math.min(1, v) * 255)).join(',')})`;
const mmss = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export interface DialogueOpt { text: string; enabled: boolean; pick: () => void }

/** Every in-game DOM panel: inventory, character, skill tree, loadout, map, quests, bosses, crafting, shops, bank, pets, social. */
export class GameUI {
  private back: HTMLElement;
  private panel: HTMLElement;
  private head: HTMLElement;
  private body: HTMLElement;
  private tip: HTMLElement;
  private dlg: HTMLElement;
  private banner: HTMLElement;
  private deathEl: HTMLElement;
  private vig: HTMLElement;
  private promptEl: HTMLElement | null = null;
  private menuEl: HTMLElement | null = null;
  current: PanelId | null = null;
  private arg: string | null = null;
  private tab = '';
  private dialogueOpen = false;
  private dlgOpts: DialogueOpt[] = [];
  private loadoutPick: { kind: 'active' | 'ultimate' | 'passive'; idx: number } | null = null;
  private jewelSel: string | null = null;
  private potionCd = 0;
  private refreshT = 0;

  constructor(private game: Game, root: HTMLElement, private mapImg: HTMLCanvasElement) {
    this.head = h('div', { class: 'gp-head' });
    this.body = h('div', { class: 'gp-body' });
    this.panel = h('div', { class: 'panel gpanel interactive', role: 'dialog' }, this.head, this.body);
    this.back = h('div', { class: 'gp-back' }, this.panel);
    this.back.addEventListener('mousedown', (e) => { if (e.target === this.back) this.close(); });
    this.tip = h('div', { class: 'gtip' });
    this.dlg = h('div', { class: 'dlg panel interactive' });
    this.banner = h('div', { class: 'gbanner' });
    game.hud.bannerBlocked = () => this.banner.classList.contains('show');
    this.deathEl = h('div', { class: 'death interactive' });
    this.vig = h('div', { class: 'damage-vignette' });
    root.append(this.vig, this.banner, this.dlg, this.deathEl, this.tip);
    this.dlg.style.display = 'none';
    this.deathEl.style.display = 'none';
    this.root = root;
    window.addEventListener('mousemove', (e) => {
      if (this.tip.style.display === 'block') {
        const x = Math.min(e.clientX + 16, innerWidth - this.tip.offsetWidth - 8);
        const y = Math.min(e.clientY + 14, innerHeight - this.tip.offsetHeight - 8);
        this.tip.style.left = `${x}px`; this.tip.style.top = `${y}px`;
      }
    });
    window.addEventListener('mousedown', () => this.closeMenu(), true);
  }
  private root: HTMLElement;

  get anyOpen(): boolean { return !!this.current || this.dialogueOpen || !!this.promptEl; }

  // ================================================================== open / close
  open(id: string, arg: string | null = null): void {
    const pid = id as PanelId;
    if (!TITLES[pid]) return;
    if (this.current === pid && this.arg === arg) { this.close(); return; }
    this.current = pid;
    this.arg = arg;
    this.tab = '';
    this.jewelSel = null;
    this.loadoutPick = null;
    if (!this.back.isConnected) this.root.append(this.back);
    this.panel.className = `panel gpanel interactive gp-${pid}`;
    this.render();
    this.game.panelOpened();
    this.game.audio.click();
  }

  close(): void {
    if (!this.current) return;
    this.current = null;
    this.back.remove();
    this.hideTip();
    this.closeMenu();
    this.game.panelClosed();
  }

  refresh(): void { if (this.current) this.refreshT = 0.05; }

  handleKey(e: KeyboardEvent): boolean {
    if (this.promptEl) { if (e.code === 'Escape') { this.promptEl.querySelector<HTMLButtonElement>('.no')?.click(); return true; } return false; }
    if (this.dialogueOpen) {
      if (e.code === 'Escape') { this.closeDialogue(); return true; }
      const n = Number(e.key);
      if (n >= 1 && n <= this.dlgOpts.length) { const o = this.dlgOpts[n - 1]; if (o.enabled) o.pick(); return true; }
      return true;
    }
    if (e.code === 'Escape' && this.current) { this.close(); return true; }
    if (e.code === 'KeyG' && !this.current && this.game.player.alive) { this.game.pets.toggleMount(); return true; }
    const p = KEYS[e.code];
    if (p && !e.repeat && this.game.player.alive) {
      if (p === 'map' && this.current === 'travel') { this.close(); return true; }
      this.open(p);
      return true;
    }
    return false;
  }

  private render(): void {
    const id = this.current;
    if (!id) return;
    this.hideTip();
    const close = h('button', { class: 'gp-x', type: 'button', 'aria-label': 'Close', onclick: () => this.close() }, '×');
    let title = TITLES[id];
    if (id === 'craft') title = this.arg === 'jeweler' ? 'Jeweler’s bench' : `${cap(this.arg ?? 'Crafting')}`;
    if (id === 'shop' && this.arg) title = SHOPS[this.arg]?.name ?? 'Shop';
    this.head.replaceChildren(h('h2', {}, title), close);
    const b = this.body;
    b.replaceChildren();
    switch (id) {
      case 'inventory': this.renderInventory(b); break;
      case 'character': this.renderCharacter(b); break;
      case 'skills': this.renderSkills(b); break;
      case 'loadout': this.renderLoadout(b); break;
      case 'map': case 'travel': this.renderMap(b, id === 'travel'); break;
      case 'quests': this.renderQuests(b); break;
      case 'bosses': this.renderBosses(b); break;
      case 'craft': if (this.arg === 'jeweler') this.renderJeweler(b); else this.renderCraft(b, (this.arg ?? 'forge') as Station); break;
      case 'shop': this.renderShop(b, this.arg ?? 'melia'); break;
      case 'bank': this.renderBank(b); break;
      case 'stable': this.renderStable(b); break;
      case 'cartographer': this.renderCartographer(b); break;
      case 'social': case 'arena': this.renderSocial(b); break;
    }
  }

  private tabs(list: [string, string][], def: string): string {
    if (!this.tab || !list.some(([k]) => k === this.tab)) this.tab = def;
    const bar = h('div', { class: 'tabs', role: 'tablist' });
    for (const [k, label] of list) bar.append(h('button', { type: 'button', role: 'tab', 'aria-selected': String(this.tab === k), onclick: () => { this.tab = k; this.render(); } }, label));
    this.body.append(bar);
    return this.tab;
  }

  // ================================================================== tooltips & menus
  private showTip(html: HTMLElement): void { this.tip.replaceChildren(html); this.tip.style.display = 'block'; }
  private hideTip(): void { this.tip.style.display = 'none'; }
  private hover(el: HTMLElement, make: () => HTMLElement): void {
    el.addEventListener('mouseenter', () => this.showTip(make()));
    el.addEventListener('mouseleave', () => this.hideTip());
  }
  private itemTip(it: ItemInstance): HTMLElement {
    const d = describeItem(it);
    const cmp = d.def?.slot ? this.compareLine(it) : null;
    return h('div', {}, h('div', { class: 'tt-name', style: `color:${d.color}` }, d.name), ...d.lines.map((l, i) => h('div', { class: i === 0 ? 'tt-sub' : 'tt-line' }, l)), cmp);
  }
  private abilityTip(a: AbilityDef, locked?: string): HTMLElement {
    const meta: string[] = [];
    if (a.kind !== 'passive') { if (a.mana) meta.push(`${a.mana} mana`); if (a.cooldown) meta.push(`${a.cooldown}s cooldown`); }
    return h('div', {},
      h('div', { class: 'tt-name', style: `color:${rgb(a.color)}` }, a.name),
      h('div', { class: 'tt-sub' }, `${cap(a.kind)}${a.source ? ` · ${cap(a.source)}` : ''}${meta.length ? ` · ${meta.join(' · ')}` : ''}`),
      h('div', { class: 'tt-line' }, a.desc),
      locked ? h('div', { class: 'tt-lock' }, locked) : null);
  }
  private compareLine(it: ItemInstance): HTMLElement | null {
    const def = itemDef(it.def)!;
    const slot: EquipSlot = def.slot === 'trinket' ? 'trinket1' : (def.slot as EquipSlot);
    const cur = this.game.cs.inv.equipped(slot);
    if (!cur || cur.uid === it.uid) return null;
    const parts: string[] = [];
    for (const k of ['damage', 'armor']) {
      const a = it.stats[k] ?? 0, b2 = cur.stats[k] ?? 0;
      if (a || b2) parts.push(`${cap(k)} ${a - b2 >= 0 ? '+' : ''}${a - b2}`);
    }
    return parts.length ? h('div', { class: 'tt-cmp' }, `vs equipped: ${parts.join(', ')}`) : null;
  }

  private menu(x: number, y: number, items: [string, (() => void) | null][]): void {
    this.closeMenu();
    const m = h('div', { class: 'gmenu panel interactive' });
    for (const [label, fn] of items) {
      const b = h('button', { type: 'button', disabled: !fn }, label);
      b.addEventListener('mousedown', (e) => { e.stopPropagation(); });
      b.addEventListener('click', () => { this.closeMenu(); fn?.(); });
      m.append(b);
    }
    m.style.left = `${Math.min(x, innerWidth - 200)}px`;
    m.style.top = `${Math.min(y, innerHeight - items.length * 34 - 16)}px`;
    this.root.append(m);
    this.menuEl = m;
  }
  private closeMenu(): void { this.menuEl?.remove(); this.menuEl = null; }

  private itemCell(it: ItemInstance | null, onClick?: (it: ItemInstance, e: MouseEvent) => void, onRight?: (it: ItemInstance, e: MouseEvent) => void, placeholder?: string): HTMLElement {
    if (!it) return h('div', { class: 'icell empty' }, placeholder ? h('span', { class: 'ph', html: icon(placeholder, 'rgba(244,238,227,0.18)') }) : null);
    const def = itemDef(it.def);
    const col = rarityColor(it.rarity);
    const el = h('div', { class: `icell r-${it.rarity}`, style: `--rc:${col}` }, h('span', { class: 'ic', html: icon(def?.icon, col) }), it.qty > 1 ? h('span', { class: 'q' }, `${it.qty}`) : null, it.sockets.some((s) => s) ? h('span', { class: 'gem-dot' }) : null);
    this.hover(el, () => this.itemTip(it));
    if (onClick) el.addEventListener('click', (e) => { this.hideTip(); onClick(it, e); });
    el.addEventListener('contextmenu', (e) => { e.preventDefault(); this.hideTip(); onRight?.(it, e); });
    return el;
  }

  // ================================================================== inventory
  private renderInventory(b: HTMLElement): void {
    const g = this.game, inv = g.cs.inv, s = g.save;
    const eq = h('div', { class: 'equip' });
    for (const slot of EQUIP_SLOTS) {
      const it = inv.equipped(slot) ?? null;
      const cell = this.itemCell(it, () => { const err = inv.unequip(slot); if (err) g.toasts.show(err, 'warn'); this.afterGear(); }, undefined, SLOT_ICON[slot]);
      eq.append(h('div', { class: 'eslot' }, cell, h('span', {}, SLOT_LABEL[slot])));
      void it;
    }
    const cs = g.cs;
    const summary = h('div', { class: 'inv-sum' },
      h('div', {}, h('b', {}, 'Power '), fmt(cs.power)), h('div', {}, h('b', {}, 'Armor '), fmt(cs.armor)),
      h('div', {}, h('b', {}, 'Health '), fmt(cs.maxHp)), h('div', { class: 'gold' }, h('span', { html: icon('coin', '#e8c97f') }), `${fmt(s.gold)} gold`),
      h('div', {}, h('b', {}, 'Glory '), `${s.glory}`));
    const bag = inv.bag().sort((a, c) => (itemDef(a.def)?.kind ?? '').localeCompare(itemDef(c.def)?.kind ?? '') || a.def.localeCompare(c.def));
    const grid = h('div', { class: 'igrid' });
    for (let i = 0; i < BAG_SIZE; i++) {
      const it = bag[i] ?? null;
      grid.append(this.itemCell(it, (x) => this.primaryUse(x), (x, e) => this.itemMenu(x, e)));
    }
    const hb = h('div', { class: 'hotbar-edit' }, h('span', {}, 'Hotbar (5, 6):'), ...[0, 1].map((i) => {
      const id = s.data.hotbar[i];
      const d = id ? itemDef(id) : null;
      return h('button', { type: 'button', class: 'hbtn', title: d ? d.name : 'Empty', onclick: () => { s.data.hotbar[i] = null; this.render(); } },
        h('span', { html: icon(d?.icon ?? 'potion', d ? rarityColor(d.rarity) : 'rgba(255,255,255,0.2)') }), d ? `${d.name} ×${g.cs.inv.count(d.id)}` : 'Empty');
    }));
    b.append(h('div', { class: 'inv-wrap' }, h('div', { class: 'inv-left' }, eq, summary), h('div', { class: 'inv-right' }, h('div', { class: 'gnote' }, `Bag ${bag.length}/${BAG_SIZE} · click to equip or use · right-click for more`), grid, hb)));
  }

  private afterGear(): void {
    this.game.cs.recompute();
    this.game.player.applyState();
    this.game.refreshLook();
    this.game.sync?.forceFull();
    this.render();
  }

  private primaryUse(it: ItemInstance): void {
    const def = itemDef(it.def);
    if (!def) return;
    const g = this.game;
    if (def.slot) {
      const c = g.save.cls ? CLASSES[g.save.cls] : null;
      const err = g.cs.inv.equip(it.uid, g.save.cls, g.save.level, c?.weapons ?? []);
      if (err) g.toasts.show(err, 'warn'); else g.audio.click();
      this.afterGear();
      return;
    }
    if (def.kind === 'consumable' || def.kind === 'scroll') { this.useItemById(def.id); this.render(); return; }
    if (def.kind === 'bait') g.toasts.show('Weaken a wild animal below 30% health and press E near it to tame it.', 'info');
    else if (def.kind === 'gem') g.toasts.show('Socket gems at Iskander’s jeweler’s bench in the Agora.', 'info');
  }

  private itemMenu(it: ItemInstance, e: MouseEvent): void {
    const def = itemDef(it.def);
    if (!def) return;
    const g = this.game, s = g.save;
    const items: [string, (() => void) | null][] = [];
    if (def.slot) items.push(['Equip', () => this.primaryUse(it)]);
    if (def.kind === 'consumable' || def.kind === 'scroll') items.push(['Use', () => this.primaryUse(it)]);
    if (def.kind === 'consumable') {
      items.push(['Put on hotbar slot 5', () => { s.data.hotbar[0] = def.id; this.render(); }]);
      items.push(['Put on hotbar slot 6', () => { s.data.hotbar[1] = def.id; this.render(); }]);
    }
    if (def.value && def.kind !== 'key' && it.rarity !== 'mythic') items.push([`Sell (${Math.max(1, Math.round(def.value * 0.4)) * it.qty} gold)`, this.nearShop() ? () => this.sell(it) : null]);
    if (def.kind !== 'key') items.push(['Destroy', () => this.prompt(`Destroy ${def.name}${it.qty > 1 ? ` ×${it.qty}` : ''}?`, 'Destroy', 'Keep', (ok) => { if (ok) { g.cs.inv.removeUid(it.uid); this.render(); } })]);
    this.menu(e.clientX, e.clientY, items);
  }

  private nearShop(): boolean {
    const p = this.game.player.position;
    return Math.hypot(p.x, p.z) < 160 && p.y > -60;
  }

  private sell(it: ItemInstance): void {
    const def = itemDef(it.def);
    if (!def) return;
    const v = Math.max(1, Math.round(def.value * 0.4)) * it.qty;
    this.game.cs.inv.removeUid(it.uid);
    this.game.save.gold += v;
    this.game.toasts.show(`Sold ${def.name} for ${v} gold`, 'loot', 2000);
    this.game.audio.pickup();
    this.render();
  }

  /** consumables, scrolls */
  useItemById(id: string): void {
    const g = this.game;
    const def = itemDef(id);
    if (!def || g.cs.inv.count(id) <= 0) { if (def) g.toasts.show(`No ${def.name} left`, 'warn', 1500); return; }
    const u = def.use ?? {};
    if (u.teachUnlock) {
      if (g.save.unlocks.some((x) => x.id === u.teachUnlock)) { g.toasts.show('You already know this.', 'info'); return; }
      g.cs.inv.take(id, 1);
      g.story.unlock(u.teachUnlock, 'scroll');
      return;
    }
    if (u.teachRecipe) {
      if (g.save.data.recipes.includes(u.teachRecipe)) { g.toasts.show('You already know this recipe.', 'info'); return; }
      g.cs.inv.take(id, 1);
      g.save.data.recipes.push(u.teachRecipe);
      g.toasts.show(`Recipe learned: ${itemDef(RECIPES.find((r) => r.id === u.teachRecipe)?.out ?? '')?.name ?? u.teachRecipe}`, 'good');
      return;
    }
    if (def.kind !== 'consumable' || !g.player.alive) return;
    if (u.heal && this.potionCd > 0) { g.toasts.show(`Draught ready in ${Math.ceil(this.potionCd)} s`, 'info', 1000); return; }
    g.cs.inv.take(id, 1);
    g.player.useConsumable(u.heal ?? 0, u.mana ?? 0, u.stamina ?? 0);
    if (u.buff) g.player.statuses.apply(u.buff, u.duration ?? 8, u.buff === 'regen' ? 0.03 : 20, g.cs.power);
    if (u.heal) this.potionCd = 6;
    g.audio.pickup();
  }

  hotbarView(): { icon: string; qty: number; color: string }[] {
    return this.game.save.data.hotbar.map((id) => {
      const d = id ? itemDef(id) : null;
      return { icon: d?.icon ?? 'potion', qty: d ? this.game.cs.inv.count(d.id) : 0, color: d ? rarityColor(d.rarity) : 'rgba(255,255,255,0.25)' };
    });
  }

  // ================================================================== character
  private renderCharacter(b: HTMLElement): void {
    const g = this.game, cs = g.cs, s = g.save;
    const free = cs.pointsFree();
    const cls = s.cls ? CLASSES[s.cls] : null;
    const head = h('div', { class: 'char-head' },
      h('div', { class: 'char-name' }, s.name, h('span', {}, (s.flags.title as string) ? ` ${s.flags.title as string}` : '')),
      h('div', { class: 'char-sub' }, `Level ${s.level} ${cls ? cls.name : 'Castaway'}${s.path ? ` · ${PATHS[s.path]?.name ?? ''}` : ''}${cls ? ` · chosen of ${cls.godName}` : ''}`),
      h('div', { class: 'xpline' }, h('div', { class: 'fill', style: `width:${s.level >= MAX_LEVEL ? 100 : (s.xp / cs.xpNeeded()) * 100}%` }), h('span', {}, s.level >= MAX_LEVEL ? 'Max level' : `${fmt(s.xp)} / ${fmt(cs.xpNeeded())} XP`)));
    const stats = h('div', { class: 'stat-list' }, h('div', { class: 'pts' }, free > 0 ? `${free} points to spend (shift-click: 5)` : 'All points spent'));
    for (const k of STAT_IDS) {
      const [label, desc] = STAT_LABEL[k];
      const plus = h('button', { class: 'plus', type: 'button', disabled: free <= 0, 'aria-label': `Add to ${label}` }, '+');
      plus.addEventListener('click', (e) => { cs.allocate(k, (e as MouseEvent).shiftKey ? Math.min(5, cs.pointsFree()) : 1); g.player.applyState(); this.render(); });
      stats.append(h('div', { class: 'stat' }, h('div', {}, h('b', {}, label), h('small', {}, desc)), h('span', { class: 'sv' }, `${Math.round(cs.stats[k])}`, s.stats[k] ? h('small', {}, ` (+${s.stats[k]})`) : null), plus));
    }
    const m = cs.mods;
    const derived: [string, string][] = [
      ['Health', fmt(cs.maxHp)], ['Mana', fmt(cs.maxMana)], ['Stamina', fmt(cs.maxStamina)], ['Posture', fmt(cs.maxPosture)],
      ['Power', fmt(cs.power)], ['Armor', fmt(cs.armor)], ['Crit chance', `${Math.round(5 + (m.critChance ?? 0) + cs.stats.finesse * 0.15)}%`],
      ['Crit damage', `${150 + (m.critDmgPct ?? 0)}%`], ['Attack speed', `${Math.round(cs.attackSpeed * 100)}%`], ['Move speed', `${Math.round(cs.moveSpeedMul * 100)}%`],
      ['Cooldowns', `−${Math.round((1 - cs.cdrMul) * 100)}%`], ['Lifesteal', `${m.lifestealPct ?? 0}%`], ['Damage bonus', `+${m.damagePct ?? 0}%`], ['Damage taken', `${m.dmgTakenPct ?? 0}%`],
      ['Glory', `${s.glory}`], ['Secrets found', `${s.secrets.length}/${SECRETS.length}`], ['Bosses slain', `${Object.values(s.bossKills).reduce((a, x) => a + x.count, 0)}`],
      ['Time played', `${Math.floor(s.data.playtime / 3600)} h ${Math.floor((s.data.playtime % 3600) / 60)} m`],
    ];
    const der = h('div', { class: 'derived' }, ...derived.map(([k, v]) => h('div', {}, h('span', {}, k), h('b', {}, v))));
    const passives = h('div', { class: 'act-pass' }, h('h3', {}, 'Active passives'), ...cs.activePassives.map((id) => {
      const a = ABILITIES[id];
      if (!a) return null;
      const el = h('span', { class: 'chip', html: `${icon(a.icon, rgb(a.color))}${a.name}` });
      this.hover(el, () => this.abilityTip(a));
      return el;
    }));
    const titles = Object.keys(s.flags).filter((f) => f.startsWith('title_')).map((f) => f.slice(6));
    const opts = h('div', { class: 'char-opts' },
      h('button', { class: 'btn small', type: 'button', onclick: () => { g.social.togglePvp(); this.render(); } }, s.data.pvp ? (g.social.pvpOffAt ? 'PvP turning off…' : 'PvP: on (turn off in town)') : 'PvP: off (turn on)'),
      titles.length ? h('select', { onchange: (e: Event) => { s.flags.title = (e.target as HTMLSelectElement).value; g.sync?.forceFull(); } }, h('option', { value: '' }, 'No title'), ...titles.map((t) => h('option', { value: t, selected: s.flags.title === t }, t))) : null);
    b.append(head, h('div', { class: 'char-grid' }, stats, h('div', {}, der, passives, opts)));
  }

  // ================================================================== skills
  private renderSkills(b: HTMLElement): void {
    const g = this.game, cs = g.cs, s = g.save;
    if (!s.cls) { b.append(h('p', { class: 'empty-note' }, 'You have no god yet. Choose a class at the Shrine of Five Flames.')); return; }
    const tab = this.tabs([['path', 'Path'], ['class', 'Class kit'], ['relics', 'Relics']], cs.pathPending() || cs.pendingTier() ? 'path' : 'path');
    const c = CLASSES[s.cls];
    if (tab === 'class') {
      const list = Object.values(ABILITIES).filter((a) => a.cls === s.cls && a.source === 'class');
      const grid = h('div', { class: 'ab-grid' });
      for (const a of list) grid.append(this.abilityCard(a));
      b.append(h('p', { class: 'gnote' }, `${c.name}: ${c.blurb}`), grid);
      const minors = h('div', { class: 'minors' }, h('h3', {}, 'Minor nodes'), ...Object.entries(MINOR_NODES).map(([lv, n]) => h('span', { class: `chip ${s.level >= Number(lv) ? 'on' : ''}` }, `Lv ${lv}: ${n.label}`)));
      b.append(minors);
      return;
    }
    if (tab === 'relics') {
      const list = Object.values(ABILITIES).filter((a) => (a.source === 'story' || a.source === 'secret' || a.source === 'pvp' || a.source === 'scroll') && (!a.cls || a.cls === s.cls));
      const groups: [string, string][] = [['story', 'Story choices'], ['secret', 'Secrets'], ['scroll', 'Ability scrolls'], ['pvp', 'Glory (PvP)']];
      for (const [src, label] of groups) {
        const grid = h('div', { class: 'ab-grid' });
        for (const a of list.filter((x) => x.source === src)) grid.append(this.abilityCard(a, true));
        b.append(h('h3', { class: 'sec' }, label), grid);
      }
      return;
    }
    // path tab
    if (!s.path) {
      b.append(h('p', { class: 'gnote' }, s.level >= 20 ? 'Choose your path. This choice is permanent.' : `Paths open at level 20 (you are ${s.level}). Preview them below.`));
      const row = h('div', { class: 'path-row' });
      for (const pid of c.paths) {
        const p = PATHS[pid];
        if (!p) continue;
        const sig = ABILITIES[p.signature];
        row.append(h('div', { class: 'path-card' }, h('h3', {}, p.name), h('div', { class: 'theme' }, p.theme), h('p', {}, p.desc),
          sig ? h('div', { class: 'sig' }, h('b', {}, sig.name), ` ${sig.desc}`) : null,
          h('div', { class: 'mini-abs' }, ...[p.a1, p.a2, p.ultimate].map((id) => { const a = ABILITIES[id]; if (!a) return null; const el = h('span', { class: 'chip', html: `${icon(a.icon, rgb(a.color))}${a.name}` }); this.hover(el, () => this.abilityTip(a)); return el; })),
          h('button', { class: 'btn', type: 'button', disabled: s.level < 20, onclick: () => this.prompt(`Walk the path of the ${p.name}? This is permanent.`, 'Choose', 'Not yet', (ok) => { if (ok && cs.choosePath(pid)) { g.player.applyState(); g.toasts.show(`You walk the path of the ${p.name}`, 'good'); g.audio.levelUp(); this.render(); } }) }, s.level >= 20 ? 'Choose this path' : 'Level 20')));
      }
      b.append(row);
      return;
    }
    const p = PATHS[s.path];
    const top = h('div', { class: 'path-top' }, h('h3', {}, `${p.name} · ${p.theme}`), h('p', {}, p.desc));
    const core = h('div', { class: 'ab-grid' }, ...[p.signature, p.a1, p.a2, p.ultimate].map((id) => ABILITIES[id] ? this.abilityCard(ABILITIES[id]) : null));
    const tree = h('div', { class: 'tiers' });
    const pending = cs.pendingTier();
    for (const t of p.tiers) {
      const chosen = t.options.find((o) => s.data.choices.includes(o));
      const row = h('div', { class: `tier ${chosen ? 'done' : pending?.level === t.level ? 'pending' : s.level < t.level ? 'future' : ''}` }, h('div', { class: 'tl' }, `Lv ${t.level}`));
      for (const o of t.options) {
        const a = ABILITIES[o];
        if (!a) continue;
        const pick = h('button', { type: 'button', class: `tier-opt ${chosen === o ? 'picked' : ''}`, disabled: !(pending?.level === t.level), html: `${icon(a.icon, rgb(a.color))}<span><b>${a.name}</b><small>${cap(a.kind)}</small></span>` });
        pick.addEventListener('click', () => { if (cs.chooseTier(o)) { g.player.applyState(); g.audio.levelUp(); g.toasts.show(`${a.name} learned`, 'good'); this.render(); } });
        this.hover(pick, () => this.abilityTip(a));
        row.append(pick);
      }
      tree.append(row);
    }
    b.append(top, core, h('h3', { class: 'sec' }, 'Tier choices (one per row, permanent)'), tree);
  }

  private abilityCard(a: AbilityDef, relic = false): HTMLElement {
    const cs = this.game.cs;
    const ok = cs.unlocked(a);
    let why = '';
    if (!ok) {
      const u = a.unlock;
      if (u.minLevel && this.game.save.level < u.minLevel) why = `Unlocks at level ${u.minLevel}`;
      else if (u.requiresFlag) why = 'Earned through a story choice';
      else if (u.requiresSecret) why = 'Hidden somewhere on the island';
      else if (u.requiresUnlock) why = relic && a.source === 'pvp' ? 'Bought with Glory from Captain Theron' : 'Learned from a scroll';
      else if (u.requiresChoice) why = 'Chosen in the path tree';
      else if (u.path) why = 'Belongs to another path';
      else why = 'Locked';
    }
    const el = h('div', { class: `ab-card ${ok ? '' : 'locked'}` }, h('span', { class: 'ic', html: icon(ok ? a.icon : 'lock', ok ? rgb(a.color) : 'rgba(255,255,255,0.3)') }),
      h('div', {}, h('b', {}, ok || !relic ? a.name : '???'), h('small', {}, `${cap(a.kind)}${a.unlock.minLevel ? ` · Lv ${a.unlock.minLevel}` : ''}`)));
    this.hover(el, () => (ok || !relic ? this.abilityTip(a, ok ? undefined : why) : h('div', {}, h('div', { class: 'tt-name' }, 'Unknown relic'), h('div', { class: 'tt-lock' }, why))));
    return el;
  }

  // ================================================================== loadout
  private renderLoadout(b: HTMLElement): void {
    const g = this.game, cs = g.cs, s = g.save;
    const lo = s.data.loadout;
    const mk = (kind: 'active' | 'ultimate' | 'passive', idx: number, id: string | null, key: string): HTMLElement => {
      const a = id ? ABILITIES[id] : null;
      const sel = this.loadoutPick?.kind === kind && this.loadoutPick.idx === idx;
      const el = h('div', { class: `lslot ${kind} ${sel ? 'sel' : ''}`, html: `${icon(a?.icon ?? (kind === 'passive' ? 'leaf' : 'spark'), a ? rgb(a.color) : 'rgba(255,255,255,0.18)')}<span class="k">${key}</span>` });
      el.addEventListener('click', () => { this.loadoutPick = sel ? null : { kind, idx }; this.render(); });
      el.addEventListener('contextmenu', (e) => { e.preventDefault(); if (kind === 'active') lo.actives[idx] = null; else if (kind === 'ultimate') lo.ultimate = null; else lo.passives[idx] = null; cs.recompute(); g.player.applyState(); this.render(); });
      el.addEventListener('dragover', (e) => e.preventDefault());
      el.addEventListener('drop', (e) => { e.preventDefault(); const aid = e.dataTransfer?.getData('text/ab'); if (aid) this.assign(kind, idx, aid); });
      if (a) this.hover(el, () => this.abilityTip(a));
      return el;
    };
    const bar = h('div', { class: 'lbar' },
      h('div', { class: 'lgroup' }, h('span', {}, 'Abilities'), ...lo.actives.map((id, i) => mk('active', i, id, `${i + 1}`))),
      h('div', { class: 'lgroup' }, h('span', {}, 'Ultimate'), mk('ultimate', 0, lo.ultimate, 'R')),
      h('div', { class: 'lgroup' }, h('span', {}, 'Passives'), ...lo.passives.map((id, i) => mk('passive', i, id, '·'))));
    const presets = h('div', { class: 'presets' }, h('span', {}, 'Presets'), ...s.presets.map((p, i) => h('div', { class: 'preset' },
      h('button', { class: 'btn small', type: 'button', onclick: () => { s.presets[i] = structuredClone(lo); g.toasts.show(`Saved to preset ${i + 1}`, 'info', 1500); } }, `Save ${i + 1}`),
      h('button', { class: 'btn small ghost', type: 'button', disabled: !p.actives.some((x) => x) && !p.ultimate, onclick: () => { s.data.loadout = structuredClone(p); cs.autoLoadout(); cs.recompute(); g.player.applyState(); this.render(); } }, `Load ${i + 1}`))));
    const pickKind = this.loadoutPick?.kind ?? 'active';
    const pool = pickKind === 'passive' ? cs.slottablePassives() : cs.available(pickKind);
    const avail = h('div', { class: 'ab-grid pool' });
    for (const a of pool) {
      const card = this.abilityCard(a);
      card.draggable = true;
      card.addEventListener('dragstart', (e) => e.dataTransfer?.setData('text/ab', a.id));
      card.addEventListener('click', () => { const p = this.loadoutPick ?? { kind: pickKind, idx: pickKind === 'active' ? Math.max(0, lo.actives.indexOf(null)) : pickKind === 'passive' ? Math.max(0, lo.passives.indexOf(null)) : 0 }; this.assign(p.kind, p.idx, a.id); });
      avail.append(card);
    }
    b.append(h('p', { class: 'gnote' }, 'Click a slot, then an ability (or drag it). Right-click a slot to clear it. Signature and tier passives are always on and need no slot.'), bar, presets,
      h('h3', { class: 'sec' }, pickKind === 'passive' ? 'Slottable passives' : pickKind === 'ultimate' ? 'Ultimates' : 'Abilities'),
      pool.length ? avail : h('p', { class: 'empty-note' }, pickKind === 'ultimate' ? 'Ultimates come with your path at level 50.' : 'Nothing unlocked yet.'));
  }

  private assign(kind: 'active' | 'ultimate' | 'passive', idx: number, id: string): void {
    const g = this.game, lo = g.save.data.loadout;
    const a = ABILITIES[id];
    if (!a) return;
    if ((kind === 'passive') !== (a.kind === 'passive') || (kind === 'ultimate') !== (a.kind === 'ultimate')) { g.toasts.show('That ability does not fit this slot', 'warn', 1500); return; }
    if (kind === 'active') { const j = lo.actives.indexOf(id); if (j >= 0) lo.actives[j] = lo.actives[idx]; lo.actives[idx] = id; }
    else if (kind === 'passive') { const j = lo.passives.indexOf(id); if (j >= 0) lo.passives[j] = lo.passives[idx]; lo.passives[idx] = id; }
    else lo.ultimate = id;
    g.cs.recompute();
    g.player.applyState();
    this.loadoutPick = null;
    this.render();
  }

  // ================================================================== map
  private renderMap(b: HTMLElement, travel: boolean): void {
    const g = this.game, s = g.save, st = g.story;
    const size = Math.min(600, innerHeight * 0.7);
    const c = h('canvas', { class: 'bigmap', width: 640, height: 640, style: `width:${size}px;height:${size}px` }) as HTMLCanvasElement;
    const ctx = c.getContext('2d')!;
    const W = WORLD.terrainSize;
    const toMap = (x: number, z: number): [number, number] => [((x + W / 2) / W) * 640, (1 - (z + W / 2) / W) * 640];
    ctx.drawImage(this.mapImg, 0, 0, 640, 640);
    // fog
    const n = st.fogN, cell = 640 / n;
    ctx.fillStyle = 'rgba(40, 30, 20, 0.86)';
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (!st.fogGrid[j * n + i]) ctx.fillRect(Math.floor(i * cell), Math.floor(640 - (j + 1) * cell), Math.ceil(cell) + 1, Math.ceil(cell) + 1);
    // zone names
    ctx.textAlign = 'center';
    ctx.font = '600 13px Cinzel, Georgia, serif';
    for (const z of SURFACE_ZONES) {
      if (!st.fogAt(z.center[0], z.center[1])) continue;
      const [x, y] = toMap(z.center[0], z.center[1]);
      ctx.fillStyle = 'rgba(20,14,8,0.6)'; ctx.fillText(z.name, x + 1, y + 1);
      ctx.fillStyle = '#f6e8c2'; ctx.fillText(z.name, x, y);
    }
    // bosses
    for (const bd of BOSS_LIST) {
      if (bd.y !== undefined || !st.fogAt(bd.arena[0], bd.arena[1])) continue;
      const [x, y] = toMap(bd.arena[0], bd.arena[1]);
      ctx.fillStyle = s.flags[bd.flag] ? 'rgba(160,150,140,0.8)' : '#e8524a';
      ctx.beginPath(); ctx.arc(x, y + 12, 5, 0, Math.PI * 2); ctx.fill();
    }
    // shrines
    for (const sh of SHRINES) {
      const lit = s.data.shrines.includes(sh.id);
      if (!lit && !st.fogAt(sh.x, sh.z)) continue;
      const [x, y] = toMap(sh.x, sh.z);
      ctx.fillStyle = lit ? '#6fd0ff' : 'rgba(200,200,200,0.6)';
      ctx.beginPath(); ctx.moveTo(x, y - 7); ctx.lineTo(x + 5, y); ctx.lineTo(x, y + 7); ctx.lineTo(x - 5, y); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#1b140e'; ctx.stroke();
    }
    // party / players
    for (const r of g.sync?.remotes.values() ?? []) {
      const [x, y] = toMap(r.position.x, r.position.z);
      ctx.fillStyle = r.party && r.party === g.social.partyId ? '#7fd06a' : '#e8c97f';
      ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
      ctx.font = '11px Inter, sans-serif'; ctx.fillText(r.name, x, y - 7);
    }
    // compass hint
    if (st.compass) { const [x, y] = toMap(st.compass.x, st.compass.z); ctx.strokeStyle = '#e8c97f'; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.arc(x, y, 26, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]); }
    // player arrow
    const p = g.player.position;
    const [px, py] = toMap(p.x, p.z);
    ctx.save(); ctx.translate(px, py); ctx.rotate(g.player.yaw);
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000';
    ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3); ctx.lineTo(-6, 7); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    const side = h('div', { class: 'map-side' });
    if (travel) {
      side.append(h('h3', {}, 'Travel to a lit shrine'));
      for (const sh of SHRINES) {
        const lit = s.data.shrines.includes(sh.id);
        side.append(h('button', { class: 'btn small wide', type: 'button', disabled: !lit, onclick: () => { this.close(); st.travelTo(sh.id); } }, lit ? sh.name : '??? (not lit)'));
      }
    }
    side.append(h('h3', {}, 'Secrets found'));
    for (const r of st.secretsByZone()) side.append(h('div', { class: 'srow' }, h('span', {}, r.name), h('b', {}, `${r.found}/${r.total}`)));
    side.append(h('div', { class: 'legend' }, h('span', { class: 'lg sh' }), 'shrine ', h('span', { class: 'lg bo' }), 'boss ', h('span', { class: 'lg pl' }), 'player'));
    b.append(h('div', { class: 'map-wrap' }, c, side));
  }

  // ================================================================== quests
  private renderQuests(b: HTMLElement): void {
    const s = this.game.save;
    const tab = this.tabs([['active', 'Active'], ['done', 'Completed']], 'active');
    const list = QUESTS.filter((q) => s.data.quests[q.id] && (tab === 'done') === !!s.data.quests[q.id].done);
    if (!list.length) { b.append(h('p', { class: 'empty-note' }, tab === 'done' ? 'Nothing finished yet.' : 'No quests. Talk to people in the Agora.')); return; }
    const wrap = h('div', { class: 'qlist' });
    for (const q of list.sort((a, c) => (a.kind === c.kind ? 0 : a.kind === 'main' ? -1 : 1))) {
      const st = s.data.quests[q.id];
      const steps = q.steps.map((x: QuestStep, i: number) => h('li', { class: i < st.step || st.done ? 'done' : i === st.step ? 'cur' : 'later' }, i <= st.step || st.done ? x.text : '…', i === st.step && !st.done ? h('small', {}, x.hint) : null));
      const rw = q.rewards;
      wrap.append(h('div', { class: `quest ${q.kind}` },
        h('div', { class: 'qh' }, h('b', {}, q.name), h('span', {}, q.kind === 'main' ? `Main · Act ${q.act}` : 'Side')),
        h('p', {}, q.desc), h('ol', {}, ...steps),
        h('div', { class: 'qr' }, `Rewards: ${fmt(rw.xp)} XP · ${rw.gold} gold${rw.items?.length ? ` · ${rw.items.map(([id, n]) => `${itemDef(id)?.name ?? id}${n > 1 ? ` ×${n}` : ''}`).join(', ')}` : ''}`)));
    }
    b.append(wrap);
  }

  // ================================================================== bosses
  private renderBosses(b: HTMLElement): void {
    const g = this.game, s = g.save;
    const wrap = h('div', { class: 'blist' });
    for (const bd of [...BOSS_LIST].sort((a, c) => a.order - c.order)) {
      const e = g.enemies?.byId.get(`boss_${bd.id}`);
      let status = 'Unknown';
      if (e) {
        if (e.dormantReason === 'hidden' && !e.alive) status = 'Sealed';
        else if (e.alive) status = e.engaged ? 'In battle' : 'Awake';
        else { const left = g.enemies!.respawnIn(e); status = left > 0 ? `Returns in ${mmss(left)}` : 'Stirring'; }
      }
      const kills = s.bossKills[bd.id]?.count ?? 0;
      const known = kills > 0 || s.flags[bd.flag];
      const loot = LOOT[bd.loot];
      const drops = [...(loot?.entries ?? []), ...(loot?.always ?? [])].filter((x) => x.item).map((x) => x.item!);
      const lootEl = h('div', { class: 'bloot' }, ...drops.slice(0, 10).map((id) => {
        const d = itemDef(id);
        const seen = s.data.seenLoot.includes(id);
        const el = h('span', { class: 'chip', style: seen && d ? `color:${rarityColor(d.rarity)}` : '' }, seen && d ? d.name : '???');
        return el;
      }));
      wrap.append(h('div', { class: `boss-row ${known ? 'known' : ''}` },
        h('div', { class: 'bn' }, h('b', {}, bd.order === 8 && !known ? '???' : bd.name), h('small', {}, bd.order === 8 && !known ? 'A name no one remembers' : bd.title)),
        h('div', { class: 'bz' }, `Lv ${bd.level} · ${cap(bd.zone)}`),
        h('div', { class: `bs ${status === 'Awake' ? 'up' : ''}` }, status),
        h('div', { class: 'bk' }, `Slain ×${kills}`), lootEl));
    }
    b.append(h('p', { class: 'gnote' }, 'Bosses grow stronger with every player nearby and return after a while. Drops you have seen are revealed.'), wrap);
  }

  // ================================================================== crafting
  private renderCraft(b: HTMLElement, station: Station): void {
    const g = this.game, s = g.save, inv = g.cs.inv;
    const list = RECIPES.filter((r) => r.station === station);
    const wrap = h('div', { class: 'rlist' });
    for (const r of list) {
      const out = itemDef(r.out);
      if (!out) continue;
      const known = r.scroll ? s.data.recipes.includes(r.id) : s.level >= r.level;
      if (r.scroll && !known) continue;
      const have = r.inputs.every(([id, n]) => inv.count(id) >= n) && s.gold >= (r.gold ?? 0);
      const inputs = h('div', { class: 'rin' }, ...r.inputs.map(([id, n]) => { const c = inv.count(id); return h('span', { class: c >= n ? 'ok' : 'no' }, `${itemDef(id)?.name ?? id} ${c}/${n}`); }), r.gold ? h('span', { class: s.gold >= r.gold ? 'ok' : 'no' }, `${r.gold} gold`) : null);
      const btn = h('button', { class: 'btn small', type: 'button', disabled: !known || !have, onclick: () => this.craft(r.id) }, known ? 'Craft' : `Lv ${r.level}`);
      const ic = h('span', { class: 'ic', html: icon(out.icon, rarityColor(out.rarity)) });
      const row = h('div', { class: `recipe ${known ? '' : 'locked'}` }, ic, h('div', { class: 'rn' }, h('b', { style: `color:${rarityColor(out.rarity)}` }, `${out.name}${r.qty && r.qty > 1 ? ` ×${r.qty}` : ''}`), inputs), btn);
      const tipIt = rollItem(r.out);
      if (tipIt) this.hover(ic, () => this.itemTip(tipIt));
      wrap.append(row);
    }
    b.append(h('p', { class: 'gnote' }, 'Recipes unlock as you level. Rare recipes come from scrolls hidden around the island. Crafted gear rolls random stats.'), wrap);
  }

  private craft(rid: string): void {
    const g = this.game, s = g.save, inv = g.cs.inv;
    const r = RECIPES.find((x) => x.id === rid);
    if (!r) return;
    if (!r.inputs.every(([id, n]) => inv.count(id) >= n) || s.gold < (r.gold ?? 0)) return;
    if (inv.bagFull()) { g.toasts.show('Your bag is full', 'warn'); return; }
    for (const [id, n] of r.inputs) inv.take(id, n);
    s.gold -= r.gold ?? 0;
    // better materials (boss/rare inputs) can bump the rarity of crafted gear
    const def = itemDef(r.out)!;
    let rarity = def.rarity;
    if (def.slot && Math.random() < 0.15 + s.level * 0.002) {
      const order = ['common', 'uncommon', 'rare', 'epic', 'legendary'] as const;
      const i = order.indexOf(rarity as typeof order[number]);
      if (i >= 0 && i < order.length - 1) rarity = order[i + 1];
    }
    const it = rollItem(r.out, rarity, r.qty ?? 1);
    if (it) { inv.add(it); g.toasts.show(`Crafted ${def.name}${(r.qty ?? 1) > 1 ? ` ×${r.qty}` : ''}`, 'loot', 2500, rarityColor(it.rarity)); }
    g.audio.block();
    g.gainXp(Math.round(10 + r.level * 6));
    this.render();
  }

  private renderJeweler(b: HTMLElement): void {
    const g = this.game, s = g.save, inv = g.cs.inv;
    const gear = inv.items.filter((i) => i.location !== 'bank' && i.sockets.length > 0);
    const gems = inv.bag().filter((i) => itemDef(i.def)?.kind === 'gem');
    const sel = gear.find((i) => i.uid === this.jewelSel) ?? null;
    const left = h('div', { class: 'jcol' }, h('h3', {}, 'Socketed gear'));
    for (const it of gear) {
      const row = h('div', { class: `jrow ${sel?.uid === it.uid ? 'sel' : ''}` }, this.itemCell(it, () => { this.jewelSel = it.uid; this.render(); }),
        h('div', {}, h('b', { style: `color:${rarityColor(it.rarity)}` }, itemDef(it.def)?.name ?? it.def), h('small', {}, it.location === 'equipped' ? 'Equipped' : 'In bag'),
          h('div', { class: 'socks' }, ...it.sockets.map((gid, i) => {
            const gd = gid ? itemDef(gid) : null;
            const sb = h('button', { type: 'button', class: `sock ${gd ? 'full' : ''}`, title: gd ? `${gd.name}: click to remove (${JEWELER.unsocketGold(gd.gem?.tier ?? 1)} gold)` : 'Empty socket', html: icon(gd ? gd.icon : 'gem', gd?.tint ? rgb(gd.tint) : 'rgba(255,255,255,0.2)') });
            if (gd) sb.addEventListener('click', () => { const err = inv.unsocket(it.uid, i); if (err) g.toasts.show(err, 'warn'); else { this.afterGear(); } });
            return sb;
          }))));
      row.addEventListener('click', () => { this.jewelSel = it.uid; this.render(); });
      left.append(row);
    }
    if (!gear.length) left.append(h('p', { class: 'empty-note' }, 'None of your gear has sockets yet.'));
    const right = h('div', { class: 'jcol' }, h('h3', {}, sel ? 'Choose a gem to socket' : 'Your gems'));
    const grid = h('div', { class: 'igrid small' });
    for (const gm of gems) grid.append(this.itemCell(gm, (x) => {
      if (!sel) { g.toasts.show('Pick a socketed item on the left first', 'info'); return; }
      if (s.gold < JEWELER.socketGold) { g.toasts.show('Not enough gold', 'warn'); return; }
      const err = inv.socket(sel.uid, x.uid);
      if (err) g.toasts.show(err, 'warn'); else { s.gold -= JEWELER.socketGold; g.audio.magic(); this.afterGear(); }
    }));
    right.append(grid);
    // combine three gems of a tier into the next
    const fams = new Map<string, number>();
    for (const gm of gems) { const d = itemDef(gm.def); if (d?.gem && d.gem.tier < 3 && d.gem.stat) fams.set(gm.def, (fams.get(gm.def) ?? 0) + gm.qty); }
    const comb = h('div', { class: 'combine' }, h('h3', {}, `Combine ${JEWELER.combineCount} gems into a better one`));
    for (const [id, q] of fams) {
      const d = itemDef(id)!;
      const next = id.replace(/_(\d)$/, (_m, t) => `_${Number(t) + 1}`);
      comb.append(h('div', { class: 'crow' }, h('span', {}, `${d.name} (${q})`), h('button', { class: 'btn small', type: 'button', disabled: q < JEWELER.combineCount, onclick: () => { if (inv.take(id, JEWELER.combineCount)) { g.give(next, 1); g.audio.magic(); this.render(); } } }, `→ ${itemDef(next)?.name ?? next}`)));
    }
    right.append(comb);
    b.append(h('p', { class: 'gnote' }, `Socketing costs ${JEWELER.socketGold} gold. Removing a gem keeps it but costs gold by tier.`), h('div', { class: 'jewel' }, left, right));
  }

  // ================================================================== shop / bank / cartographer
  private renderShop(b: HTMLElement, id: string): void {
    const g = this.game, s = g.save;
    const shop = SHOPS[id];
    if (!shop) return;
    const tab = shop.currency === 'gold' ? this.tabs([['buy', 'Buy'], ['sell', 'Sell']], 'buy') : 'buy';
    const wallet = h('div', { class: 'wallet' }, shop.currency === 'gold' ? `${fmt(s.gold)} gold` : `${s.glory} Glory`);
    b.append(wallet);
    if (tab === 'sell') {
      const grid = h('div', { class: 'igrid' });
      for (const it of g.cs.inv.bag()) {
        const d = itemDef(it.def);
        if (!d?.value || d.kind === 'key') continue;
        grid.append(this.itemCell(it, (x) => this.sell(x)));
      }
      b.append(h('p', { class: 'gnote' }, 'Click an item to sell it.'), grid);
      return;
    }
    const wrap = h('div', { class: 'rlist' });
    for (const e of shop.entries) {
      const d = e.item ? itemDef(e.item) : null;
      const owned = e.unlock ? s.unlocks.some((u) => u.id === e.unlock) : e.title ? !!s.flags[`title_${e.title}`] : false;
      const funds = shop.currency === 'gold' ? s.gold : s.glory;
      const lockLv = e.minLevel && s.level < e.minLevel;
      const name = e.name ?? d?.name ?? e.item ?? '';
      const btn = h('button', { class: 'btn small', type: 'button', disabled: owned || funds < e.price || !!lockLv, onclick: () => this.buy(id, e.item, e.unlock, e.title, e.price, shop.currency) }, owned ? 'Owned' : lockLv ? `Lv ${e.minLevel}` : `${e.price} ${shop.currency === 'gold' ? 'gold' : 'Glory'}`);
      const ic = h('span', { class: 'ic', html: icon(d?.icon ?? (e.title ? 'crown' : 'spark'), d ? rarityColor(d.rarity) : '#e8c97f') });
      if (e.item) { const t = rollItem(e.item); if (t) this.hover(ic, () => this.itemTip(t)); }
      wrap.append(h('div', { class: 'recipe' }, ic, h('div', { class: 'rn' }, h('b', {}, name), h('small', {}, e.desc ?? d?.desc ?? '')), btn));
    }
    b.append(wrap);
  }

  private buy(shop: string, item: string | undefined, unlock: string | undefined, title: string | undefined, price: number, cur: 'gold' | 'glory'): void {
    const g = this.game, s = g.save;
    if ((cur === 'gold' ? s.gold : s.glory) < price) return;
    if (item && g.cs.inv.bagFull() && g.cs.inv.count(item) === 0) { g.toasts.show('Your bag is full', 'warn'); return; }
    if (cur === 'gold') s.gold -= price; else s.glory -= price;
    if (item) g.give(item, 1);
    if (unlock) g.story.unlock(unlock, 'pvp');
    if (title) { s.flags[`title_${title}`] = true; s.flags.title = title; g.sync?.forceFull(); g.toasts.show(`Title earned: ${title}`, 'good'); }
    g.audio.pickup();
    void shop;
    this.render();
  }

  private renderBank(b: HTMLElement): void {
    const g = this.game, inv = g.cs.inv;
    const bag = h('div', { class: 'igrid' });
    for (const it of inv.bag()) bag.append(this.itemCell(it, (x) => { const e = inv.toBank(x.uid); if (e) g.toasts.show(e, 'warn'); this.render(); }));
    const bank = h('div', { class: 'igrid' });
    for (const it of inv.bank()) bank.append(this.itemCell(it, (x) => { const e = inv.fromBank(x.uid); if (e) g.toasts.show(e, 'warn'); this.render(); }));
    b.append(h('p', { class: 'gnote' }, 'Banked items are never lost, not even to a PvP death. Click to move.'),
      h('div', { class: 'bank-wrap' }, h('div', {}, h('h3', {}, `Bag ${inv.bag().length}/${BAG_SIZE}`), bag), h('div', {}, h('h3', {}, `Bank ${inv.bank().length}/${BANK_SIZE}`), bank)));
  }

  private renderCartographer(b: HTMLElement): void {
    const g = this.game, s = g.save;
    const wrap = h('div', { class: 'rlist' });
    for (const z of SURFACE_ZONES) {
      const known = g.story.fogAt(z.center[0], z.center[1]) && !!s.flags[`map_${z.id}`];
      const price = MAP_PRICE(zoneLevel(z.id));
      wrap.append(h('div', { class: 'recipe' }, h('span', { class: 'ic', html: icon('map', '#e8c97f') }), h('div', { class: 'rn' }, h('b', {}, z.name), h('small', {}, z.levels)),
        h('button', { class: 'btn small', type: 'button', disabled: known || s.gold < price, onclick: () => { s.gold -= price; s.flags[`map_${z.id}`] = true; g.story.revealZone(z.id); g.toasts.show(`Map of ${z.name} added`, 'good'); this.render(); } }, known ? 'Charted' : `${price} gold`)));
    }
    b.append(h('p', { class: 'gnote' }, 'Buy a chart to reveal a whole zone on your map.'), wrap);
  }

  // ================================================================== pets
  private renderStable(b: HTMLElement): void {
    const g = this.game, pets = g.pets;
    const modes = h('div', { class: 'seg pmodes' }, ...(['follow', 'attack', 'stay', 'passive'] as const).map((m) => h('button', { type: 'button', 'aria-pressed': String(pets.mode === m), onclick: () => { pets.setMode(m); this.render(); } }, cap(m))));
    b.append(h('p', { class: 'gnote' }, `Companions out: up to ${pets.maxOut}. F uses its ability, G mounts a rideable companion. Knocked-out pets recover after 60 s (instantly in town).`), modes);
    if (!pets.list.length) { b.append(h('p', { class: 'empty-note' }, 'No companions yet. Weaken a wild animal below 30% health, then hold E with bait. Pyrrha in the Agora sells bait.')); return; }
    const wrap = h('div', { class: 'rlist' });
    for (const p of pets.list) {
      const d = PETS[p.def];
      if (!d) continue;
      const abil = d.abilities.map((a) => `${a.name}${a.level > p.level ? ` (Lv ${a.level})` : ''}`).join(', ');
      wrap.append(h('div', { class: 'recipe pet' }, h('span', { class: 'ic', html: icon('paw', rarityColor(d.rarity)) }),
        h('div', { class: 'rn' }, h('b', { style: `color:${rarityColor(d.rarity)}` }, `${p.name} · Lv ${p.level}`), h('small', {}, `${d.name} · ${abil} · ${d.passive.name}: ${d.passive.desc}${d.rideable ? ' · Rideable' : ''}`)),
        h('div', { class: 'pbtns' },
          h('button', { class: 'btn small', type: 'button', onclick: () => { pets.setActive(p.uid, !p.active); this.render(); } }, p.active ? 'Dismiss' : 'Summon'),
          h('button', { class: 'btn small ghost', type: 'button', onclick: () => this.prompt('Rename your companion', 'Rename', 'Cancel', (ok, v) => { if (ok && v) { pets.rename(p.uid, v); this.render(); } }, p.name) }, 'Rename'),
          h('button', { class: 'btn small ghost', type: 'button', onclick: () => this.prompt(`Release ${p.name} back into the wild?`, 'Release', 'Keep', (ok) => { if (ok) { pets.release(p.uid); this.render(); } }) }, 'Release'))));
    }
    b.append(wrap);
  }

  // ================================================================== social
  private renderSocial(b: HTMLElement): void {
    const g = this.game, soc = g.social;
    const party = soc.partyId ? h('div', { class: 'party-box' }, h('h3', {}, `Your party (${soc.members().length}/6)`), ...soc.partyFrames().map((m) => h('div', { class: 'srow' }, h('span', {}, m.name), h('b', {}, `Lv ${m.level} ${m.cls}`))),
      h('button', { class: 'btn small ghost', type: 'button', onclick: () => { soc.leave(); this.render(); } }, 'Leave party')) : h('p', { class: 'gnote' }, 'You are not in a party. Invite someone below: party members share XP and loot rolls and cannot hurt each other.');
    const list = h('div', { class: 'rlist' });
    const remotes = [...(g.sync?.remotes.values() ?? [])].sort((a, c) => a.position.subtract(g.player.position).length() - c.position.subtract(g.player.position).length());
    for (const r of remotes) {
      const d = Math.round(r.position.subtract(g.player.position).length());
      list.append(h('div', { class: 'recipe' }, h('span', { class: 'ic', html: icon(r.cls ? 'sword' : 'person', r.cls ? rgb(CLASSES[r.cls].color) : '#ccc') }),
        h('div', { class: 'rn' }, h('b', {}, `${r.name}${r.title ? ` · ${r.title}` : ''}`), h('small', {}, `Lv ${r.level} ${r.cls ? CLASSES[r.cls].name : 'Castaway'} · ${d} m away${r.pvp ? ' · PvP on' : ''}${r.party && r.party === soc.partyId ? ' · in your party' : ''}`)),
        h('div', { class: 'pbtns' },
          h('button', { class: 'btn small', type: 'button', disabled: !!r.party && r.party === soc.partyId, onclick: () => soc.invite(r) }, 'Invite'),
          h('button', { class: 'btn small ghost', type: 'button', onclick: () => soc.challenge(r) }, 'Duel'))));
    }
    if (!remotes.length) list.append(h('p', { class: 'empty-note' }, 'Nobody else is on the island right now.'));
    const s = g.save;
    const pvp = h('div', { class: 'char-opts' }, h('button', { class: 'btn small', type: 'button', onclick: () => { soc.togglePvp(); this.render(); } }, s.data.pvp ? (soc.pvpOffAt ? 'PvP turning off…' : 'PvP is on · turn off (town only)') : 'PvP is off · turn on'),
      h('span', { class: 'gnote' }, `Glory ${s.glory} · streak ${s.data.streak}`));
    b.append(party, pvp, h('h3', { class: 'sec' }, 'On the island'), list);
  }

  // ================================================================== dialogue
  dialogue(name: string, title: string, lines: string[], opts: DialogueOpt[]): void {
    this.dialogueOpen = true;
    this.dlgOpts = opts;
    this.dlg.replaceChildren(
      h('div', { class: 'dlg-name' }, name, h('span', {}, title)),
      h('div', { class: 'dlg-text' }, ...lines.map((l) => h('p', {}, l))),
      h('div', { class: 'dlg-opts' }, ...opts.map((o, i) => h('button', { type: 'button', disabled: !o.enabled, onclick: () => o.pick() }, h('span', { class: 'n' }, `${i + 1}`), o.text))));
    this.dlg.style.display = 'block';
    this.game.panelOpened();
    this.game.audio.click();
  }

  closeDialogue(): void {
    if (!this.dialogueOpen) return;
    this.dialogueOpen = false;
    this.dlg.style.display = 'none';
    this.game.panelClosed();
  }

  lore(title: string, lines: string[]): void {
    this.dialogue(title, '', lines, [{ text: 'Close', enabled: true, pick: () => this.closeDialogue() }]);
  }

  /** yes/no prompt (optionally with a text field) */
  prompt(text: string, yes: string, no: string, cb: (ok: boolean, value?: string) => void, input?: string): void {
    this.promptEl?.remove();
    const field = input !== undefined ? h('input', { type: 'text', value: input, maxlength: 20 }) as HTMLInputElement : null;
    const done = (ok: boolean): void => { this.promptEl?.remove(); this.promptEl = null; cb(ok, field?.value.trim()); if (!this.current && !this.dialogueOpen) this.game.panelClosed(); };
    this.promptEl = h('div', { class: 'gp-back prompt-back' }, h('div', { class: 'panel gprompt interactive' }, h('p', {}, text), field,
      h('div', { class: 'modal-actions' }, h('button', { class: 'btn', type: 'button', onclick: () => done(true) }, yes), h('button', { class: 'btn ghost no', type: 'button', onclick: () => done(false) }, no))));
    this.root.append(this.promptEl);
    this.game.panelOpened();
    field?.focus();
  }

  // ================================================================== class choice
  classPreview(cls: ClassId, onChoose: () => void): void {
    const c = CLASSES[cls];
    const abs = c.startAbilities.map((id) => ABILITIES[id]).filter(Boolean);
    const lines = [c.blurb, `Weapons: ${c.weapons.map((w) => WEAPON_TYPES[w].name).join(', ')} · Offhand: ${cap(c.offhand)} (only ${c.name}s may carry it)`, `Starting gifts: ${abs.map((a) => `${a.name} (${a.desc})`).join(' · ')}`, `Paths at level 20: ${c.paths.map((p) => PATHS[p]?.name).join(', ')}`];
    this.dialogue(`${c.godName} speaks`, `${c.name} · ${c.role}`, lines, [
      { text: `Accept the gift of ${c.godName}. (Permanent)`, enabled: true, pick: () => { this.closeDialogue(); onChoose(); } },
      { text: 'Not yet.', enabled: true, pick: () => this.closeDialogue() },
    ]);
  }

  // ================================================================== banners, death, vignette
  private bannerT: number | null = null;
  private showBanner(main: string, sub: string, cls = '', ms = 3800): void {
    this.game.hud.hideBanner();
    this.banner.className = `gbanner show ${cls}`;
    this.banner.replaceChildren(h('div', { class: 'bmain' }, main), h('div', { class: 'bsub' }, sub));
    if (this.bannerT) clearTimeout(this.bannerT);
    this.bannerT = window.setTimeout(() => { this.banner.className = 'gbanner'; }, ms);
  }
  levelUp(level: number, from: number): void {
    const pts = (level - from) * 3;
    this.showBanner(`Level ${level}`, `+${pts} stat points${level === 20 ? ' · choose your path (K)' : ''}`, 'lvl');
  }
  bossIntro(b: BossDef): void { this.showBanner(b.name, b.title, 'boss', 4500); }
  victory(b: BossDef, first: boolean): void { this.showBanner(first ? 'Victory' : `${b.name} falls again`, first ? `${b.name} is defeated${b.flame ? '. A flame burns brighter.' : ''}` : 'The island remembers your strength.', 'victory', 5500); }

  death(by: string | null, t: number): void {
    if (by === null) { this.deathEl.style.display = 'none'; return; }
    const sh = SHRINES.find((x) => x.id === this.game.save.data.lastShrine) ?? SHRINES[0];
    this.deathEl.replaceChildren(h('div', { class: 'dbox' }, h('div', { class: 'dt' }, 'You have fallen'), h('div', { class: 'dsub' }, `Slain by ${by}`),
      h('div', { class: 'dpen' }, 'You lost some XP progress. A spirit bag with part of your materials waits where you fell (10 minutes).'),
      h('button', { class: 'btn', type: 'button', disabled: t > 0, id: 'respawnBtn', onclick: () => this.game.respawn() }, t > 0 ? `Return to ${sh.name} in ${Math.ceil(t)}` : `Return to ${sh.name}`)));
    this.deathEl.style.display = 'grid';
    this.game.input.unlock();
  }
  deathTimer(t: number): void {
    const b = this.deathEl.querySelector<HTMLButtonElement>('#respawnBtn');
    if (!b) return;
    const sh = SHRINES.find((x) => x.id === this.game.save.data.lastShrine) ?? SHRINES[0];
    b.disabled = t > 0;
    b.textContent = t > 0 ? `Return to ${sh.name} in ${Math.ceil(t)}` : `Return to ${sh.name}`;
  }
  vignette(on: boolean): void { this.vig.classList.toggle('on', on); }

  update(dt: number): void {
    this.potionCd = Math.max(0, this.potionCd - dt);
    if (this.refreshT > 0) { this.refreshT -= dt; if (this.refreshT <= 0 && this.current && this.current !== 'map' && this.current !== 'travel' && this.current !== 'loadout') this.render(); }
  }
}
