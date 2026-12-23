import type { Request, Response } from 'express';
import {
  ensureUserProfileAndBootstrap,
  updateCurrentProfile,
} from '../services/auth.service';
import { sendSuccess } from '../utils/response';

export async function getAuthSessionProfile(
  req: Request,
  res: Response,
): Promise<void> {
  const result = await ensureUserProfileAndBootstrap(req.auth!);
  sendSuccess(res, result, 200);
}

export async function patchAuthProfile(
  req: Request,
  res: Response,
): Promise<void> {
  const body = req.body as {
    display_name?: string;
    sex?: 'male' | 'female';
    birth_year?: number;
    birth_month?: number;
    avatar_path?: string | null;
  };
  const profile = await updateCurrentProfile(req.auth!, body);
  sendSuccess(res, profile, 200);
}
