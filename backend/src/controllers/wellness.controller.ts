import type { Request, Response } from 'express';
import {
  upsertDailySteps,
  upsertYesterdaySleep,
} from '../services/wellness.service';
import { sendSuccess } from '../utils/response';

export async function saveStepsLog(
  req: Request,
  res: Response,
): Promise<void> {
  const body = req.body as {
    date: string;
    steps_count: number;
  };
  const result = await upsertDailySteps(req.auth!, body);
  sendSuccess(res, result, 200);
}

export async function saveSleepLog(
  req: Request,
  res: Response,
): Promise<void> {
  const body = req.body as {
    date: string;
    sleep_hours: number;
  };
  const result = await upsertYesterdaySleep(req.auth!, body);
  sendSuccess(res, result, 200);
}
