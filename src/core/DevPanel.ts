import type { Scene } from '@babylonjs/core';
import { MOVEMENT, STAMINA, CAMERA } from '../data/movement';
import type { TimeOfDay } from './TimeOfDay';
import type { Renderer } from './Renderer';
import type { Sky } from '../world/Sky';

/** F1 tuning panel (lil-gui). Loaded lazily so it costs nothing until opened. */
export class DevPanel {
  private gui: import('lil-gui').default | null = null;
  private loading = false;
  private visible = true;

  constructor(private scene: Scene, private tod: TimeOfDay, private renderer: Renderer, private sky: () => Sky | null) {
    window.addEventListener('keydown', (e) => {
      if (e.code === 'F1') { e.preventDefault(); void this.toggle(); }
    });
  }

  async toggle(): Promise<void> {
    if (this.gui) { this.visible = !this.visible; this.gui.show(this.visible); return; }
    if (this.loading) return;
    this.loading = true;
    const { default: GUI } = await import('lil-gui');
    const gui = new GUI({ title: 'Ithera tuning (F1)' });
    gui.domElement.style.zIndex = '100';
    const mv = gui.addFolder('Movement');
    mv.add(MOVEMENT, 'walkSpeed', 1, 5, 0.1);
    mv.add(MOVEMENT, 'runSpeed', 3, 12, 0.1);
    mv.add(MOVEMENT, 'sprintSpeed', 5, 18, 0.1);
    mv.add(MOVEMENT, 'jumpHeight', 0.5, 4, 0.05);
    mv.add(MOVEMENT, 'gravity', 8, 40, 0.5);
    mv.add(MOVEMENT, 'turnRate', 4, 30, 0.5);
    mv.add(MOVEMENT, 'dodgeSpeed', 5, 25, 0.5);
    mv.add(MOVEMENT, 'dodgeDuration', 0.2, 1, 0.01);
    mv.add(MOVEMENT, 'dodgeIFrames', 0, 0.6, 0.01).name('dodge i-frames (s)');
    const st = gui.addFolder('Stamina');
    st.add(STAMINA, 'max', 50, 200, 1);
    st.add(STAMINA, 'regenPerSec', 5, 60, 1);
    st.add(STAMINA, 'regenDelay', 0, 2, 0.05);
    st.add(STAMINA, 'sprintPerSec', 0, 40, 1);
    st.add(STAMINA, 'dodgeCost', 0, 60, 1);
    st.add(STAMINA, 'lightAttackCost', 0, 40, 1);
    const cam = gui.addFolder('Camera');
    cam.add(CAMERA, 'height', 0.8, 3, 0.05);
    cam.add(CAMERA, 'shoulder', -1.5, 1.5, 0.05);
    cam.add(CAMERA, 'smoothing', 2, 40, 1);
    const world = gui.addFolder('World');
    world.add(this.tod, 't', 0, 1, 0.001).name('time of day').listen();
    world.add(this.tod, 'paused').name('pause time');
    world.add(this.tod, 'speed', 0, 200, 1).name('time speed');
    const sky = this.sky();
    if (sky) world.add(sky, 'cloudCover', 0, 1, 0.01).name('cloud cover');
    const post = gui.addFolder('Post FX');
    const pl = this.renderer.pipeline;
    post.add(pl, 'bloomEnabled');
    post.add(pl, 'bloomThreshold', 0, 2, 0.01);
    post.add(pl, 'bloomWeight', 0, 1.5, 0.01);
    post.add(pl.imageProcessing, 'vignetteWeight', 0, 5, 0.05);
    if (import.meta.env.DEV) {
      gui.add({ inspector: async () => {
        await import('@babylonjs/inspector');
        if (this.scene.debugLayer.isVisible()) this.scene.debugLayer.hide();
        else await this.scene.debugLayer.show({ embedMode: true });
      } }, 'inspector').name('Babylon inspector');
    }
    gui.close();
    gui.open();
    this.gui = gui;
    this.loading = false;
  }
}
