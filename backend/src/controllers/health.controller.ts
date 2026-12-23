import type { Request, Response } from 'express';
import { getHealthStatus } from '../services/health.service';
import type { ApiResponse, HealthStatus } from '../types/api.types';

export function healthCheck(_req: Request, res: Response): void {
  const data = getHealthStatus();
  const payload: ApiResponse<HealthStatus> = {
    success: true,
    data,
    timestamp: new Date().toISOString(),
  };
  res.status(200).json(payload);
}

/**
 * Demo-only mode: does not expose any Supabase client credentials to the browser.
 */
export function getPublicClientConfig(_req: Request, res: Response): void {
  const payload: ApiResponse<{ supabaseUrl: string; supabaseAnonKey: string }> = {
    success: true,
    data: {
      supabaseUrl: '',
      supabaseAnonKey: '',
    },
    timestamp: new Date().toISOString(),
  };
  res.status(200).json(payload);
}
