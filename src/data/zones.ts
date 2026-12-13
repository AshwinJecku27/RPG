/**
 * Zone definitions. All world-layout content lives here: add a zone by adding an entry.
 * Coordinates: x = east, z = north, metres. Agora sits at the origin.
 */
export type RGB = [number, number, number];

export type ParticleKind = 'dust' | 'spray' | 'leaves' | 'wisps' | 'embers' | 'motes' | 'snow' | 'none';

export interface ZoneDef {
  id: string;
  name: string;
  subtitle: string;
  center: [number, number];
  radius: number;
  /** level range shown on the zone banner */
  levels: string;
  safe: boolean;
  /** hidden zones (underground) are skipped for surface detection */
  hidden?: boolean;
  terrain: { grass: RGB; grassDry: RGB; rock: RGB; sand: RGB };
  atmosphere: {
    fog: RGB;
    fogDensity: number;
    hemiSky: RGB;
    hemiGround: RGB;
    /** colour grading: exposure, contrast, saturation (-100..100) */
    exposure: number;
    contrast: number;
    saturation: number;
    tint: RGB;
    particles: ParticleKind;
  };
  /** road from Agora to this zone, as waypoints after the Agora gate */
  road?: [number, number][];
}

export const ZONES: ZoneDef[] = [
  {
    id: 'agora',
    name: 'Agora',
    subtitle: 'Heart of Ithera',
    center: [0, 0],
    radius: 230,
    levels: 'Sanctuary',
    safe: true,
    terrain: { grass: [0.47, 0.56, 0.24], grassDry: [0.66, 0.62, 0.33], rock: [0.62, 0.56, 0.48], sand: [0.86, 0.78, 0.6] },
    atmosphere: {
      fog: [0.86, 0.8, 0.7], fogDensity: 0.0011, hemiSky: [0.72, 0.8, 0.95], hemiGround: [0.48, 0.38, 0.26],
      exposure: 1.05, contrast: 1.12, saturation: 12, tint: [1.0, 0.97, 0.92], particles: 'motes',
    },
  },
  {
    id: 'shipwreck_shore',
    name: 'Shipwreck Shore',
    subtitle: 'Where the sea gave you back',
    center: [60, -960],
    radius: 300,
    levels: 'Lv 1 – 3',
    safe: false,
    terrain: { grass: [0.44, 0.55, 0.3], grassDry: [0.62, 0.62, 0.38], rock: [0.5, 0.48, 0.45], sand: [0.9, 0.82, 0.62] },
    atmosphere: {
      fog: [0.76, 0.84, 0.88], fogDensity: 0.0012, hemiSky: [0.68, 0.82, 0.96], hemiGround: [0.5, 0.44, 0.34],
      exposure: 1.05, contrast: 1.1, saturation: 8, tint: [0.96, 0.99, 1.02], particles: 'spray',
    },
    road: [[30, -230], [70, -420], [40, -600], [80, -720], [70, -800]],
  },
  {
    id: 'olive_groves',
    name: 'Olive Groves',
    subtitle: 'The orchards of the old kings',
    center: [620, -200],
    radius: 380,
    levels: 'Lv 5 – 15',
    safe: false,
    terrain: { grass: [0.55, 0.58, 0.24], grassDry: [0.74, 0.66, 0.3], rock: [0.66, 0.58, 0.46], sand: [0.86, 0.76, 0.56] },
    atmosphere: {
      fog: [0.93, 0.82, 0.6], fogDensity: 0.0012, hemiSky: [0.85, 0.82, 0.7], hemiGround: [0.52, 0.42, 0.22],
      exposure: 1.08, contrast: 1.1, saturation: 18, tint: [1.04, 0.98, 0.86], particles: 'leaves',
    },
    road: [[230, -30], [400, -110], [520, -170]],
  },
  {
    id: 'necropolis',
    name: 'Whispering Necropolis',
    subtitle: 'The dead keep their own counsel',
    center: [-560, 480],
    radius: 320,
    levels: 'Lv 16 – 25',
    safe: false,
    terrain: { grass: [0.3, 0.4, 0.36], grassDry: [0.42, 0.46, 0.4], rock: [0.42, 0.45, 0.46], sand: [0.6, 0.62, 0.58] },
    atmosphere: {
      fog: [0.5, 0.64, 0.66], fogDensity: 0.0024, hemiSky: [0.52, 0.66, 0.72], hemiGround: [0.22, 0.26, 0.26],
      exposure: 0.95, contrast: 1.15, saturation: -18, tint: [0.88, 0.98, 1.02], particles: 'wisps',
    },
    road: [[-170, 160], [-320, 300], [-450, 400]],
  },
  {
    id: 'sunken_temple',
    name: 'Sunken Temple',
    subtitle: 'Halls the tide reclaimed',
    center: [-640, -640],
    radius: 320,
    levels: 'Lv 26 – 35',
    safe: false,
    terrain: { grass: [0.32, 0.5, 0.36], grassDry: [0.48, 0.56, 0.4], rock: [0.42, 0.5, 0.5], sand: [0.78, 0.76, 0.62] },
    atmosphere: {
      fog: [0.55, 0.75, 0.78], fogDensity: 0.0019, hemiSky: [0.55, 0.78, 0.86], hemiGround: [0.24, 0.34, 0.34],
      exposure: 1.0, contrast: 1.08, saturation: 4, tint: [0.9, 1.0, 1.02], particles: 'spray',
    },
    road: [[-160, -170], [-330, -340], [-480, -500]],
  },
  {
    id: 'ember_caldera',
    name: 'Ember Caldera',
    subtitle: 'The mountain that still remembers fire',
    center: [640, 560],
    radius: 340,
    levels: 'Lv 40 – 50',
    safe: false,
    terrain: { grass: [0.36, 0.3, 0.24], grassDry: [0.44, 0.3, 0.22], rock: [0.24, 0.2, 0.2], sand: [0.42, 0.32, 0.26] },
    atmosphere: {
      fog: [0.58, 0.36, 0.28], fogDensity: 0.0022, hemiSky: [0.9, 0.6, 0.46], hemiGround: [0.3, 0.12, 0.08],
      exposure: 1.0, contrast: 1.18, saturation: 6, tint: [1.08, 0.9, 0.8], particles: 'embers',
    },
    road: [[170, 170], [320, 300], [450, 400]],
  },
  {
    id: 'labyrinth',
    name: 'The Labyrinth',
    subtitle: 'No thread leads out',
    center: [-760, -60],
    radius: 280,
    levels: 'Lv 52 – 60',
    safe: false,
    terrain: { grass: [0.56, 0.52, 0.3], grassDry: [0.72, 0.6, 0.38], rock: [0.66, 0.54, 0.4], sand: [0.82, 0.7, 0.5] },
    atmosphere: {
      fog: [0.86, 0.72, 0.52], fogDensity: 0.0016, hemiSky: [0.86, 0.8, 0.68], hemiGround: [0.5, 0.36, 0.22],
      exposure: 1.05, contrast: 1.14, saturation: 6, tint: [1.04, 0.96, 0.86], particles: 'dust',
    },
    road: [[-230, -10], [-420, -40], [-580, -50]],
  },
  {
    id: 'stormspire',
    name: 'Stormspire Peak',
    subtitle: 'Where the sky makes war',
    center: [0, 820],
    radius: 330,
    levels: 'Lv 65 – 75',
    safe: false,
    terrain: { grass: [0.4, 0.46, 0.38], grassDry: [0.52, 0.52, 0.44], rock: [0.46, 0.44, 0.5], sand: [0.7, 0.68, 0.66] },
    atmosphere: {
      fog: [0.6, 0.56, 0.72], fogDensity: 0.002, hemiSky: [0.62, 0.6, 0.82], hemiGround: [0.3, 0.28, 0.36],
      exposure: 0.98, contrast: 1.16, saturation: -6, tint: [0.94, 0.94, 1.06], particles: 'snow',
    },
    road: [[0, 240], [-20, 420], [10, 560]],
  },
  {
    id: 'titans_vault',
    name: "Titan's Vault",
    subtitle: 'Beneath everything, he waits',
    center: [0, 0],
    radius: 120,
    levels: 'Lv 85 – 90',
    safe: false,
    hidden: true,
    terrain: { grass: [0.2, 0.2, 0.3], grassDry: [0.2, 0.2, 0.3], rock: [0.15, 0.14, 0.2], sand: [0.2, 0.2, 0.25] },
    atmosphere: {
      fog: [0.1, 0.08, 0.16], fogDensity: 0.006, hemiSky: [0.3, 0.25, 0.5], hemiGround: [0.05, 0.03, 0.08],
      exposure: 0.9, contrast: 1.2, saturation: -10, tint: [0.9, 0.85, 1.1], particles: 'wisps',
    },
  },
];

export const SURFACE_ZONES = ZONES.filter((z) => !z.hidden);
export const zoneById = (id: string): ZoneDef => ZONES.find((z) => z.id === id) ?? ZONES[0];
/** Lowest recommended level of a zone (0 for sanctuaries). */
export const zoneLevel = (id: string): number => Number(/\d+/.exec(zoneById(id).levels)?.[0] ?? 0);
