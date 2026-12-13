/** Global world-shape constants (island size, sea level, feature placement). */
export const WORLD = {
  seed: 1337,
  /** side length of the generated terrain square, metres */
  terrainSize: 2800,
  /** terrain grid resolution (quads per side) */
  terrainRes: 448,
  seaLevel: 0,
  /** average coastline radius */
  islandRadius: 1120,
  agora: { center: [0, 0] as [number, number], height: 24, flatRadius: 150, blendRadius: 250 },
  /** sheltered beach cove where new players wash up */
  cove: { center: [60, -960] as [number, number], radius: 250, blend: 70 },
  volcano: { center: [640, 560] as [number, number], height: 175, radius: 330, craterRadius: 55, craterDepth: 48 },
  stormspire: { center: [0, 840] as [number, number], height: 255, radius: 260 },
  labyrinth: { center: [-760, -60] as [number, number], height: 30, radius: 170 },
  sunken: { center: [-700, -700] as [number, number], radius: 260 },
  /** road half-width in metres */
  roadWidth: 5,
};

/** Where a new character washes up. */
export const SPAWN = { x: 40, z: -1010, facingDeg: 10 };
/** Shrine of Five Flames sits atop the cove cliffs. */
export const SHRINE_OF_FIVE_FLAMES = { x: 122, z: -640 };
