import type { HealthStatus } from '../types/api.types';
import { env } from '../utils/env';
import { isSupabaseConfigured } from './supabase.service';

export function getHealthStatus(): HealthStatus {
  const supabaseConfigured = isSupabaseConfigured();

  return {
    status: 'ok',
    service: 'gym-app-api',
    environment: env.NODE_ENV,
    supabaseConfigured,
    uptimeSeconds: Math.round(process.uptime()),
  };
}
