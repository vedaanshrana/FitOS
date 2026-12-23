import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env } from '../utils/env';

export const GYM_MEDIA_BUCKET = 'gym-media';

let adminClient: SupabaseClient | null = null;

/**
 * Returns whether Supabase credentials are present in environment variables.
 */
export function isSupabaseConfigured(): boolean {
  return Boolean(
    env.SUPABASE_URL && (env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_ANON_KEY),
  );
}

/**
 * Lazily initializes and returns the Supabase service-role client (admin / auth / storage seeding only).
 */
export function getSupabaseAdmin(): SupabaseClient {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error(
      'Supabase is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in your environment.',
    );
  }

  if (!adminClient) {
    adminClient = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }

  return adminClient;
}

/**
 * Returns a request-scoped Supabase client authenticated as the caller's JWT
 * so PostgreSQL Row-Level Security (`auth.uid() = user_id`) is enforced on every query.
 */
export function getSupabaseForUser(accessToken: string): SupabaseClient {
  if (!env.SUPABASE_URL) {
    throw new Error('SUPABASE_URL is not configured.');
  }

  const key = env.SUPABASE_ANON_KEY;
  if (!key) {
    throw new Error(
      'Set SUPABASE_ANON_KEY in your backend environment.',
    );
  }

  return createClient(env.SUPABASE_URL, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  });
}

export async function signStoragePath(
  path: string | null | undefined,
  accessToken?: string,
  expiresInSeconds = 3600,
): Promise<string | null> {
  if (!path) return null;
  if (path.startsWith('http://') || path.startsWith('https://')) {
    return path;
  }

  try {
    const client = accessToken ? getSupabaseForUser(accessToken) : getSupabaseAdmin();
    const { data, error } = await client.storage
      .from(GYM_MEDIA_BUCKET)
      .createSignedUrl(path, expiresInSeconds);

    if (error || !data?.signedUrl) {
      return null;
    }
    return data.signedUrl;
  } catch {
    return null;
  }
}

export async function signStoragePathsMap(
  paths: readonly string[],
  accessToken?: string,
  expiresInSeconds = 3600,
): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  const uniquePaths = Array.from(
    new Set(paths.filter((p) => Boolean(p) && !p.startsWith('http'))),
  );
  if (uniquePaths.length === 0) return result;

  try {
    const client = accessToken ? getSupabaseForUser(accessToken) : getSupabaseAdmin();
    const { data, error } = await client.storage
      .from(GYM_MEDIA_BUCKET)
      .createSignedUrls(uniquePaths, expiresInSeconds);

    if (error || !data) {
      return result;
    }

    for (const entry of data) {
      if (entry.path && entry.signedUrl) {
        result.set(entry.path, entry.signedUrl);
      }
    }
  } catch {
    // Gracefully return empty map when bucket/assets are not uploaded yet
  }

  return result;
}
