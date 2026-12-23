import { env } from './env';

export interface AllowedUserEntry {
  email: string;
  displayName: string | null;
}

/**
 * Parses ALLOWED_USER_EMAILS supporting any of:
 * - "email@example.com"
 * - "Display Name:email@example.com" or "email@example.com:Display Name"
 * - "Display Name <email@example.com>"
 */
export function getAllowedUsersMap(): Map<string, string | null> | null {
  const raw = env.ALLOWED_USER_EMAILS?.trim();
  if (!raw) return null;

  const map = new Map<string, string | null>();
  for (const part of raw.split(',')) {
    const token = part.trim();
    if (!token) continue;

    const angleMatch = token.match(/^(.*?)<([^<>@\s]+@[^<>@\s]+)>$/);
    if (angleMatch) {
      const name = (angleMatch[1] ?? '').trim() || null;
      const email = (angleMatch[2] ?? '').trim().toLowerCase();
      if (email) map.set(email, name);
      continue;
    }

    const sepMatch = token.match(/^([^:=|]+)[:=|](.+)$/);
    if (sepMatch) {
      const left = (sepMatch[1] ?? '').trim();
      const right = (sepMatch[2] ?? '').trim();
      if (left.includes('@') && !right.includes('@')) {
        map.set(left.toLowerCase(), right || null);
        continue;
      }
      if (right.includes('@') && !left.includes('@')) {
        map.set(right.toLowerCase(), left || null);
        continue;
      }
    }

    if (token.includes('@')) {
      map.set(token.toLowerCase(), null);
    }
  }

  return map.size > 0 ? map : null;
}

export function getAllowedUserName(email: string): string | null {
  const map = getAllowedUsersMap();
  if (!map) return null;
  return map.get(email.trim().toLowerCase()) ?? null;
}
