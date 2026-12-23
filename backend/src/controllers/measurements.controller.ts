import type { Request, Response } from 'express';
import {
  getMeasurements,
  upsertMeasurement,
  type SaveMeasurementPayload,
} from '../services/measurements.service';
import { sendSuccess } from '../utils/response';

export async function fetchMeasurements(
  req: Request,
  res: Response,
): Promise<void> {
  const query = req.query as { limit?: number };
  const data = await getMeasurements(req.auth!, query.limit ?? 30);
  sendSuccess(res, data, 200);
}

export async function saveMeasurement(
  req: Request,
  res: Response,
): Promise<void> {
  const body = req.body as SaveMeasurementPayload;
  const saved = await upsertMeasurement(req.auth!, body);
  sendSuccess(res, saved, 201);
}
