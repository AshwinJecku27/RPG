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
    radius: 115,
    levels: 'Sanctuary',
    safe: true,
    terrain: { grass: [0.3, 0.54, 0.2], grassDry: [0.46, 0.56, 0.24], rock: [0.62, 0.6, 0.56], sand: [0.92, 0.84, 0.62] },
    atmosphere: {
      fog: [0.86, 0.8, 0.7], fogDensity: 0.00066, hemiSky: [0.72, 0.8, 0.95], hemiGround: [0.48, 0.38, 0.26],
      exposure: 1.05, contrast: 1.12, saturation: 12, tint: [1.0, 0.97, 0.92], particles: 'motes',
    },
  },
  {
    id: 'shipwreck_shore',
    name: 'Shipwreck Shore',
    subtitle: 'Where the sea gave you back',
    center: [30, -480],
    radius: 150,
    levels: 'Lv 1 – 3',
    safe: false,
    terrain: { grass: [0.3, 0.56, 0.26], grassDry: [0.46, 0.58, 0.3], rock: [0.55, 0.55, 0.56], sand: [0.96, 0.88, 0.64] },
    atmosphere: {
      fog: [0.76, 0.84, 0.88], fogDensity: 0.00072, hemiSky: [0.68, 0.82, 0.96], hemiGround: [0.5, 0.44, 0.34],
      exposure: 1.05, contrast: 1.1, saturation: 8, tint: [0.96, 0.99, 1.02], particles: 'spray',
    },
    road: [[15, -115], [35, -210], [20, -300], [40, -360], [35, -400]],
  },
  {
    id: 'olive_groves',
    name: 'Olive Groves',
    subtitle: 'The orchards of the old kings',
    center: [310, -100],
    radius: 190,
    levels: 'Lv 5 – 15',
    safe: false,
    terrain: { grass: [0.36, 0.55, 0.2], grassDry: [0.52, 0.56, 0.24], rock: [0.68, 0.62, 0.5], sand: [0.9, 0.8, 0.58] },
    atmosphere: {
      fog: [0.93, 0.82, 0.6], fogDensity: 0.00072, hemiSky: [0.85, 0.82, 0.7], hemiGround: [0.52, 0.42, 0.22],
      exposure: 1.08, contrast: 1.1, saturation: 18, tint: [1.04, 0.98, 0.86], particles: 'leaves',
    },
    road: [[115, -15], [200, -55], [260, -85]],
  },
  {
    id: 'necropolis',
    name: 'Whispering Necropolis',
    subtitle: 'The dead keep their own counsel',
    center: [-280, 240],
    radius: 160,
    levels: 'Lv 16 – 25',
    safe: false,
    terrain: { grass: [0.2, 0.42, 0.36], grassDry: [0.3, 0.44, 0.4], rock: [0.4, 0.44, 0.5], sand: [0.6, 0.64, 0.6] },
    atmosphere: {
      fog: [0.5, 0.64, 0.66], fogDensity: 0.00144, hemiSky: [0.52, 0.66, 0.72], hemiGround: [0.22, 0.26, 0.26],
      exposure: 0.95, contrast: 1.15, saturation: -18, tint: [0.88, 0.98, 1.02], particles: 'wisps',
    },
    road: [[-85, 80], [-160, 150], [-225, 200]],
  },
  {
    id: 'sunken_temple',
    name: 'Sunken Temple',
    subtitle: 'Halls the tide reclaimed',
    center: [-320, -320],
    radius: 160,
    levels: 'Lv 26 – 35',
    safe: false,
    terrain: { grass: [0.22, 0.56, 0.38], grassDry: [0.36, 0.6, 0.42], rock: [0.42, 0.52, 0.54], sand: [0.86, 0.84, 0.66] },
    atmosphere: {
      fog: [0.55, 0.75, 0.78], fogDensity: 0.00114, hemiSky: [0.55, 0.78, 0.86], hemiGround: [0.24, 0.34, 0.34],
      exposure: 1.0, contrast: 1.08, saturation: 4, tint: [0.9, 1.0, 1.02], particles: 'spray',
    },
    road: [[-80, -85], [-165, -170], [-240, -250]],
  },
  {
    id: 'ember_caldera',
    name: 'Ember Caldera',
    subtitle: 'The mountain that still remembers fire',
    center: [320, 280],
    radius: 170,
    levels: 'Lv 40 – 50',
    safe: false,
    terrain: { grass: [0.36, 0.3, 0.24], grassDry: [0.44, 0.3, 0.22], rock: [0.24, 0.2, 0.2], sand: [0.42, 0.32, 0.26] },
    atmosphere: {
      fog: [0.58, 0.36, 0.28], fogDensity: 0.00132, hemiSky: [0.9, 0.6, 0.46], hemiGround: [0.3, 0.12, 0.08],
      exposure: 1.0, contrast: 1.18, saturation: 6, tint: [1.08, 0.9, 0.8], particles: 'embers',
    },
    road: [[85, 85], [160, 150], [225, 200]],
  },
  {
    id: 'labyrinth',
    name: 'The Labyrinth',
    subtitle: 'No thread leads out',
    center: [-380, -30],
    radius: 140,
    levels: 'Lv 52 – 60',
    safe: false,
    terrain: { grass: [0.44, 0.54, 0.26], grassDry: [0.62, 0.58, 0.34], rock: [0.72, 0.6, 0.44], sand: [0.84, 0.72, 0.5] },
    atmosphere: {
      fog: [0.86, 0.72, 0.52], fogDensity: 0.00096, hemiSky: [0.86, 0.8, 0.68], hemiGround: [0.5, 0.36, 0.22],
      exposure: 1.05, contrast: 1.14, saturation: 6, tint: [1.04, 0.96, 0.86], particles: 'dust',
    },
    road: [[-115, -5], [-210, -20], [-290, -25]],
  },
  {
    id: 'stormspire',
    name: 'Stormspire Peak',
    subtitle: 'Where the sky makes war',
    center: [0, 410],
    radius: 165,
    levels: 'Lv 65 – 75',
    safe: false,
    terrain: { grass: [0.3, 0.5, 0.4], grassDry: [0.44, 0.54, 0.46], rock: [0.46, 0.46, 0.56], sand: [0.72, 0.7, 0.7] },
    atmosphere: {
      fog: [0.6, 0.56, 0.72], fogDensity: 0.0012, hemiSky: [0.62, 0.6, 0.82], hemiGround: [0.3, 0.28, 0.36],
      exposure: 0.98, contrast: 1.16, saturation: -6, tint: [0.94, 0.94, 1.06], particles: 'snow',
    },
    road: [[0, 120], [-10, 210], [5, 280]],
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
      fog: [0.1, 0.08, 0.16], fogDensity: 0.0036, hemiSky: [0.3, 0.25, 0.5], hemiGround: [0.05, 0.03, 0.08],
      exposure: 0.9, contrast: 1.2, saturation: -10, tint: [0.9, 0.85, 1.1], particles: 'wisps',
    },
  },
];

export const SURFACE_ZONES = ZONES.filter((z) => !z.hidden);
export const zoneById = (id: string): ZoneDef => ZONES.find((z) => z.id === id) ?? ZONES[0];
/** Lowest recommended level of a zone (0 for sanctuaries). */
export const zoneLevel = (id: string): number => Number(/\d+/.exec(zoneById(id).levels)?.[0] ?? 0);
