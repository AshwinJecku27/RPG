import '@fontsource/cinzel/500.css';
import '@fontsource/cinzel/600.css';
import '@fontsource/cinzel/700.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import './styles/main.css';
import { Game } from './core/Game';

const loading = document.getElementById('loading')!;
const bar = loading.querySelector('.progress span') as HTMLElement;
const label = loading.querySelector('.label') as HTMLElement;
const errorEl = loading.querySelector('.error') as HTMLElement;

function progress(p: number, text: string): void {
  bar.style.width = `${Math.round(p * 100)}%`;
  label.textContent = text;
}

async function boot(): Promise<void> {
  const canvas = document.getElementById('renderCanvas') as HTMLCanvasElement;
  const ui = document.getElementById('ui')!;
  try {
    await document.fonts.ready;
    const game = new Game(canvas, ui);
    await game.init(progress);
    setTimeout(() => {
      loading.classList.add('hidden');
      game.showMenu();
      setTimeout(() => loading.remove(), 1200);
    }, 350);
  } catch (err) {
    console.error(err);
    errorEl.hidden = false;
    errorEl.textContent = `The island failed to load: ${(err as Error).message}. Try reloading, or update your browser if this keeps happening.`;
  }
}

/** Never leave a blank page: show any uncaught error on screen so it can be reported. */
let shownError = false;
function showFatal(msg: string): void {
  if (shownError) return;
  shownError = true;
  const el = document.createElement('div');
  el.className = 'fatal-error';
  el.textContent = `Something broke: ${msg}. Reload the page (Ctrl+Shift+R). If it keeps happening, send this message to the island's keeper.`;
  document.body.append(el);
}
window.addEventListener('error', (e) => showFatal(e.message || String(e.error)));
window.addEventListener('unhandledrejection', (e) => showFatal((e.reason as Error)?.message ?? String(e.reason)));
(window as unknown as { __itheraBooted: boolean }).__itheraBooted = true;

void boot();
