import type { Request, Response } from 'express';
import {
  createOrActivateSplit,
  deleteSplit,
  getExerciseHistory,
  listSplitsWithTemplates,
  logExerciseSets,
  type LogExerciseSetsInput,
} from '../services/workout.service';
import type { WorkoutTemplateInput } from '../types/domain.types';
import { sendSuccess } from '../utils/response';

export async function saveExerciseSets(
  req: Request,
  res: Response,
): Promise<void> {
  const body = req.body as LogExerciseSetsInput;
  const result = await logExerciseSets(req.auth!, body);
  sendSuccess(res, result, 201);
}

export async function fetchExerciseHistory(
  req: Request,
  res: Response,
): Promise<void> {
  const { exerciseName } = req.params as { exerciseName: string };
  const query = req.query as { limit?: number };
  const history = await getExerciseHistory(
    req.auth!,
    decodeURIComponent(exerciseName),
    query.limit ?? 10,
  );
  sendSuccess(res, history, 200);
}

export async function fetchSplits(
  req: Request,
  res: Response,
): Promise<void> {
  const splits = await listSplitsWithTemplates(req.auth!);
  sendSuccess(res, splits, 200);
}

export async function saveOrActivateSplit(
  req: Request,
  res: Response,
): Promise<void> {
  const body = req.body as {
    split_id?: string;
    name?: string;
    description?: string | null;
    days_per_week?: number;
    templates?: WorkoutTemplateInput[];
    activate?: boolean;
  };
  const split = await createOrActivateSplit(req.auth!, body);
  sendSuccess(res, split, 201);
}

export async function removeSplit(req: Request, res: Response): Promise<void> {
  const { splitId } = req.params as { splitId: string };
  const result = await deleteSplit(req.auth!, splitId);
  sendSuccess(res, result, 200);
}
