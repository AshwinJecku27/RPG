# ITHERA: Isle of the Sealed Titan (project rules)

A 3D browser multiplayer action-RPG for a private group of ~5–6 friends. The full design lives in
the original build prompt; this file is the short version every contributor (human or AI) follows.

## Design pillars (override everything else)
1. **Built for ~5 players.** Small, dense island (owner request: Agora → any zone ≈ 30–60 s run, across < 3 min).
   Agora is the hub; every route passes near it. Finding friends must be effortless.
2. **Progress together.** Level catch-up XP, party scaling / level sync, shareable story steps.
3. **Finishable story (15–25 h, 7 bosses), then the real game:** builds, Mythic farming, secrets, PvP. Lv 100 in ~30–40 h.
4. **Every class feels unique.** Weapon types are shared; the class layer (weapon skills, finishers, passives) and the
   **class-locked offhand** define identity.

## Tech stack (do not substitute without asking)
TypeScript (strict) · Vite · Babylon.js 9 (`@babylonjs/core`, `gui`, `loaders`, `materials`; `inspector` dev-only) ·
Havok physics · Supabase (Auth, Postgres + RLS, Realtime Broadcast/Presence) · GitHub Pages via Actions · lil-gui (F1).

## Security rule (never break)
- Only the Supabase **publishable** key (`sb_publishable_…`) may appear in the frontend (`src/net/supabaseConfig.ts`).
- The **secret** key (`sb_secret_…`) must never appear in code, `.env` files read by Vite, commits or logs.
- All protection = Row Level Security + `security definer` functions; elevated work goes in Edge Functions.
- `.env*` is gitignored (except `.env.example`).

## Code layout
```
src/core        engine bootstrap, Game loop, input, camera, renderer (lights/shadows/post), settings, audio, dev panel
src/net         supabase config/client, auth, presence, authority election, sync (Milestone 2+)
src/world       heightmap, terrain, sky, ocean, vegetation scatter, Agora/shore/shrine/landmark sets, atmosphere
src/combat      hit detection, damage formula, parry/dodge/posture, status effects (Milestone 3+)
src/entities    player, character model + procedural animator, targets (dummies/husks), later enemies/NPCs
src/ai src/progression src/items src/story   (later milestones)
src/ui          DOM UI: loading, main menu, HUD, modals (settings/pause/about), minimap painter
src/data        ALL content + tuning as typed TS: zones, world layout, movement, keybinds, graphics presets,
                time-of-day keys, appearances, gods…
supabase/       SQL migrations (tables + RLS) and seed data
public/assets/  models, animations, audio, textures (drop-in folders for Quaternius/Kenney/Mixamo)
```
**Rule:** no content hardcoded in logic. New zones/abilities/items/enemies/quests = edit `/src/data` only.

## Conventions
- World axes: x = east, z = north, y = up, metres. Agora at the origin, plateau height 24 m. Sea level 0.
- Models face +Z; +X is the character's right. Limb rotation: +X swings a hanging limb backward.
- Physics filter bits in `src/core/collision.ts` (WORLD=1, CHARACTER=2). Static props add colliders through
  `world/Colliders.ts` (one compound static body per set).
- Props are built with `world/meshKit.ts` `PropBuilder` (vertex-coloured primitives merged into one mesh, shared
  material). Scattered props use `ScatterLayer` (thin instances in culled spatial cells).
- UI is DOM + CSS (`src/styles/main.css`), style "Sunlit Myth": umber/bronze panels, gold rules, meander band,
  Cinzel headings, Inter body, sentence case, no all-caps labels.
- Graphics presets live in `data/graphicsPresets.ts`; auto-detected on first launch (`core/Settings.ts`).

## Workflow
- Build in milestone order (see prompt §15). Keep the game runnable after every milestone.
- After each milestone: `npm run build`, run in Playwright, look at screenshots, fix console errors, commit, push to
  `main` (deploys to GitHub Pages: `https://ashwinjecku27.github.io/RPG/`), verify the Actions run and the live URL.
- Vite `base` is `/RPG/` for builds (the repo is named `RPG`; GitHub Pages paths are case-sensitive).

## Decisions log (ambiguities resolved)
- **Assets:** the build environment cannot reach quaternius.com / kenney.nl, so Milestone 1 ships fully procedural,
  stylized stand-ins (characters, trees, buildings, audio). `CharacterModel` exposes `root`/`joints`/`meshes` so a
  rigged GLB can replace it later. See `public/assets/README.md` for the packs and file names to drop in.
- **Audio** is synthesized with WebAudio (surf, wind, lyre-and-drone score, combat/UI sounds) until CC0 packs are added.
- **Island scale (v2, owner asked for a much smaller island):** coastline radius ≈ 560 m (≈ 1.1 km across, < 3 min at
  run speed), terrain square 1440 m. All world coordinates were halved; object sizes, arenas and the Vault (y = −160)
  were not. Saves carry `data.world` (`WORLD_VERSION` in `progression/save.ts`, now 3): older surface positions are
  dropped (the character wakes at its last lit shrine, or the beach; scaled positions could land inside Agora buildings),
  and v1 fog of war is reset. Bump it whenever the layout changes again.
- **No blank pages:** uncaught errors show an on-screen message (`.fatal-error`), and `index.html` inlines a dark
  background plus a 45 s "did not start, hard reload" notice in case the module never runs (e.g. a stale cached page).
- **Day length:** 40 real minutes (`data/timeOfDay.ts`).
- **Base path:** `/RPG/` (exact repo name) rather than `/rpg/`.
- **Netcode transports:** `?net=local` runs multiplayer between browser tabs over BroadcastChannel (used for automated
  tests, no backend needed); `?net=offline` forces solo. Default is Supabase Realtime (one channel `ithera-world`,
  Presence + Broadcast event `m`). If Supabase is unreachable the game falls back to solo + localStorage saves.
- **Authority:** smallest presence `joinedAt` wins; it also renews a DB lease (`claim_authority`) so only it can write
  `world_state`. Loot is personal: the authority announces kills, each contributor rolls their own drops locally.
- **Saves:** `save_character` RPC (atomic, security invoker so RLS applies). A synchronous localStorage backup is written on
  unload; on load a newer backup wins.
- **Single camera:** the main-menu orbit and the gameplay camera are the same `UniversalCamera`, so the post pipeline
  is configured once.
- **Combat model:** victim-side resolution (`Actor.receive`). The authority simulates enemies; other clients interpolate
  proxies and forward hits (`ehit`). Every class can block and parry; tier passives are always on, the 3 passive slots
  are for the Lv 20 path passive and relics.
- **Summons and pets** reuse `Enemy` as local-only actors (team `players`, `owner` set); they are not networked.
- **Death:** respawn at the last lit shrine. PvE death costs 10 % of the level's XP (never de-levels) and drops a
  spirit bag with 25 % of carried materials (lasts 10 min). Personal loot pouches collect when walked over.
- **Gathering nodes** are placed from a per-zone seed; depletion is shared with the `node` message.
- **Party membership** travels in the presence `party` field plus full player snapshots. Duels use `Player.deathGuard`
  (no death, no penalty); open PvP is opt-in (toggle off only in a safe zone, after 60 s).
- **Fog of war:** 64×64 bit grid over `WORLD.terrainSize`, stored as a hex string in `save.data.fog`.
- **Art direction (owner: "cartoony, think Deepwoken on Roblox"):** faceted low-poly terrain and props (`toonify(mat,
  rim, strength, flat=true)` uses face normals), crisp two-band toon light with cool blue shadows, saturated palettes,
  chunky blob trees, Khronos-neutral tone mapping (ACES washed colours to pastel), light vignette, hard-edged two-tone
  clouds. Characters stay smooth-shaded with outlines and big heads.
- **The Vault** is built at y = −160 under the temple, entered from a door in the temple.
- **Keys added:** I inventory, C character, K skills, L loadout, M map, J quests, B bosses, P social, N companions,
  F pet ability, G mount, 5/6 hotbar. Dev URL params for tests: `?cls=myrmidon&lv=20&path=warlord`.
