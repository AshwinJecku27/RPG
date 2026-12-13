/** Global world-shape constants (island size, sea level, feature placement). */
export const WORLD = {
  seed: 1337,
  /** side length of the generated terrain square, metres */
  terrainSize: 1440,
  /** terrain grid resolution (quads per side) */
  terrainRes: 288,
  seaLevel: 0,
  /** average coastline radius: ≈ 1.1 km across, under 3 minutes at a run */
  islandRadius: 560,
  /** hill noise wavelength scale relative to the original 1120 m island */
  featureScale: 0.5,
  agora: { center: [0, 0] as [number, number], height: 24, flatRadius: 86, blendRadius: 140 },
  /** sheltered beach cove where new players wash up */
  cove: { center: [30, -480] as [number, number], radius: 125, blend: 40 },
  volcano: { center: [320, 280] as [number, number], height: 105, radius: 165, craterRadius: 34, craterDepth: 30 },
  stormspire: { center: [0, 420] as [number, number], height: 150, radius: 135 },
  labyrinth: { center: [-380, -30] as [number, number], height: 22, radius: 85 },
  sunken: { center: [-350, -350] as [number, number], radius: 130 },
  /** road half-width in metres */
  roadWidth: 4,
};

/** Where a new character washes up. */
export const SPAWN = { x: 20, z: -505, facingDeg: 10 };
/** Shrine of Five Flames sits atop the cove cliffs. */
export const SHRINE_OF_FIVE_FLAMES = { x: 61, z: -320 };
