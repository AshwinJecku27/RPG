import type { RGB } from './zones';

/** Length of a full in-game day, real seconds. */
export const DAY_LENGTH_SECONDS = 40 * 60;

/**
 * Sky/light keyframes over the day. t: 0 = midnight, 0.25 = sunrise, 0.5 = noon, 0.75 = sunset.
 */
export interface SkyKey {
  t: number;
  zenith: RGB;
  horizon: RGB;
  sun: RGB;
  sunIntensity: number;
  hemiIntensity: number;
  fogTint: RGB;
}

export const SKY_KEYS: SkyKey[] = [
  { t: 0.0, zenith: [0.02, 0.03, 0.09], horizon: [0.08, 0.1, 0.2], sun: [0.55, 0.65, 0.95], sunIntensity: 0.35, hemiIntensity: 0.32, fogTint: [0.16, 0.19, 0.3] },
  { t: 0.2, zenith: [0.04, 0.06, 0.16], horizon: [0.2, 0.18, 0.3], sun: [0.6, 0.66, 0.95], sunIntensity: 0.3, hemiIntensity: 0.35, fogTint: [0.26, 0.26, 0.38] },
  { t: 0.255, zenith: [0.2, 0.3, 0.55], horizon: [0.98, 0.58, 0.36], sun: [1.0, 0.55, 0.3], sunIntensity: 1.0, hemiIntensity: 0.5, fogTint: [0.9, 0.66, 0.52] },
  { t: 0.32, zenith: [0.25, 0.48, 0.82], horizon: [0.9, 0.82, 0.7], sun: [1.0, 0.86, 0.66], sunIntensity: 2.2, hemiIntensity: 0.65, fogTint: [0.92, 0.86, 0.76] },
  { t: 0.5, zenith: [0.2, 0.47, 0.86], horizon: [0.78, 0.86, 0.92], sun: [1.0, 0.96, 0.88], sunIntensity: 2.8, hemiIntensity: 0.75, fogTint: [0.85, 0.89, 0.92] },
  { t: 0.68, zenith: [0.24, 0.42, 0.75], horizon: [0.96, 0.8, 0.58], sun: [1.0, 0.8, 0.52], sunIntensity: 2.3, hemiIntensity: 0.65, fogTint: [0.96, 0.84, 0.66] },
  { t: 0.745, zenith: [0.22, 0.24, 0.48], horizon: [1.0, 0.5, 0.28], sun: [1.0, 0.5, 0.24], sunIntensity: 1.2, hemiIntensity: 0.5, fogTint: [0.92, 0.58, 0.42] },
  { t: 0.8, zenith: [0.05, 0.07, 0.18], horizon: [0.24, 0.18, 0.3], sun: [0.6, 0.66, 0.95], sunIntensity: 0.3, hemiIntensity: 0.36, fogTint: [0.26, 0.24, 0.36] },
  { t: 1.0, zenith: [0.02, 0.03, 0.09], horizon: [0.08, 0.1, 0.2], sun: [0.55, 0.65, 0.95], sunIntensity: 0.35, hemiIntensity: 0.32, fogTint: [0.16, 0.19, 0.3] },
];

/** Golden hour, used by the main menu shot. */
export const MENU_TIME = 0.705;
/** Time of day when a new session starts. */
export const START_TIME = 0.33;
