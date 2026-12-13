import type { Engine } from '@babylonjs/core';
import type { GraphicsLevel } from '../data/graphicsPresets';
import { CAMERA } from '../data/movement';

export interface GameSettings {
  graphics: 'auto' | GraphicsLevel;
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  ambientVolume: number;
  sensitivity: number;
  invertY: boolean;
  fov: number;
  showFps: boolean;
}

const KEY = 'ithera.settings.v1';

export const DEFAULT_SETTINGS: GameSettings = {
  graphics: 'auto',
  masterVolume: 0.8,
  musicVolume: 0.6,
  sfxVolume: 0.8,
  ambientVolume: 0.7,
  sensitivity: 1,
  invertY: false,
  fov: CAMERA.fov,
  showFps: false,
};

type Listener = (s: GameSettings) => void;

/** Persistent player settings (localStorage). */
export class Settings {
  data: GameSettings;
  private listeners: Listener[] = [];

  constructor() {
    let stored: Partial<GameSettings> = {};
    try { stored = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<GameSettings>; } catch { /* ignore */ }
    this.data = { ...DEFAULT_SETTINGS, ...stored };
  }

  set<K extends keyof GameSettings>(key: K, value: GameSettings[K]): void {
    this.data[key] = value;
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* ignore */ }
    for (const l of this.listeners) l(this.data);
  }

  onChange(l: Listener): void { this.listeners.push(l); }
}

/** Guess a sensible preset from the GPU and device. */
export function detectGraphicsLevel(engine: Engine): GraphicsLevel {
  const info = engine.getGlInfo();
  const r = `${info.renderer} ${info.vendor}`.toLowerCase();
  const mobile = /android|iphone|ipad|mobile/i.test(navigator.userAgent);
  const cores = navigator.hardwareConcurrency ?? 4;
  if (mobile || /swiftshader|llvmpipe|software|basic render/.test(r)) return 'low';
  if (/rtx|radeon rx [5-9]|rx [67]\d{3}|apple m[2-9]|apple m\d (pro|max)|geforce gtx 1[0-9]{3}|arc a/.test(r) && cores >= 8) return 'high';
  if (/intel.*(hd|uhd) graphics [0-9]{3}\b/.test(r) || cores <= 4) return 'low';
  return 'medium';
}
