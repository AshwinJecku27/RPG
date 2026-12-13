import { Color3, Vector3 } from '@babylonjs/core';
import { SKY_KEYS, DAY_LENGTH_SECONDS, type SkyKey } from '../data/timeOfDay';
import type { RGB } from '../data/zones';

/** Day/night cycle. t: 0 midnight, 0.25 sunrise, 0.5 noon, 0.75 sunset. */
export class TimeOfDay {
  t = 0.33;
  paused = false;
  speed = 1;

  readonly sunDir = new Vector3(0, 1, 0); // direction TOWARD the sun
  readonly lightDir = new Vector3(0, -1, 0); // direction the main light travels
  readonly zenith = new Color3();
  readonly horizon = new Color3();
  readonly sunColor = new Color3();
  readonly fogTint = new Color3();
  sunIntensity = 1;
  hemiIntensity = 0.5;
  /** 0 day .. 1 full night */
  night = 0;
  /** true while the moon is the key light */
  moonLit = false;

  update(dt: number): void {
    if (!this.paused) this.t = (this.t + (dt * this.speed) / DAY_LENGTH_SECONDS) % 1;
    this.compute();
  }

  compute(): void {
    const t = this.t;
    // sun path: rises in the east (+x), sets in the west, tilted toward the south
    const ang = (t - 0.25) * Math.PI * 2;
    const elev = Math.sin(ang);
    this.sunDir.set(Math.cos(ang), elev, -0.42).normalize();
    this.night = smooth(0.06, -0.12, elev);
    this.moonLit = elev < -0.04;
    if (this.moonLit) {
      // moon sits roughly opposite the sun, kept high enough to cast readable shadows
      this.lightDir.set(Math.cos(ang), -Math.max(0.45, -elev), -0.3).normalize();
    } else {
      this.lightDir.copyFrom(this.sunDir).scaleInPlace(-1);
      if (this.lightDir.y > -0.12) { this.lightDir.y = -0.12; this.lightDir.normalize(); }
    }

    let a: SkyKey = SKY_KEYS[0], b: SkyKey = SKY_KEYS[SKY_KEYS.length - 1];
    for (let i = 0; i < SKY_KEYS.length - 1; i++) {
      if (t >= SKY_KEYS[i].t && t <= SKY_KEYS[i + 1].t) { a = SKY_KEYS[i]; b = SKY_KEYS[i + 1]; break; }
    }
    const k = (t - a.t) / Math.max(1e-5, b.t - a.t);
    mix(this.zenith, a.zenith, b.zenith, k);
    mix(this.horizon, a.horizon, b.horizon, k);
    mix(this.sunColor, a.sun, b.sun, k);
    mix(this.fogTint, a.fogTint, b.fogTint, k);
    this.sunIntensity = a.sunIntensity + (b.sunIntensity - a.sunIntensity) * k;
    this.hemiIntensity = a.hemiIntensity + (b.hemiIntensity - a.hemiIntensity) * k;
  }

  /** "Dawn", "Day", ... for the HUD clock. */
  get label(): string {
    const t = this.t;
    if (t < 0.22 || t > 0.8) return 'Night';
    if (t < 0.3) return 'Dawn';
    if (t < 0.68) return 'Day';
    return 'Dusk';
  }
}

function mix(out: Color3, a: RGB, b: RGB, k: number): void {
  out.set(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k);
}
function smooth(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}
