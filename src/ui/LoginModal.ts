import { h } from './dom';
import { Modal } from './Modals';
import type { Auth, AuthUser } from '../net/Auth';

/** Sign in / create account, with a "play offline" escape hatch and a live list of who is on the island. */
export class LoginModal extends Modal {
  private mode: 'in' | 'up' = 'in';
  private form: HTMLFormElement;
  private email: HTMLInputElement;
  private pass: HTMLInputElement;
  private user: HTMLInputElement;
  private userRow: HTMLElement;
  private msg: HTMLElement;
  private submit: HTMLButtonElement;
  private tabIn: HTMLButtonElement;
  private tabUp: HTMLButtonElement;
  private online: HTMLElement;
  private busy = false;
  onDone: ((u: AuthUser | 'offline' | 'cancel') => void) | null = null;

  constructor(root: HTMLElement, private auth: Auth) {
    super(root, 'Enter the isle');
    this.box.classList.add('login');
    this.tabIn = h('button', { type: 'button', role: 'tab', onclick: () => this.setMode('in') }, 'Sign in');
    this.tabUp = h('button', { type: 'button', role: 'tab', onclick: () => this.setMode('up') }, 'Create account');
    this.email = h('input', { type: 'email', autocomplete: 'email', placeholder: 'you@example.com', required: true }) as HTMLInputElement;
    this.pass = h('input', { type: 'password', autocomplete: 'current-password', placeholder: 'At least 6 characters', required: true }) as HTMLInputElement;
    this.user = h('input', { type: 'text', autocomplete: 'username', placeholder: 'Shown to other players', maxlength: 20 }) as HTMLInputElement;
    this.userRow = h('label', { class: 'field' }, h('span', {}, 'Username'), this.user);
    this.msg = h('p', { class: 'form-msg', role: 'status' });
    this.submit = h('button', { class: 'btn', type: 'submit' }, 'Sign in');
    this.form = h('form', { class: 'login-form', novalidate: true },
      h('label', { class: 'field' }, h('span', {}, 'Email'), this.email),
      this.userRow,
      h('label', { class: 'field' }, h('span', {}, 'Password'), this.pass),
      this.msg,
      h('div', { class: 'modal-actions' }, this.submit),
    ) as HTMLFormElement;
    this.form.addEventListener('submit', (e) => { e.preventDefault(); void this.go(); });
    this.online = h('p', { class: 'online-now' }, 'Looking for friends on the isle…');
    this.box.append(
      h('div', { class: 'tabs', role: 'tablist' }, this.tabIn, this.tabUp),
      this.form,
      h('div', { class: 'login-alt' },
        h('button', { class: 'link', type: 'button', onclick: () => { const cb = this.onDone; this.onDone = null; this.close(); cb?.('offline'); } }, 'Play offline instead'),
        h('small', {}, 'Offline progress stays in this browser.'),
      ),
      this.online,
    );
    this.setMode('in');
  }

  setOnline(names: string[]): void {
    this.online.textContent = names.length ? `On the isle now: ${names.join(', ')}` : 'Nobody is on the isle right now.';
  }

  private setMode(m: 'in' | 'up'): void {
    this.mode = m;
    this.tabIn.setAttribute('aria-selected', String(m === 'in'));
    this.tabUp.setAttribute('aria-selected', String(m === 'up'));
    this.userRow.style.display = m === 'up' ? '' : 'none';
    this.submit.textContent = m === 'up' ? 'Create account' : 'Sign in';
    this.pass.autocomplete = m === 'up' ? 'new-password' : 'current-password';
    this.msg.textContent = '';
  }

  private async go(): Promise<void> {
    if (this.busy) return;
    const email = this.email.value.trim(), pw = this.pass.value, name = this.user.value.trim();
    if (!email || !pw || (this.mode === 'up' && !name)) { this.msg.textContent = 'Fill in every field.'; return; }
    this.busy = true;
    this.submit.disabled = true;
    this.msg.textContent = this.mode === 'up' ? 'Carving your name into the stone…' : 'Opening the gates…';
    try {
      if (this.mode === 'in') {
        const u = await this.auth.signIn(email, pw);
        this.finish(u);
      } else {
        const r = await this.auth.signUp(email, pw, name);
        if (r === 'confirm') {
          this.msg.textContent = 'Check your inbox to confirm your email, then sign in here.';
          this.setModeKeepMsg('in');
        } else this.finish(r);
      }
    } catch (e) {
      this.msg.textContent = (e as Error).message;
    } finally {
      this.busy = false;
      this.submit.disabled = false;
    }
  }

  private setModeKeepMsg(m: 'in' | 'up'): void { const t = this.msg.textContent; this.setMode(m); this.msg.textContent = t; }

  private finish(u: AuthUser): void {
    const cb = this.onDone;
    this.onDone = null;
    this.close();
    cb?.(u);
  }

  close(): void {
    super.close();
    if (this.onDone) { const cb = this.onDone; this.onDone = null; cb('cancel'); }
  }
}
