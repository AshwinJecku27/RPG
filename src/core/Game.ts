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
      onPlay: () => this.play(),
      onSettings: () => this.settingsModal.open(),
      onCredits: () => this.creditsModal.open(),
      onClick: () => { this.audio.start(); this.audio.click(); },
    });
    this.hud = new HUD(this.ui);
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
  private play(): void {
    this.audio.start();
    this.menu.hide();
    this.state = 'playing';
    this.input.enabled = true;
    this.world.atmosphere.fogScale = 1;
    if (!this.hasPlayed) {
      this.hasPlayed = true;
      this.tod.t = START_TIME;
      this.player.teleport(this.world.spawn, this.world.spawnYaw);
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
    this.state = 'menu';
    this.input.enabled = false;
    this.input.unlock();
    this.hud.hide();
    this.menu.show();
    this.tod.paused = true;
    this.tod.t = MENU_TIME;
    this.world.atmosphere.fogScale = 0.45;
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
