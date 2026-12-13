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
import { Player } from '../entities/Player';
import { APPEARANCES } from '../data/appearances';
import { MENU_TIME, START_TIME } from '../data/timeOfDay';
import { CAMERA } from '../data/movement';
import type { GraphicsLevel } from '../data/graphicsPresets';
import { MainMenu } from '../ui/MainMenu';
import { HUD } from '../ui/HUD';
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

type State = 'loading' | 'menu' | 'playing' | 'paused';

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
  private state: State = 'loading';
  private menu!: MainMenu;
  private hud!: HUD;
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
  overlay!: Overlay;
  toasts!: Toasts;
  private login!: LoginModal;
  private connecting = false;
  private autosaveT = 0;
  private knownPeers = new Set<string>();

  constructor(canvas: HTMLCanvasElement, private ui: HTMLElement) {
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
    this.player = new Player(this.scene, APPEARANCES.castaway, this.world.spawn, this.world.spawnYaw);
    this.renderer.addShadowCasters(this.player.model.meshes);
    this.wirePlayerFx();

    // UI
    this.menu = new MainMenu(this.ui, {
      onPlay: () => { void this.play(); },
      onSettings: () => this.settingsModal.open(),
      onCredits: () => this.creditsModal.open(),
      onClick: () => { this.audio.start(); this.audio.click(); },
    });
    this.overlay = new Overlay(this.ui, this.scene, this.camera, this.engine);
    this.hud = new HUD(this.ui);
    this.toasts = new Toasts(this.ui);
    this.login = new LoginModal(this.ui, this.auth);
    this.hud.setMap(paintIslandMap(this.world.hm, 512), this.world.hm);
    this.settingsModal = new SettingsModal(this.ui, this.settings, () => this.detectedLevel);
    this.creditsModal = new CreditsModal(this.ui);
    this.pauseModal = new PauseModal(this.ui, {
      resume: () => this.resume(),
      settings: () => this.settingsModal.open(),
      controls: () => { this.hud.toggleHint(true); this.hintTimer = 0; this.pauseModal.close(); },
      quit: () => { this.pauseModal.onClose = null; this.pauseModal.close(); this.pauseModal.onClose = () => this.resume(); this.toMenu(); },
    });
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
    this.player.onHit = () => {
      this.hitStop = 0.07;
      this.tpc.shake(0.12, 0.18);
      this.audio.hit();
    };
    this.player.onAction = (a) => {
      if (a === 'attack1' || a === 'attack2') this.audio.swing();
      else if (a === 'dodge') this.audio.dodge();
      else if (a === 'none') this.audio.jump();
    };
    this.player.onFootstep = () => this.audio.footstep(this.player.position.y < 3);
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
      if (sp) this.player.teleport(new Vector3(sp.x, sp.y, sp.z), sp.yaw);
      else this.player.teleport(this.world.spawn, this.world.spawnYaw);
      this.hintTimer = 16;
      this.hud.toggleHint(true);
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

  private joinedAt = Date.now();
  peerInfo(): PeerInfo {
    return {
      id: this.net?.selfId ?? 'solo', name: this.save.name, joinedAt: this.joinedAt, level: this.save.level,
      cls: this.save.cls, zone: this.world.atmosphere.currentZone.id, party: null,
    };
  }

  private wireNet(): void {
    const net = this.net!;
    this.sync = new PlayerSync(this.scene, net, this.overlay, this.renderer);
    this.sync.makeSnap = () => {
      const p = this.player, a = p.lastAnim;
      return {
        x: +p.position.x.toFixed(2), y: +p.position.y.toFixed(2), z: +p.position.z.toFixed(2), yw: +p.yaw.toFixed(3),
        a: a.action, at: +a.actionT.toFixed(2), sp: +a.speed.toFixed(2), lx: +a.localMove.x.toFixed(2), lz: +a.localMove.z.toFixed(2),
        g: a.grounded ? 1 : 0, vy: +a.verticalVel.toFixed(1), sr: a.sprinting ? 1 : 0, hp: Math.round(p.hp), mhp: Math.round(p.maxHp),
      };
    };
    this.sync.makeFull = () => ({
      nm: this.save.name, cls: this.save.cls, lv: this.save.level, wm: this.player.model.look.weapon ?? 'none', om: this.player.model.look.offhand ?? 'none',
      tn: null, pvp: this.save.data.pvp ? 1 : 0, pt: null, zn: this.world.atmosphere.currentZone.id, ttl: '',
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
    net.onAuthorityChange = (mine) => {
      if (mine && net.online && net.peers.length > 1) this.toasts.show('You now keep the island’s balance (world authority)', 'info');
    };
    for (const p of net.peers) this.knownPeers.add(p.id);
  }

  /** Write the save: async to the store; on unload also a synchronous local backup. */
  flushSave(unloading = false): void {
    if (!this.save || !this.player) return;
    const p = this.player.position;
    if (this.state !== 'menu') this.save.pos = { x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2), yaw: +this.player.yaw.toFixed(3) };
    if (unloading) { this.store.backup(this.save); this.net?.send({ t: 'bye' }); }
    void this.store.save(this.save);
  }

  private onKey(e: KeyboardEvent): void {
    if (this.state !== 'playing') return;
    if (e.code === 'Escape' && !Modal.anyOpen) { e.preventDefault(); this.pause(); }
    if (e.code === 'KeyH') { this.hud.toggleHint(); this.hintTimer = 0; }
  }

  private onPointerLockChange(): void {
    const locked = this.input.isLocked;
    if (!locked && this.wasLocked && this.state === 'playing') this.pause();
    this.wasLocked = locked;
  }

  // ------------------------------------------------------------------ frame
  private frame(): void {
    const rawDt = Math.min(this.engine.getDeltaTime() / 1000, 0.1);
    let dt = rawDt;
    if (this.hitStop > 0) { this.hitStop -= rawDt; dt = rawDt * 0.08; }

    this.tod.update(rawDt);

    if (this.state === 'menu' || this.state === 'loading') {
      this.menuAngle += rawDt * 0.03;
      const r = 620;
      const pos = new Vector3(Math.sin(this.menuAngle) * r, 150 + Math.sin(this.menuAngle * 0.7) * 20, Math.cos(this.menuAngle) * r);
      this.camera.position.copyFrom(pos);
      this.camera.setTarget(new Vector3(Math.sin(this.menuAngle + 0.5) * 60, 30, Math.cos(this.menuAngle + 0.5) * 60));
      this.world.update(rawDt, pos, new Vector3(0, 0, 0), this.tod, this.renderer, this.state === 'loading');
    } else {
      const playing = this.state === 'playing';
      this.player.update(dt, playing ? this.input : null, this.tpc, this.world.targets);
      this.tpc.lockTarget = this.player.lockTarget?.aimPoint ?? null;
      this.tpc.update(rawDt, playing ? this.input : (this.input as Input), this.player.position);
      this.world.update(dt, this.camera.position, this.player.position, this.tod, this.renderer, this.transition > 0.99);
      this.transition = 0;
      this.sync?.update(rawDt, this.camera.position);
      this.autosaveT += rawDt;
      if (this.autosaveT > NET.autosave) { this.autosaveT = 0; this.flushSave(); }
      this.overlay.update(rawDt);

      this.hud.update(rawDt, {
        hp: this.player.hp, maxHp: this.player.maxHp,
        stamina: this.player.stamina, maxStamina: this.player.maxStamina,
        mana: this.player.mana, maxMana: this.player.maxMana,
        posture: this.player.posture, maxPosture: this.player.maxPosture,
        playerPos: this.player.position, playerYaw: this.player.yaw, cameraYaw: this.tpc.yaw,
        zone: this.world.atmosphere.currentZone, timeLabel: this.tod.label,
        lockName: this.player.lockTarget?.name ?? null, lockPoint: this.player.lockTarget?.aimPoint ?? null,
      }, this.scene, this.camera, this.engine);
      this.hud.setClickHint(playing && !this.input.isLocked);

      if (this.hintTimer > 0) {
        this.hintTimer -= rawDt;
        if (this.hintTimer <= 0) this.hud.toggleHint(false);
      }
      // audio: closeness to the sea, altitude
      const p = this.player.position;
      const coast = this.world.hm.coastRadius(p.x, p.z);
      const sea = Math.max(0, Math.min(1, 1 - (coast - Math.hypot(p.x, p.z)) / 160)) * (p.y < 25 ? 1 : 0.4);
      this.audio.update(rawDt, Math.max(sea, p.y < 4 ? 0.9 : 0), p.y);
    }
    if (this.state === 'menu') this.audio.update(rawDt, 0.4, 100);
    this.input.endFrame();
    this.scene.render();
  }
}
