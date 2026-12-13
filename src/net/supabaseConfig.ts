/**
 * Public Supabase configuration.
 * The publishable key is designed to be public: all protection comes from Row Level Security.
 * NEVER put the secret key (sb_secret_...) anywhere in the frontend.
 */
export const SUPABASE_URL: string =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined) || 'https://ewptlttghdwpaghasqem.supabase.co';

export const SUPABASE_PUBLISHABLE_KEY: string =
  (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) ||
  'sb_publishable_nH2bL2f6IdW3RGFuBwuz6g_6FMk4MX9';
