import type { Request, Response } from 'express';
import {
  getMuscleStatusForDate,
  resolveExerciseByNameOrCode,
  searchMasterExercises,
} from '../services/exercise.service';
import { getTodayIsoDate } from '../utils/date';
import { sendSuccess } from '../utils/response';

export async function listExercises(
  req: Request,
  res: Response,
): Promise<void> {
  const query = req.query as {
    q?: string;
    body_part?: string;
    target?: string;
    equipment?: string;
    mechanics?: string;
    force?: string;
    animated_only?: string;
    limit?: number;
    offset?: number;
  };

  const result = await searchMasterExercises(
    {
      ...query,
      animated_only: query.animated_only === 'true',
    },
    req.auth,
  );
  sendSuccess(res, result, 200);
}

export async function resolveExercise(
  req: Request,
  res: Response,
): Promise<void> {
  const query = req.query as { name: string };
  const exercise = await resolveExerciseByNameOrCode(query.name, req.auth);
  sendSuccess(res, exercise, 200);
}

export async function fetchMuscleStatus(
  req: Request,
  res: Response,
): Promise<void> {
  const query = req.query as { date?: string };
  const date = query.date ?? getTodayIsoDate();
  const status = await getMuscleStatusForDate(req.auth!, date);
  sendSuccess(res, status, 200);
}
