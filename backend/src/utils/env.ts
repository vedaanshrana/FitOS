import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const trimmedString = (fallback = '') =>
  z.preprocess(
    (val) => (typeof val === 'string' ? val.trim() : val),
    z.string().optional().default(fallback),
  );

const envSchema = z.object({
  NODE_ENV: z.preprocess(
    (val) => (typeof val === 'string' ? val.trim() : val),
    z.enum(['development', 'production', 'test']).catch('production'),
  ),
  PORT: z.preprocess(
    (val) => (val === '' || val == null ? 4000 : val),
    z.coerce.number().int().positive().catch(4000),
  ),
  CORS_ORIGIN: trimmedString('http://localhost:5173,https://*.vercel.app'),
  SUPABASE_URL: z.preprocess(
    (val) => (typeof val === 'string' ? val.trim() : val),
    z.string().url().optional().or(z.literal('')).catch(''),
  ),
  SUPABASE_ANON_KEY: trimmedString(''),
  SUPABASE_SERVICE_ROLE_KEY: trimmedString(''),
  ALLOWED_USER_EMAILS: trimmedString(''),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Environment parse warning:', parsed.error.flatten().fieldErrors);
}

export const env = parsed.success
  ? parsed.data
  : {
      NODE_ENV: 'production' as const,
      PORT: 4000,
      CORS_ORIGIN: 'http://localhost:5173,https://*.vercel.app',
      SUPABASE_URL: (process.env.SUPABASE_URL ?? '').trim(),
      SUPABASE_ANON_KEY: (process.env.SUPABASE_ANON_KEY ?? '').trim(),
      SUPABASE_SERVICE_ROLE_KEY: (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim(),
      ALLOWED_USER_EMAILS: (process.env.ALLOWED_USER_EMAILS ?? '').trim(),
    };
