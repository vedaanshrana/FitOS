import type { NextFunction, Request, Response } from 'express';
import type { RequestAuthContext } from '../types/domain.types';
import { AppError } from '../utils/errorHandler';

export const DEMO_BEARER_TOKEN = 'demo-session';

declare global {
  namespace Express {
    interface Request {
      auth?: RequestAuthContext;
    }
  }
}

/**
 * Demo-only deployment: all user-scoped read/write routes are disabled on the backend
 * so no personal Supabase user data can ever be accessed or modified.
 */
export async function requireAuth(
  _req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  next(
    new AppError(
      'This deployment runs in demo-only mode. User authentication and database writes are disabled.',
      403,
      'DEMO_ONLY_MODE',
    ),
  );
}

/**
 * Allows read-only library endpoints (exercise & food databanks) in demo-only mode
 * without exposing any user-scoped Supabase tables.
 */
export async function requireReadOnlyLibraryOrAuth(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  req.auth = undefined;
  next();
}
