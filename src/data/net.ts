/** Network tuning. Supabase Realtime counts messages, so rates stay modest for a 5–6 player group. */
export const NET = {
  /** player snapshot rate (Hz) */
  snapshotHz: 12,
  /** enemy state broadcast rate from the authority (Hz) */
  enemyHz: 8,
  /** interpolation delay for remote entities (s) */
  interpDelay: 0.11,
  /** extra reach the authority tolerates when validating a hit (m), to absorb latency */
  hitTolerance: 3.5,
  /** authority lease length in the database (s) */
  leaseSeconds: 30,
  /** autosave interval (s) */
  autosave: 60,
  /** enemies are simulated only within this distance of some player (m) */
  simRadius: 110,
  /** remote entities beyond this distance are hidden (m) */
  viewRadius: 240,
};
