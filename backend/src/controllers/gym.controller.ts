import type { Request, Response } from 'express';
import {
  processDailyCheckin,
  resetDailyCheckin,
} from '../services/workoutScheduler';
import { sendSuccess } from '../utils/response';

export async function gymCheckin(req: Request, res: Response): Promise<void> {
  const body = req.body as {
    date: string;
    visited_gym: boolean;
    notes?: string;
    missed_status?: 'missed_shifted' | 'rest_day';
  };

  const result = await processDailyCheckin(req.auth!, body);
  sendSuccess(res, result, 200);
}

export async function gymResetCheckin(
  req: Request,
  res: Response,
): Promise<void> {
  const { date } = req.query as { date: string };
  const result = await resetDailyCheckin(req.auth!, date);
  sendSuccess(res, result, 200);
}
