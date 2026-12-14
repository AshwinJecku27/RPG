import {
  Engine, HavokPlugin, Scene, UniversalCamera, Vector3,
} from '@babylonjs/core';
import HavokPhysics from '@babylonjs/havok';
import havokWasmUrl from '@babylonjs/havok/lib/esm/HavokPhysics.wasm?url';
import { Renderer } from './Renderer';
import { TimeOfDay } from './TimeOfDay';
import { Input } from './Input';
import { ThirdPersonCamera } from './ThirdPersonCamera';
import { Settings, detectGraphicsLevel } from './Settings';
import { Audio } from './Audio';
import { DevPanel } from './DevPanel';
import { World } from '../world/World';
import { Player, type FxRef } from '../entities/Player';
import { APPEARANCES } from '../data/appearances';
import { MENU_TIME, START_TIME } from '../data/timeOfDay';
import { CAMERA } from '../data/movement';
import type { GraphicsLevel } from '../data/graphicsPresets';
import { MainMenu } from '../ui/MainMenu';
import { HUD, type AbilitySlot } from '../ui/HUD';
import { SettingsModal, PauseModal, CreditsModal, Modal } from '../ui/Modals';
import { paintIslandMap } from '../ui/mapImage';
import { Overlay } from '../ui/Overlay';
import { Toasts } from '../ui/Toasts';
import { LoginModal } from '../ui/LoginModal';
import { Auth, type AuthUser } from '../net/Auth';
import { supabaseReachable } from '../net/supabaseClient';
import { LocalTransport, SoloTransport, SupabaseTransport, watchOnline, type PeerInfo, type Transport } from '../net/Transport';
import { NetSession } from '../net/NetSession';
import { PlayerSync } from '../net/PlayerSync';
import { LocalSaveStore, SupabaseSaveStore, type SaveStore } from '../net/SaveStore';
import { newCharacter, type CharacterSave } from '../progression/save';
import { NET } from '../data/net';
import { CombatWorld } from '../combat/CombatWorld';
import { CharacterState } from '../progression/CharacterState';
import { EnemyManager, packHit, unpackHit, VAULT_Y, type KillInfo } from '../ai/EnemyManager';
import { LootDrops } from '../items/LootDrops';
import { Interactables } from '../world/Interactables';
import { RemotePlayer } from '../entities/RemotePlayer';
import type { Actor, HitInfo } from '../combat/Actor';
import { ABILITIES } from '../data/abilities';
import { CLASSES } from '../data/classes';
import { ENEMIES, type EnemyDef } from '../data/enemies';
import { BOSSES } from '../data/bosses';
import { COMBAT } from '../data/combat';
import { enemyXp, catchUpBonus, partyBonus } from '../data/xpCurve';
import { rollLoot, itemName, rarityColor } from '../items/Inventory';
import { itemDef } from '../data/items';
import { CLASS_WEAPON, OAR, WEAPON_TYPES } from '../data/weapons';
import type { AttackDef, ClassId, ItemInstance, WeaponType } from '../data/types';
import { GameUI } from '../ui/GameUI';
import { Story } from '../story/Story';
import { SHRINES } from '../data/shrines';
import { zoneById } from '../data/zones';
import { Pets } from '../pets/Pets';
import { Social } from '../net/Social';

type State = 'loading' | 'menu' | 'playing' | 'paused';

/** Look up the attack a remote player performed, for visual replay. */
function attackFor(cls: ClassId | null, w: WeaponType | null, ref: FxRef): AttackDef | null {
  if (ref.k === 'ab') return null;
  const base = w ? WEAPON_TYPES[w] : OAR;
  const layer = cls && w ? CLASS_WEAPON[cls]?.[w] : undefined;
  if (ref.k === 'heavy') return layer?.heavy ?? base.heavy;
  const light = layer?.light ? [...layer.light] : [...base.light];
  if (layer?.finisher) light[light.length - 1] = layer.finisher;
  return light[ref.i % light.length] ?? null;
}

/** Top-level game: owns the engine, scene, world, player and UI, and runs the frame loop. */
export class Game {
  readonly engine: Engine;
  readonly scene: Scene;
  readonly camera: UniversalCamera;
  readonly renderer: Renderer;
  readonly tod = new TimeOfDay();
  readonly settings = new Settings();
  readonly audio = new Audio();
  readonly input: Input;
  readonly world: World;
  readonly tpc: ThirdPersonCamera;
  player!: Player;
  state: State = 'loading';
  private menu!: MainMenu;
  hud!: HUD;
  private settingsModal!: SettingsModal;
  private pauseModal!: PauseModal;
  private creditsModal!: CreditsModal;
  private menuAngle = 0.6;
  private hitStop = 0;
  private hasPlayed = false;
  private wasLocked = false;
  private hintTimer = 0;
  private detectedLevel: GraphicsLevel = 'medium';
  private transition = 0;
  readonly auth = new Auth();
  net: NetSession | null = null;
  sync: PlayerSync | null = null;
  store: SaveStore = new LocalSaveStore();
  save!: CharacterSave;
  cs!: CharacterState;
  overlay!: Overlay;
  toasts!: Toasts;
  private login!: LoginModal;
  private connecting = false;
  private autosaveT = 0;
  private knownPeers = new Set<string>();
  combat!: CombatWorld;
  enemies: EnemyManager | null = null;
  drops!: LootDrops;
  readonly interact = new Interactables();
  ui!: GameUI;
  story!: Story;
  pets!: Pets;
  social!: Social;
  private vignetteT = 0;
  private respawnT = 0;
  private playtimeAcc = 0;
  private lastZone = '';
  private bossFocus: string | null = null;

  constructor(canvas: HTMLCanvasElement, private uiRoot: HTMLElement) {
    this.engine = new Engine(canvas, false, { stencil: true, powerPreference: 'high-performance', preserveDrawingBuffer: false }, false);
    this.scene = new Scene(this.engine);
    this.scene.skipPointerMovePicking = true;
    this.camera = new UniversalCamera('camera', new Vector3(0, 300, -1000), this.scene);
    this.camera.minZ = 0.25;
    this.camera.maxZ = 5200;
    this.camera.fov = (CAMERA.fov * Math.PI) / 180;
    this.camera.inputs.clear();
    this.renderer = new Renderer(this.engine, this.scene, this.camera);
    this.input = new Input(canvas);
    this.world = new World(this.scene);
    this.tpc = new ThirdPersonCamera(this.scene, this.camera);
    window.addEventListener('resize', () => this.engine.resize());
    (window as unknown as { ithera: Game }).ithera = this;
  }

  async init(progress: (p: number, label: string) => void): Promise<void> {
    progress(0.02, 'Waking the old powers');
    const havok = await HavokPhysics({ locateFile: () => havokWasmUrl });
    this.scene.enablePhysics(new Vector3(0, -9.81, 0), new HavokPlugin(true, havok));

    this.detectedLevel = detectGraphicsLevel(this.engine);
    await this.world.build(this.renderer, (p, l) => progress(0.05 + p * 0.85, l));

    progress(0.93, 'Drawing the charts');
    await new Promise((r) => requestAnimationFrame(r));
    this.combat = new CombatWorld(this.scene);
    this.combat.groundAt = (x, z, y) => (y < -60 ? VAULT_Y : this.world.hm.getHeight(x, z));
    this.player = new Player(this.scene, APPEARANCES.castaway, this.world.spawn, this.world.spawnYaw);
    this.player.world = this.combat;
    this.renderer.addShadowCasters(this.player.model.meshes);
    this.drops = new LootDrops(this.scene);
    this.wirePlayerFx();

    // UI
    this.menu = new MainMenu(this.uiRoot, {
      onPlay: () => { void this.play(); },
      onSettings: () => this.settingsModal.open(),
      onCredits: () => this.creditsModal.open(),
      onClick: () => { this.audio.start(); this.audio.click(); },
    });
    this.overlay = new Overlay(this.uiRoot, this.scene, this.camera, this.engine);
    this.hud = new HUD(this.uiRoot);
    this.toasts = new Toasts(this.uiRoot);
    this.login = new LoginModal(this.uiRoot, this.auth);
    const mapImg = paintIslandMap(this.world.hm, 512);
    this.hud.setMap(mapImg, this.world.hm);
    this.settingsModal = new SettingsModal(this.uiRoot, this.settings, () => this.detectedLevel);
    this.creditsModal = new CreditsModal(this.uiRoot);
    this.pauseModal = new PauseModal(this.uiRoot, {
      resume: () => this.resume(),
      settings: () => this.settingsModal.open(),
      controls: () => { this.hud.toggleHint(true); this.hintTimer = 0; this.pauseModal.close(); },
      quit: () => { this.pauseModal.onClose = null; this.pauseModal.close(); this.pauseModal.onClose = () => this.resume(); this.toMenu(); },
    });
    this.ui = new GameUI(this, this.uiRoot, mapImg);
    new DevPanel(this.scene, this.tod, this.renderer, () => this.world.sky);

    this.applySettings();
    this.settings.onChange(() => this.applySettings());

    window.addEventListener('keydown', (e) => this.onKey(e));
    window.addEventListener('beforeunload', () => this.flushSave(true));
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.flushSave(true); });
    document.addEventListener('pointerlockchange', () => this.onPointerLockChange());

    progress(1, 'The island awaits');
    this.state = 'menu';
    this.tod.t = MENU_TIME;
    this.tod.paused = true;
    this.world.atmosphere.fogScale = 0.45;
    this.engine.runRenderLoop(() => this.frame());
  }

  /** Called once the loading screen has faded. */
  showMenu(): void { this.menu.show(); }

  private applySettings(): void {
    const s = this.settings.data;
    const level = s.graphics === 'auto' ? this.detectedLevel : s.graphics;
    if (level !== this.renderer.level || !this.appliedOnce) {
      this.renderer.applyPreset(level);
      const p = this.renderer.preset;
      this.world.vegetation.setQuality(p.vegetationDensity, p.grassDistance);
      this.world.atmosphere.setParticleScale(p.particles);
      if (this.combat) this.combat.vfx.particleScale = p.particles;
      this.appliedOnce = true;
    }
    this.camera.fov = (s.fov * Math.PI) / 180;
    this.tpc.sensitivity = CAMERA.sensitivity * s.sensitivity;
    this.tpc.invertY = s.invertY;
    this.hud.showFps = s.showFps;
    this.audio.volumes = { master: s.masterVolume, music: s.musicVolume, sfx: s.sfxVolume, ambient: s.ambientVolume };
    this.audio.applyVolumes();
  }
  private appliedOnce = false;

  private wirePlayerFx(): void {
    const p = this.player;
    const c = this.combat;
    c.onLocalHit = (heavy, crit) => {
      this.lastCombatAt = performance.now();
      this.hitStop = heavy ? COMBAT.hitStop.heavy : crit ? COMBAT.hitStop.crit : COMBAT.hitStop.light;
      this.tpc.shake(heavy ? 0.2 : 0.1, 0.16);
    };
    c.onNumber = (pos, text, kind) => this.overlay.number(pos, text, kind);
    c.onSound = (s, pos) => {
      if (Vector3.DistanceSquared(pos, p.position) > 60 * 60) return;
      const a = this.audio;
      ({ hit: () => a.hit(), crit: () => a.crit(), block: () => a.block(), parry: () => a.parry(), boom: () => a.boom(), zap: () => a.zap(), shoot: () => a.shoot(), magic: () => a.magic() })[s]();
    };
    p.onAction = (a) => {
      if (a === 'dodge') this.audio.dodge();
      else if (a === 'attack1' || a === 'attack2' || a === 'attack3' || a === 'heavy' || a === 'thrust' || a === 'slam') this.audio.swing();
      else if (a === 'none') this.audio.jump();
    };
    p.onFootstep = () => this.audio.footstep(p.position.y < 3);
    p.onMessage = (t) => this.toasts.show(t, 'info', 1400);
    p.onDamaged = (hit, res) => {
      this.lastCombatAt = performance.now();
      this.pets?.interrupt();
      if (this.pets?.riding) this.pets.dismount();
      if (res.dealt > 0) {
        this.overlay.number(p.aimPoint, `${Math.round(res.dealt)}`, 'taken');
        this.vignetteT = 0.25;
        this.tpc.shake(0.12 + Math.min(0.3, res.dealt / p.maxHp), 0.2);
        this.audio.hurt();
      }
      void hit;
    };
    p.onParry = (hit) => {
      this.hitStop = COMBAT.hitStop.parry;
      this.tpc.shake(0.15, 0.15);
      this.audio.parry();
      this.overlay.number(p.aimPoint, 'Parry!', 'parry');
      this.combat.vfx.ring(p.aimPoint, 1.8, [1.6, 1.4, 0.7], 0.35, 0.15);
      this.routeParry(hit);
    };
    p.onDeath = (hit) => this.onPlayerDeath(hit);
    p.onSummon = (k, n, d, pw) => this.enemies?.spawnSummon(p, p.state.power * pw, k, n, d);
    p.onKillCheck = () => p.onKill();
    p.onCastFx = (ref, aim) => this.net?.send({ t: 'fx', r: ref, ax: aim ? [+aim.x.toFixed(1), +aim.y.toFixed(1), +aim.z.toFixed(1)] : null, yw: +p.yaw.toFixed(2) });
    p.onThorns = (hit) => {
      const src = this.combat.actors.get(hit.sourceId);
      if (src) this.combat.deliver(p.casterView, src, this.combat.makeHit(p.casterView, src, 0.4, 'physical', false, {}, 4));
    };
  }

  private routeParry(hit: HitInfo): void {
    if (hit.sourceKind === 'enemy') {
      const e = this.enemies?.byId.get(hit.sourceId);
      if (e && e.local) e.parried();
      else this.net?.toAuthority({ t: 'eparried', id: hit.sourceId });
    } else if (hit.sourceKind === 'player') this.net?.sendTo(hit.sourceId, { t: 'pparried' });
  }

  // ------------------------------------------------------------------ state changes
  private async play(): Promise<void> {
    if (this.connecting) return;
    this.audio.start();
    if (!this.save) {
      this.connecting = true;
      let ok = false;
      try { ok = await this.connect(); } catch (e) { console.error(e); this.menu.setStatus(`Could not start: ${(e as Error).message}`); }
      this.connecting = false;
      if (!ok) return;
      this.menu.setStatus('');
    }
    this.menu.hide();
    this.state = 'playing';
    this.input.enabled = true;
    this.world.atmosphere.fogScale = 1;
    if (!this.hasPlayed) {
      this.hasPlayed = true;
      this.tod.t = START_TIME;
      const sp = this.save.pos;
      const shrine = SHRINES.find((s) => s.id === this.save.data.lastShrine);
      if (sp) {
        // never restore inside the ground (the terrain can change between versions)
        const ground = sp.y > -60 ? this.world.hm.getHeight(sp.x, sp.z) + 0.3 : -Infinity;
        this.player.teleport(new Vector3(sp.x, Math.max(sp.y, ground), sp.z), sp.yaw);
      } else if (shrine) {
        this.player.teleport(new Vector3(shrine.x + 2, this.world.hm.getHeight(shrine.x + 2, shrine.z + 2) + 0.3, shrine.z + 2), 0);
      } else this.player.teleport(this.world.spawn, this.world.spawnYaw);
      this.hintTimer = 16;
      this.hud.toggleHint(true);
      this.story.begin();
    }
    this.tod.paused = false;
    this.tpc.snapBehind(this.player.position, this.player.yaw);
    this.transition = 1;
    this.hud.show();
    setTimeout(() => this.hud.showBanner(this.world.atmosphere.currentZone), 900);
    this.input.lock();
  }

  private pause(): void {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.input.enabled = false;
    this.input.clear();
    this.input.unlock();
    this.pauseModal.open();
  }

  private resume(): void {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    this.input.enabled = true;
    this.input.lock();
  }

  /** A game panel (inventory, map…) opened: free the mouse but keep the world running. */
  panelOpened(): void {
    this.input.enabled = false;
    this.input.clear();
    this.input.unlock();
  }

  panelClosed(): void {
    if (this.state !== 'playing' || Modal.anyOpen || this.ui.anyOpen) return;
    this.input.enabled = true;
    this.input.lock();
  }

  private toMenu(): void {
    this.flushSave();
    this.state = 'menu';
    this.input.enabled = false;
    this.input.unlock();
    this.hud.hide();
    this.menu.show();
    this.tod.paused = true;
    this.tod.t = MENU_TIME;
    this.world.atmosphere.fogScale = 0.45;
  }

  // ------------------------------------------------------------------ accounts & network
  private askLogin(): Promise<AuthUser | 'offline' | 'cancel'> {
    return new Promise((resolve) => {
      this.login.onDone = resolve;
      this.login.open();
      watchOnline((n) => this.login.setOnline(n)).then((stop) => {
        const prev = this.login.onDone;
        this.login.onDone = (r) => { stop(); prev?.(r); };
      }).catch(() => this.login.setOnline([]));
    });
  }

  /** Resolve account → save → network. Returns false if the player backed out. */
  private async connect(): Promise<boolean> {
    const params = new URLSearchParams(location.search);
    const mode = params.get('net');
    let transport: Transport;
    let signedIn = false;
    let name = 'Castaway';
    if (mode === 'local') {
      let slot = params.get('slot');
      if (!slot) { slot = sessionStorage.getItem('ithera.slot') ?? Math.random().toString(36).slice(2, 7); sessionStorage.setItem('ithera.slot', slot); }
      this.store = new LocalSaveStore(`local.${slot}`);
      transport = new LocalTransport(`local_${slot}`);
      name = params.get('name') ?? `Traveller ${slot.toUpperCase()}`;
    } else if (mode === 'offline') {
      this.store = new LocalSaveStore('offline');
      transport = new SoloTransport('solo');
    } else {
      this.menu.setStatus('Reaching the island…');
      const reachable = await supabaseReachable();
      let user: AuthUser | null = null;
      if (reachable) {
        user = await this.auth.restore().catch(() => null);
        if (!user) {
          this.menu.setStatus('');
          const r = await this.askLogin();
          if (r === 'cancel') return false;
          if (r !== 'offline') user = r;
        }
      } else {
        this.toasts.show('The island server is out of reach, so this session is offline.', 'warn', 6000);
      }
      if (user) {
        this.store = new SupabaseSaveStore(user.id);
        transport = new SupabaseTransport(user.id);
        signedIn = true;
        name = user.username;
      } else {
        this.store = new LocalSaveStore('offline');
        transport = new SoloTransport('solo');
      }
    }
    this.menu.setStatus('Reading your fate…');
    let save = await this.store.load().catch((e: Error) => { this.toasts.show(`Could not load your save: ${e.message}`, 'warn'); return null; });
    if (!save) save = newCharacter(name);
    if (signedIn || mode === 'local') save.name = name;
    this.save = save;
    this.setupCharacter(params);

    this.menu.setStatus('Joining the others…');
    this.net = new NetSession(transport, signedIn);
    try {
      await this.net.connect(this.peerInfo());
    } catch (e) {
      console.warn('[net] falling back to solo', e);
      this.toasts.show('Could not join the shared world. Playing solo for now.', 'warn', 6000);
      this.net = new NetSession(new SoloTransport('solo'), signedIn);
      await this.net.connect(this.peerInfo());
    }
    this.wireNet();
    return true;
  }

  /** Build derived character state and apply it to the player model. */
  private setupCharacter(params: URLSearchParams): void {
    this.cs = new CharacterState(this.save);
    this.player.state = this.cs;
    // developer shortcuts for automated tests: ?cls=magus&lv=20
    const dcls = params.get('cls') as ClassId | null;
    if (dcls && CLASSES[dcls] && !this.save.cls) { this.chooseClass(dcls, true); }
    const dlv = Number(params.get('lv'));
    if (dlv > this.save.level) { this.save.level = Math.min(100, dlv); this.cs.autoLoadout(); this.cs.recompute(); }
    const dpath = params.get('path');
    if (dpath && !this.save.path) this.cs.choosePath(dpath);
    this.cs.onChange = () => { this.player.applyState(); this.refreshLook(); };
    this.player.applyState(true);
    this.refreshLook();
    this.story = new Story(this);
    this.pets = new Pets(this);
    this.cs.inv.onChange = () => { this.cs.recompute(); this.story?.onInventory(); this.ui?.refresh(); };
  }

  /** Swap the model to the class look and current gear. */
  refreshLook(): void {
    const s = this.save;
    const p = this.player;
    const look = s.cls ? CLASSES[s.cls].look : APPEARANCES.castaway;
    const wantKey = s.cls ?? 'castaway';
    if ((p.model.root.metadata as { look?: string } | null)?.look !== wantKey) {
      this.renderer.removeShadowCasters(p.model.meshes);
      const pos = p.model.root.position.clone();
      p.model.dispose();
      const model = new (p.model.constructor as typeof import('../entities/CharacterModel').CharacterModel)(this.scene, look, 'player');
      (p as unknown as { model: unknown }).model = model;
      (p as unknown as { anim: unknown }).anim = new (p.anim.constructor as typeof import('../entities/CharacterAnimator').CharacterAnimator)(model);
      model.root.position.copyFrom(pos);
      model.root.metadata = { look: wantKey };
      this.renderer.addShadowCasters(model.meshes);
    }
    const w = this.cs.inv.equipped('weapon');
    const o = this.cs.inv.equipped('offhand');
    const wd = w ? itemDef(w.def) : undefined;
    const od = o ? itemDef(o.def) : undefined;
    const wm = this.cs.moveset.model;
    p.model.setGear(w || !s.cls ? wm : 'none', od?.offhandType ?? 'none', wd?.tint ?? od?.tint);
    this.renderer.addShadowCasters(p.model.meshes);
  }

  chooseClass(cls: ClassId, silent = false): void {
    const s = this.save;
    this.cs.chooseClass(cls);
    const c = CLASSES[cls];
    for (const id of [c.startWeapon, c.startOffhand]) {
      const it = this.cs.inv.addById(id, 1);
      if (it) this.cs.inv.equip(it.uid, cls, s.level, c.weapons);
    }
    this.cs.inv.addById('c_potion_small', 3);
    s.data.hotbar = ['c_potion_small', null];
    s.flags.chose_class = true;
    this.cs.recompute();
    this.player?.applyState(true);
    if (this.player) this.refreshLook();
    if (!silent) {
      this.toasts.show(`${c.godName} answers. You are a ${c.name}.`, 'good', 5000);
      this.audio.levelUp();
      this.combat.vfx.burst(this.player.position.add(new Vector3(0, 1, 0)), c.fx[0], 60, { speed: 5, up: 2, life: 1.2 });
      this.combat.vfx.ring(this.player.position, 6, c.fx[0], 1, 0.3);
      this.story.onFlag('chose_class');
    }
  }

  private joinedAt = Date.now();
  peerInfo(): PeerInfo {
    return {
      id: this.net?.selfId ?? 'solo', name: this.save.name, joinedAt: this.joinedAt, level: this.save.level,
      cls: this.save.cls, zone: this.world.atmosphere.currentZone.id, party: this.social?.partyId ?? null,
    };
  }

  private wireNet(): void {
    const net = this.net!;
    this.player.id = net.selfId;
    this.combat.localId = net.selfId;
    this.combat.add(this.player);
    this.social = new Social(this, net);
    this.combat.hostile = (a, b) => this.isHostile(a, b);
    this.sync = new PlayerSync(this.scene, net, this.overlay, this.renderer);
    this.sync.makeSnap = () => {
      const p = this.player, a = p.lastAnim;
      return {
        x: +p.position.x.toFixed(2), y: +p.position.y.toFixed(2), z: +p.position.z.toFixed(2), yw: +p.yaw.toFixed(3),
        a: a.action, at: +a.actionT.toFixed(2), sp: +a.speed.toFixed(2), lx: +a.localMove.x.toFixed(2), lz: +a.localMove.z.toFixed(2),
        g: a.grounded ? 1 : 0, vy: +a.verticalVel.toFixed(1), sr: a.sprinting ? 1 : 0, hp: Math.round(p.alive ? Math.max(1, p.hp) : 0), mhp: Math.round(p.maxHp),
        mount: p.mounted ? this.pets.activeDef ?? null : null,
      };
    };
    this.sync.makeFull = () => {
      const w = this.cs.inv.equipped('weapon'), o = this.cs.inv.equipped('offhand');
      const wd = w ? itemDef(w.def) : undefined, od = o ? itemDef(o.def) : undefined;
      return {
        nm: this.save.name, cls: this.save.cls, lv: this.save.level, wm: w || !this.save.cls ? this.cs.moveset.model : 'none', om: od?.offhandType ?? 'none',
        tn: (wd?.tint ?? od?.tint ?? null) as [number, number, number] | null, pvp: this.save.data.pvp ? 1 : 0, pt: this.social.partyId, zn: this.world.atmosphere.currentZone.id,
        ttl: this.social.title(),
      };
    };
    this.sync.relation = (r) => (this.social.partyId && r.party === this.social.partyId ? 'party' : this.isHostile(this.player, r) ? 'hostile' : 'player');
    this.sync.onJoin = (r) => { r.team = 'players'; this.combat.add(r); };
    this.sync.onLeave = (r) => { this.combat.remove(r.id); this.social.onLeave(r.id); };
    RemotePlayer.route = (r, hit) => {
      if (hit.sourceKind === 'enemy') net.sendTo(r.id, { t: 'edmg', h: packHit(hit), e: hit.sourceId });
      else net.sendTo(r.id, { t: 'pdmg', h: packHit({ ...hit, pvp: true }) });
      return { kind: 'hit', dealt: hit.amount * (hit.sourceKind === 'enemy' ? 1 : COMBAT.pvpDamage) * 0.8, killed: false };
    };
    RemotePlayer.routeAid = (r, a) => net.sendTo(r.id, { t: 'aid', a });
    net.on('aid', (m) => this.player.aid(m.a as never));
    net.on('pdmg', (m) => {
      const hit = unpackHit(m.h as never);
      if (!this.isHostileId(hit.sourceId)) return;
      const res = this.player.receive(hit);
      if (res.killed) { net.sendTo(hit.sourceId, { t: 'pkill', v: this.save.name }); this.social.onPvpDeath(hit.sourceId); }
    });
    net.on('pparried', () => this.player.parried(COMBAT.parryPosture));
    net.on('pkill', (m) => this.social.onPvpKill(m.from as string, m.v as string));
    net.on('fx', (m) => {
      const r = this.sync?.remotes.get(m.from as string);
      if (!r) return;
      const ref = m.r as FxRef;
      const caster = { actor: r, stats: () => ({ id: r.id, name: r.name, kind: 'player' as const, team: r.team, level: r.level, power: 1, stats: { vigor: 0, might: 0, arcana: 0, finesse: 0, fortitude: 0, spirit: 0 }, mods: {} }),
        target: () => null, aimPoint: () => (m.ax ? new Vector3(...(m.ax as [number, number, number])) : r.position.add(new Vector3(Math.sin(r.yaw) * 10, 0, Math.cos(r.yaw) * 10))),
        color: r.cls ? CLASSES[r.cls].fx[0] : [1, 1, 1] as [number, number, number] };
      const effects = ref.k === 'ab' ? ABILITIES[ref.id]?.effects : attackFor(r.cls, (WEAPON_BY_MODEL[r.weaponModel] ?? null), ref)?.effects;
      if (effects) this.combat.cast(caster, effects, { visualOnly: true, yaw: m.yw as number, aimAt: m.ax ? new Vector3(...(m.ax as [number, number, number])) : undefined });
    });
    net.onPeers = (peers) => {
      for (const p of peers) {
        if (p.id !== net.selfId && !this.knownPeers.has(p.id) && this.state !== 'menu') this.toasts.show(`${p.name} washed ashore`, 'good');
        this.knownPeers.add(p.id);
      }
      for (const id of [...this.knownPeers]) {
        if (!peers.some((p) => p.id === id)) {
          this.knownPeers.delete(id);
          const r = this.sync?.remotes.get(id);
          if (r) this.toasts.show(`${r.name} left the isle`, 'info');
        }
      }
    };
    const prevAuth = net.onAuthorityChange;
    net.onAuthorityChange = (mine) => {
      prevAuth?.(mine);
      if (mine && net.online && net.peers.length > 1) this.toasts.show('You now keep the island’s balance (world authority)', 'info');
    };
    for (const p of net.peers) this.knownPeers.add(p.id);
    // enemies
    this.enemies = new EnemyManager(this.scene, this.world.hm, this.combat, net, this.overlay, this.renderer);
    this.enemies.onKill = (k) => this.onKill(k);
    this.enemies.onPlayerHit = (hit) => { if (this.player.alive) this.player.receive(hit); };
    this.enemies.partyPlayers = () => this.playerActors();
    this.enemies.onBossPhase = (e, ph) => {
      const b = e.bossDef;
      if (!b) return;
      if (Vector3.Distance(e.position, this.player.position) > b.arenaRadius * 2) return;
      if (ph === -1) { this.toasts.show(`${b.name}: “${b.phases[0].line}”`, 'boss', 6000); this.audio.bossHorn(); this.ui.bossIntro(b); }
      else if (ph >= 0) { this.toasts.show(`${b.name}: “${b.phases[ph].line}”`, 'boss', 6000); this.audio.bossHorn(); this.tpc.shake(0.4, 0.6); }
    };
    this.drops.onCollect = (items, gold, pos) => this.collect(items, gold, pos);
    this.story.wire(net);
    this.pets.wire(net);
  }

  /** Every actor on the players' side (enemy AI targets). */
  playerActors(): Actor[] {
    const out: Actor[] = [this.player];
    if (this.sync) for (const r of this.sync.remotes.values()) out.push(r);
    for (const a of this.combat.actors.values()) if ((a.kind === 'pet' || a.kind === 'enemy') && a.team === 'players' && a.alive) out.push(a);
    return out;
  }

  isHostileId(id: string): boolean {
    const a = this.combat.actors.get(id);
    return !!a && this.isHostile(this.player, a);
  }

  /** Team rules plus PvP: two players fight only when both are flagged, outside sanctuaries, and not partied. */
  isHostile(a: Actor, b: Actor): boolean {
    if (a.team === 'neutral' || b.team === 'neutral') return false;
    if (a.team !== b.team) return true;
    const pa = a.kind === 'player' || a.kind === 'remote';
    const pb = b.kind === 'player' || b.kind === 'remote';
    if (!pa || !pb || a === b) return false;
    if (this.social?.inDuel(a.id, b.id)) return true;
    if (!a.pvp || !b.pvp) return false;
    if (a.party && a.party === b.party) return false;
    const za = this.world.hm.zoneAt(a.position.x, a.position.z), zb = this.world.hm.zoneAt(b.position.x, b.position.z);
    if (za.safe || zb.safe || a.position.y < -60) return false;
    if (SHRINES.some((s) => Math.hypot(a.position.x - s.x, a.position.z - s.z) < s.safeRadius || Math.hypot(b.position.x - s.x, b.position.z - s.z) < s.safeRadius)) return false;
    return true;
  }

  // ------------------------------------------------------------------ rewards
  private onKill(k: KillInfo): void {
    const me = this.net?.selfId ?? 'solo';
    const party = this.social?.partyMembers() ?? [];
    const contributed = k.contributors.includes(me);
    const shared = !contributed && k.contributors.some((c) => party.includes(c)) && Vector3.Distance(k.pos, this.player.position) < 80;
    if (!contributed && !shared) return;
    const def: EnemyDef | undefined = ENEMIES[k.def] ?? (BOSSES[k.def] as unknown as EnemyDef);
    if (!def) return;
    const my = this.save.level;
    const diff = k.level - my;
    const mult = diff < -12 ? 0.1 : diff < -7 ? 0.4 : diff < -3 ? 0.8 : diff > 4 ? 1.25 : 1;
    const top = Math.max(my, ...(this.net?.peers.map((p) => p.level) ?? [my]));
    const partyLv = (this.net?.peers ?? []).filter((p) => party.includes(p.id)).map((p) => p.level);
    let xp = enemyXp(k.level, k.elite, k.boss) * mult * (def.xpMult && !k.elite && !k.boss ? def.xpMult : 1);
    xp *= 1 + catchUpBonus(my, top) + partyBonus(my, partyLv);
    if (def.passive) xp *= 0.5;
    this.gainXp(Math.round(xp), k.pos);
    const gold = Math.round(def.gold[0] + Math.random() * (def.gold[1] - def.gold[0]));
    const luck = this.pets?.lootLuck ?? 0;
    const items = rollLoot(def.loot, k.level, this.save.cls, luck);
    if (items.length || gold) this.drops.spawn(k.pos, items, gold);
    if (k.boss) this.onBossKilled(k.def);
    this.story.onKill(k.def);
    this.pets?.onKill(k.level);
    this.player.onKill();
  }

  private onBossKilled(id: string): void {
    const b = BOSSES[id];
    if (!b) return;
    const s = this.save;
    const rec = s.bossKills[id] ?? { count: 0, last: null };
    rec.count++;
    rec.last = new Date().toISOString();
    s.bossKills[id] = rec;
    const first = !s.flags[b.flag];
    s.flags[b.flag] = true;
    this.ui.victory(b, first);
    this.audio.levelUp();
    this.story.onFlag(b.flag);
    void this.store.save(s);
  }

  gainXp(xp: number, pos?: Vector3): void {
    if (xp <= 0) return;
    const before = this.save.level;
    const ups = this.cs.addXp(xp);
    if (pos) this.overlay.number(this.player.aimPoint.add(new Vector3(0, 0.6, 0)), `+${xp} XP`, 'xp');
    if (pos) this.pets?.addXp(Math.round(xp * 0.5));
    if (ups > 0) {
      this.player.applyState();
      this.player.hp = this.player.maxHp;
      this.player.mana = this.player.maxMana;
      this.audio.levelUp();
      this.ui.levelUp(this.save.level, before);
      this.combat.vfx.burst(this.player.position.add(new Vector3(0, 1, 0)), [1.5, 1.2, 0.5], 70, { speed: 4, up: 2.5, life: 1.3, size: 0.4 });
      this.combat.vfx.ring(this.player.position.add(new Vector3(0, 0.2, 0)), 5, [1.5, 1.2, 0.5], 1, 0.3);
      if (this.cs.pathPending()) this.toasts.show('Level 20: choose your path in the skill tree (K)', 'good', 8000);
      else if (this.cs.pendingTier()) this.toasts.show('A new talent tier is open in the skill tree (K)', 'good', 6000);
      if (this.cs.pointsFree() > 0) this.toasts.show(`${this.cs.pointsFree()} stat points to spend (C)`, 'info', 4000);
      this.story.onLevel(this.save.level);
      this.net?.transport.updatePresence?.(this.peerInfo());
    }
  }

  /** Put drop contents in the bag; returns whatever did not fit. */
  private collect(items: ItemInstance[], gold: number, pos: Vector3): ItemInstance[] {
    void pos;
    if (gold > 0) { this.save.gold += gold; this.overlay.number(this.player.aimPoint, `+${gold} gold`, 'info'); }
    const left: ItemInstance[] = [];
    for (const it of items) {
      if (this.cs.inv.add(it)) {
        this.toasts.show(`${itemName(it)}${it.qty > 1 ? ` ×${it.qty}` : ''}`, 'loot', 2600, rarityColor(it.rarity));
        if (!this.save.data.seenLoot.includes(it.def)) this.save.data.seenLoot.push(it.def);
        this.story.onItem(it.def);
      } else left.push(it);
    }
    if (left.length) this.toasts.show('Your bag is full', 'warn', 2000);
    this.audio.pickup();
    return left;
  }

  /** Add items straight to the bag (quests, crafting), dropping at your feet if full. */
  give(defId: string, qty = 1): void {
    const it = this.cs.inv.addById(defId, qty);
    if (it) { this.toasts.show(`${itemName(it)}${qty > 1 ? ` ×${qty}` : ''}`, 'loot', 2600, rarityColor(it.rarity)); this.story.onItem(defId); }
    else {
      const r = rollLoot('none', 1, null);
      void r;
      const inst = { uid: `${Date.now()}`, def: defId, rarity: itemDef(defId)?.rarity ?? 'common', qty, stats: {}, sockets: [], location: 'bag' as const };
      this.drops.spawn(this.player.position, [inst], 0);
    }
  }

  // ------------------------------------------------------------------ death
  private onPlayerDeath(hit: HitInfo | null): void {
    this.audio.death();
    this.pets?.interrupt();
    this.pets?.dismount();
    if (!hit?.pvp) {
      // PvE: lose 10% of progress toward the next level and drop a spirit bag with a quarter of carried materials
      this.save.xp = Math.max(0, Math.round(this.save.xp - this.cs.xpNeeded() * 0.1));
      const bag: ItemInstance[] = [];
      for (const it of this.cs.inv.bag()) {
        if (!it.def.startsWith('mat_')) continue;
        const n = Math.floor(it.qty * 0.25);
        if (n <= 0) continue;
        it.qty -= n;
        bag.push({ ...it, uid: `${it.uid}_sb${Date.now() % 100000}`, qty: n });
      }
      if (bag.length) this.drops.spawn(this.player.position.clone(), bag, 0);
    }
    this.respawnT = 6;
    this.player.lockTarget = null;
    this.ui.death(hit ? hit.sourceName : 'the island', this.respawnT);
    this.net?.send({ t: 'died', by: hit?.sourceName ?? '' });
  }

  respawn(): void {
    const sh = SHRINES.find((s) => s.id === this.save.data.lastShrine) ?? SHRINES[0];
    const pos = new Vector3(sh.x + 2, this.world.hm.getHeight(sh.x + 2, sh.z + 2) + 0.2, sh.z + 2);
    this.player.revive(1, pos);
    this.ui.death(null, 0);
    this.tpc.snapBehind(this.player.position, this.player.yaw);
  }

  /** Teleport (fast travel, vault entry). */
  travel(pos: Vector3, yaw?: number): void {
    this.player.teleport(pos, yaw);
    this.tpc.snapBehind(this.player.position, this.player.yaw);
    this.transition = 1;
    this.combat.vfx.burst(pos.add(new Vector3(0, 1, 0)), [1.4, 1.2, 0.6], 40, { speed: 3, up: 2 });
  }

  /** Write the save: async to the store; on unload also a synchronous local backup. */
  flushSave(unloading = false): void {
    if (!this.save || !this.player) return;
    const p = this.player.position;
    if (this.state !== 'menu' && this.player.alive) this.save.pos = { x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2), yaw: +this.player.yaw.toFixed(3) };
    this.pets?.persist();
    if (unloading) { this.store.backup(this.save); this.net?.send({ t: 'bye' }); }
    void this.store.save(this.save);
  }

  private onKey(e: KeyboardEvent): void {
    if (this.state !== 'playing') return;
    if (e.code === 'Escape' && !Modal.anyOpen && !this.ui.anyOpen) { e.preventDefault(); this.pause(); return; }
    if (this.ui.handleKey(e)) return;
    if (!this.input.enabled) return;
    if (e.code === 'KeyH') { this.hud.toggleHint(); this.hintTimer = 0; }
  }

  private onPointerLockChange(): void {
    const locked = this.input.isLocked;
    if (!locked && this.wasLocked && this.state === 'playing' && !this.ui.anyOpen && !Modal.anyOpen) this.pause();
    this.wasLocked = locked;
  }

  // ------------------------------------------------------------------ frame
  private abilitySlots(): AbilitySlot[] {
    const lo = this.save.data.loadout;
    const ids = [...lo.actives, lo.ultimate];
    const keys = ['1', '2', '3', '4', 'R'];
    return ids.map((id, i) => {
      const a = id ? ABILITIES[id] : undefined;
      const cd = a ? this.player.cooldowns.get(a.id) ?? 0 : 0;
      const cdr = this.cs.cdrMul * (1 - (a ? this.cs.mods.abilityCdr?.[a.id] ?? 0 : 0) / 100);
      const c = a?.color ?? [1, 1, 1];
      return {
        id: a?.id ?? null, icon: a?.icon ?? 'lock', color: `rgb(${c.map((v) => Math.round(Math.min(1, v) * 255)).join(',')})`, name: a ? `${a.name}: ${a.desc}` : 'Empty',
        cd, cdMax: (a?.cooldown ?? 1) * cdr, ok: !!a && this.player.mana >= (a.mana ?? 0), key: keys[i],
      };
    });
  }

  private frame(): void {
    const rawDt = Math.min(this.engine.getDeltaTime() / 1000, 0.1);
    let dt = rawDt;
    if (this.hitStop > 0) { this.hitStop -= rawDt; dt = rawDt * 0.08; }

    this.tod.update(rawDt);

    if (this.state === 'menu' || this.state === 'loading') {
      this.menuAngle += rawDt * 0.03;
      const r = 330;
      const pos = new Vector3(Math.sin(this.menuAngle) * r, 95 + Math.sin(this.menuAngle * 0.7) * 12, Math.cos(this.menuAngle) * r);
      this.camera.position.copyFrom(pos);
      this.camera.setTarget(new Vector3(Math.sin(this.menuAngle + 0.5) * 30, 24, Math.cos(this.menuAngle + 0.5) * 30));
      this.world.update(rawDt, pos, new Vector3(0, 0, 0), this.tod, this.renderer, this.state === 'loading');
    } else {
      const playing = this.state === 'playing';
      const p = this.player;
      this.combat.night = this.tod.night > 0.5;
      // camera aim point for ranged attacks
      const camF = this.camera.getForwardRay(60);
      p.camAim.copyFrom(camF.origin.add(camF.direction.scale(40)));
      p.update(dt, playing && this.input.enabled ? this.input : null, this.tpc, this.combat.actors.values());
      this.tpc.lockTarget = p.lockTarget?.aimPoint ?? null;
      this.tpc.update(rawDt, this.input, p.position);
      this.world.update(dt, this.camera.position, p.position, this.tod, this.renderer, this.transition > 0.99);
      this.transition = 0;
      this.combat.update(dt);
      if (this.enemies) {
        this.enemies.night = this.tod.night > 0.5;
        this.enemies.beginFrame(dt);
        this.enemies.update(dt, this.camera.position, this.playerActors(), p.lockTarget?.id ?? null);
      }
      this.sync?.update(rawDt, this.camera.position);
      this.drops.update(rawDt, p.position, p.alive);
      this.pets?.update(dt);
      this.story?.update(rawDt);
      this.ui.update(rawDt);
      this.social?.update(rawDt);
      this.autosaveT += rawDt;
      this.playtimeAcc += rawDt;
      if (this.autosaveT > NET.autosave) { this.autosaveT = 0; this.save.data.playtime += Math.round(this.playtimeAcc); this.playtimeAcc = 0; this.flushSave(); }

      // interaction prompt
      const near = p.alive && playing ? this.interact.nearest(p.position, p.facing) : null;
      if (near) {
        const label = typeof near.label === 'function' ? near.label() : near.label;
        this.overlay.setPrompt(label, near.pos.add(new Vector3(0, near.height ?? 1.6, 0)));
        if (this.input.enabled && this.input.wasPressed('interact')) near.act();
      } else this.overlay.setPrompt(null);
      if (this.input.enabled && playing) {
        if (this.input.keyPressed('Digit5')) this.useHotbar(0);
        if (this.input.keyPressed('Digit6')) this.useHotbar(1);
        if (this.input.wasPressed('pet')) this.pets.useAbility();
      }
      // death timer
      if (!p.alive && this.respawnT > 0) {
        this.respawnT -= rawDt;
        this.ui.deathTimer(this.respawnT);
      }
      // zone change hooks
      const zone = this.world.atmosphere.currentZone;
      if (zone.id !== this.lastZone) { this.lastZone = zone.id; this.story.onZone(zone.id); this.net?.transport.updatePresence?.(this.peerInfo()); }
      // underground
      if (p.position.y < -60) this.world.atmosphere.currentZone = zoneById('titans_vault');

      this.overlay.update(rawDt);
      this.vignetteT -= rawDt;
      this.ui.vignette(this.vignetteT > 0 || (p.alive && p.hp < p.maxHp * 0.25));

      const boss = this.enemies?.nearestBoss(p.position, 120) ?? null;
      if (boss && boss.engaged && this.bossFocus !== boss.id) this.bossFocus = boss.id;
      if (!boss) this.bossFocus = null;
      const bd = boss?.bossDef;
      const tgt = p.lockTarget;
      this.hud.update(rawDt, {
        hp: Math.max(0, p.hp), maxHp: p.maxHp,
        stamina: p.stamina, maxStamina: p.maxStamina,
        mana: p.mana, maxMana: p.maxMana,
        posture: p.posture, maxPosture: p.maxPosture,
        playerPos: p.position, playerYaw: p.yaw, cameraYaw: this.tpc.yaw,
        zone: this.world.atmosphere.currentZone, timeLabel: this.tod.label,
        lockName: tgt ? `${tgt.name} · Lv ${tgt.level}` : null, lockPoint: tgt?.aimPoint ?? null, lockHp: tgt ? tgt.hp / tgt.maxHp : null,
        name: this.save.name, level: this.save.level, xp: this.save.xp, xpNext: this.cs.xpNeeded(), gold: this.save.gold,
        abilities: this.abilitySlots(), hotbar: this.ui.hotbarView(),
        statuses: p.statuses.summary(), runes: this.save.cls === 'runeblade' ? p.runes : 0, runeMax: this.save.cls === 'runeblade' ? COMBAT.runeMax + (p.state.mods.special?.includes('rune_max') ? 2 : 0) : 0,
        stars: p.stars.length,
        boss: bd && boss ? { name: bd.name, title: bd.title, hp: boss.hp, maxHp: boss.maxHp, phase: bd.phases[boss.phase]?.name ?? '', enraged: boss.enraged } : null,
        party: this.social?.partyFrames() ?? [],
        tracker: this.story?.tracker() ?? [],
        pet: this.pets?.frame() ?? null,
      }, this.scene, this.camera, this.engine);
      this.hud.setClickHint(playing && !this.input.isLocked && !this.ui.anyOpen);

      if (this.hintTimer > 0) {
        this.hintTimer -= rawDt;
        if (this.hintTimer <= 0) this.hud.toggleHint(false);
      }
      // audio: closeness to the sea, altitude
      const coast = this.world.hm.coastRadius(p.position.x, p.position.z);
      const sea = Math.max(0, Math.min(1, 1 - (coast - Math.hypot(p.position.x, p.position.z)) / 160)) * (p.position.y < 25 ? 1 : 0.4);
      this.audio.update(rawDt, Math.max(sea, p.position.y < 4 && p.position.y > -60 ? 0.9 : 0), p.position.y);
    }
    if (this.state === 'menu') this.audio.update(rawDt, 0.4, 100);
    this.input.endFrame();
    this.scene.render();
  }

  /** hit or hurt in the last few seconds, or a hostile is close and aware of us */
  inCombat(): boolean {
    if (performance.now() - this.lastCombatAt < 6000) return true;
    for (const e of this.enemies?.enemies ?? []) if (e.alive && !e.owner && e.target === this.player && Vector3.DistanceSquared(e.position, this.player.position) < 900) return true;
    return false;
  }
  lastCombatAt = 0;

  useHotbar(i: number): void {
    const id = this.save.data.hotbar[i];
    if (!id) return;
    this.ui.useItemById(id);
  }
}

/** remote weapon model → weapon type (for replaying their swings) */
const WEAPON_BY_MODEL: Record<string, WeaponType> = { sword: 'sword', spear: 'spear', greatsword: 'greatsword', daggers: 'daggers', bow: 'bow', starbow: 'bow', staff: 'staff', orb: 'orb' };
