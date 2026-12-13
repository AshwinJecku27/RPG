/** Player movement + stamina tuning. Exposed in the F1 dev panel. */
export const MOVEMENT = {
  walkSpeed: 2.6,
  runSpeed: 6.6,
  sprintSpeed: 10.2,
  airControl: 3.5,
  jumpHeight: 1.5,
  gravity: 24,
  turnRate: 14,
  dodgeSpeed: 12.5,
  dodgeDuration: 0.5,
  /** invulnerable window from dodge start, seconds */
  dodgeIFrames: 0.2,
  capsuleHeight: 1.8,
  capsuleRadius: 0.38,
};

export const STAMINA = {
  max: 100,
  regenPerSec: 26,
  regenDelay: 0.7,
  sprintPerSec: 12,
  dodgeCost: 22,
  jumpCost: 8,
  lightAttackCost: 9,
};

export const CAMERA = {
  distance: 5.2,
  minDistance: 2.2,
  maxDistance: 11,
  height: 1.55,
  shoulder: 0.45,
  fov: 62,
  sensitivity: 0.0024,
  minPitch: -0.55,
  maxPitch: 1.15,
  smoothing: 16,
  lockOnRange: 30,
};
