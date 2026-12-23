import type { Request, Response } from 'express';
import { getGoalsSummary, upsertGoal } from '../services/goals.service';
import type { UserGoalInput } from '../types/domain.types';
import { getTodayIsoDate } from '../utils/date';
import { sendSuccess } from '../utils/response';

export async function fetchGoals(req: Request, res: Response): Promise<void> {
  const query = req.query as { date?: string };
  const date = query.date ?? getTodayIsoDate();
  const data = await getGoalsSummary(req.auth!, date);
  sendSuccess(res, data, 200);
}

export async function saveGoals(req: Request, res: Response): Promise<void> {
  const body = req.body as UserGoalInput;
  const saved = await upsertGoal(req.auth!, body);
  sendSuccess(res, saved, 201);
}
