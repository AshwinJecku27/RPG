/** Default key bindings (KeyboardEvent.code). Rebinding UI arrives in Milestone 13. */
export type Action =
  | 'forward' | 'back' | 'left' | 'right' | 'jump' | 'sprint' | 'dodge' | 'walk'
  | 'lockOn' | 'interact' | 'ability1' | 'ability2' | 'ability3' | 'ability4' | 'ultimate'
  | 'inventory' | 'skillTree' | 'loadout' | 'map' | 'questLog' | 'bossTracker' | 'pet' | 'help';

export const DEFAULT_KEYBINDS: Record<Action, string[]> = {
  forward: ['KeyW', 'ArrowUp'],
  back: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  jump: ['Space'],
  sprint: ['ShiftLeft', 'ShiftRight'],
  dodge: ['KeyQ'],
  walk: ['ControlLeft'],
  lockOn: ['Tab'],
  interact: ['KeyE'],
  ability1: ['Digit1'],
  ability2: ['Digit2'],
  ability3: ['Digit3'],
  ability4: ['Digit4'],
  ultimate: ['KeyR'],
  inventory: ['KeyI'],
  skillTree: ['KeyK'],
  loadout: ['KeyL'],
  map: ['KeyM'],
  questLog: ['KeyJ'],
  bossTracker: ['KeyB'],
  pet: ['KeyF'],
  help: ['KeyH'],
};

export const ACTION_LABELS: Partial<Record<Action, string>> = {
  forward: 'Move forward', back: 'Move back', left: 'Move left', right: 'Move right',
  jump: 'Jump', sprint: 'Sprint', dodge: 'Dodge roll', walk: 'Walk', lockOn: 'Lock on',
  interact: 'Interact', ability1: 'Ability 1', ability2: 'Ability 2', ability3: 'Ability 3',
  ability4: 'Ability 4', ultimate: 'Ultimate', inventory: 'Inventory', skillTree: 'Skill tree',
  loadout: 'Loadout', map: 'Map', questLog: 'Quest log', bossTracker: 'Boss tracker', pet: 'Pet ability', help: 'Controls',
};

export function keyLabel(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  const map: Record<string, string> = {
    Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', ControlLeft: 'Ctrl', Tab: 'Tab',
    ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
  };
  return map[code] ?? code;
}
