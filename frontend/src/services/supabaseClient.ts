import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export const GYM_MEDIA_BUCKET = 'gym-media';

let runtimeUrl =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
let runtimeAnonKey =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? '';

let client: SupabaseClient | null = null;

function hasValidCreds(url: string, key: string): boolean {
  return Boolean(
    url &&
      key &&
      !url.includes('your-project-ref') &&
      !key.includes('your-supabase-anon-key'),
  );
}

export function isSupabaseClientConfigured(): boolean {
  return hasValidCreds(runtimeUrl, runtimeAnonKey);
}

export function configureSupabaseRuntime(url: string, anonKey: string): boolean {
  const cleanUrl = url.trim();
  const cleanKey = anonKey.trim();
  if (!hasValidCreds(cleanUrl, cleanKey)) return false;

  if (cleanUrl !== runtimeUrl || cleanKey !== runtimeAnonKey) {
    runtimeUrl = cleanUrl;
    runtimeAnonKey = cleanKey;
    client = null;
  }
  return true;
}

export function getSupabaseClient(): SupabaseClient {
  if (!isSupabaseClientConfigured()) {
    throw new Error(
      'Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY in frontend environment.',
    );
  }

  if (!client) {
    client = createClient(runtimeUrl, runtimeAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
        storageKey: 'fitos-supabase-auth',
      },
    });
  }

  return client;
}
