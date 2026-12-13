import { DEFAULT_KEYBINDS, type Action } from '../data/keybinds';

/** Keyboard/mouse state with action mapping and pointer lock. */
export class Input {
  private down = new Set<string>();
  private pressed = new Set<string>();
  private released = new Set<string>();
  binds: Record<Action, string[]> = structuredClone(DEFAULT_KEYBINDS);
  mouseDX = 0;
  mouseDY = 0;
  wheel = 0;
  enabled = false;
  /** Mouse buttons: 0 left, 1 middle, 2 right */
  private mouseDown = new Set<number>();
  private mousePressed = new Set<number>();
  private mouseReleased = new Set<number>();
  private mouseDownAt = new Map<number, number>();

  constructor(private canvas: HTMLCanvasElement) {
    window.addEventListener('keydown', (e) => {
      if (!this.enabled) return;
      if (isTyping(e)) return;
      if (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      if (!this.down.has(e.code)) this.pressed.add(e.code);
      this.down.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      if (this.down.has(e.code)) this.released.add(e.code);
      this.down.delete(e.code);
    });
    window.addEventListener('blur', () => this.clear());
    canvas.addEventListener('mousedown', (e) => {
      if (!this.enabled) return;
      if (!this.isLocked) this.lock();
      if (e.button === 1) e.preventDefault();
      this.mouseDown.add(e.button);
      this.mousePressed.add(e.button);
      this.mouseDownAt.set(e.button, performance.now());
    });
    window.addEventListener('mouseup', (e) => {
      if (this.mouseDown.has(e.button)) this.mouseReleased.add(e.button);
      this.mouseDown.delete(e.button);
    });
    window.addEventListener('mousemove', (e) => {
      if (!this.enabled) return;
      if (this.isLocked) {
        this.mouseDX += e.movementX;
        this.mouseDY += e.movementY;
      }
    });
    canvas.addEventListener('wheel', (e) => {
      if (!this.enabled) return;
      this.wheel += Math.sign(e.deltaY);
      e.preventDefault();
    }, { passive: false });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  get isLocked(): boolean { return document.pointerLockElement === this.canvas; }

  lock(): void {
    try {
      const r = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      if (r && typeof r.catch === 'function') r.catch(() => undefined);
    } catch { /* pointer lock unavailable */ }
  }

  unlock(): void { if (this.isLocked) document.exitPointerLock(); }

  isDown(a: Action): boolean { return this.binds[a].some((k) => this.down.has(k)); }
  wasPressed(a: Action): boolean { return this.binds[a].some((k) => this.pressed.has(k)); }
  wasReleased(a: Action): boolean { return this.binds[a].some((k) => this.released.has(k)); }
  keyPressed(code: string): boolean { return this.pressed.has(code); }

  mouseIsDown(b: number): boolean { return this.mouseDown.has(b); }
  mouseWasPressed(b: number): boolean { return this.mousePressed.has(b); }
  mouseWasReleased(b: number): boolean { return this.mouseReleased.has(b); }
  /** how long (s) a mouse button has been held */
  mouseHeldFor(b: number): number {
    if (!this.mouseDown.has(b)) return 0;
    return (performance.now() - (this.mouseDownAt.get(b) ?? performance.now())) / 1000;
  }

  /** Call at the end of each frame. */
  endFrame(): void {
    this.pressed.clear();
    this.released.clear();
    this.mousePressed.clear();
    this.mouseReleased.clear();
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.wheel = 0;
  }

  clear(): void {
    this.down.clear();
    this.mouseDown.clear();
    this.endFrame();
  }
}

function isTyping(e: KeyboardEvent): boolean {
  const t = e.target as HTMLElement | null;
  return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
}
