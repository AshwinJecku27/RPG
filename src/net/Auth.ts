import { getSupabase } from './supabaseClient';

export interface AuthUser { id: string; email: string; username: string }

/** Email + password accounts with a unique username (stored in profiles by a DB trigger). */
export class Auth {
  user: AuthUser | null = null;

  async restore(): Promise<AuthUser | null> {
    const sb = await getSupabase();
    const { data } = await sb.auth.getSession();
    if (!data.session) return null;
    return this.fill(data.session.user.id, data.session.user.email ?? '', data.session.user.user_metadata?.username as string | undefined);
  }

  private async fill(id: string, email: string, metaName?: string): Promise<AuthUser> {
    const sb = await getSupabase();
    const { data } = await sb.from('profiles').select('username').eq('id', id).maybeSingle();
    this.user = { id, email, username: (data?.username as string | undefined) ?? metaName ?? 'Castaway' };
    return this.user;
  }

  async signIn(email: string, password: string): Promise<AuthUser> {
    const sb = await getSupabase();
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error || !data.user) throw new Error(friendly(error?.message));
    return this.fill(data.user.id, data.user.email ?? email);
  }

  async signUp(email: string, password: string, username: string): Promise<AuthUser | 'confirm'> {
    if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) throw new Error('Usernames are 3 to 20 letters, numbers or underscores.');
    if (password.length < 6) throw new Error('Use at least 6 characters for the password.');
    const sb = await getSupabase();
    const { data: free, error: e1 } = await sb.rpc('username_available', { p_name: username });
    if (e1) throw new Error(friendly(e1.message));
    if (!free) throw new Error('That username is taken.');
    const { data, error } = await sb.auth.signUp({ email, password, options: { data: { username }, emailRedirectTo: location.origin + location.pathname } });
    if (error) throw new Error(friendly(error.message));
    if (!data.session || !data.user) return 'confirm';
    return this.fill(data.user.id, data.user.email ?? email, username);
  }

  async signOut(): Promise<void> {
    const sb = await getSupabase();
    await sb.auth.signOut();
    this.user = null;
  }
}

function friendly(msg?: string): string {
  if (!msg) return 'Something went wrong. Try again.';
  if (/invalid login/i.test(msg)) return 'That email and password do not match.';
  if (/email not confirmed/i.test(msg)) return 'Confirm your email first, then sign in.';
  if (/already registered/i.test(msg)) return 'That email already has an account. Sign in instead.';
  if (/fetch|network/i.test(msg)) return 'Cannot reach the server. You can still play offline.';
  return msg;
}
