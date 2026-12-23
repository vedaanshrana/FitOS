import { Router } from 'express';
import { z } from 'zod';
import {
  fetchMeasurements,
  saveMeasurement,
} from '../controllers/measurements.controller';
import { asyncHandler } from '../utils/asyncHandler';
import { inchesToCm } from '../utils/bodyComposition';
import { getTodayIsoDate, isoDateSchema } from '../utils/date';
import { validateRequest } from '../utils/validate';

export const measurementsRouter = Router();

const measurementsQuerySchema = z.object({
  limit: z.coerce.number().int().positive().max(365).optional(),
});

const saveMeasurementBodySchema = z
  .object({
    measured_date: isoDateSchema.default(() => getTodayIsoDate()),
    sex: z.enum(['male', 'female']).default('male'),
    birth_year: z.number().int().min(1920).max(2020).nullable().optional(),
    birth_month: z.number().int().min(1).max(12).nullable().optional(),
    age_years: z.number().int().min(10).max(120).optional(),
    weight_kg: z.number().positive().max(400),
    height_cm: z.number().positive().min(80).max(260).optional(),
    neck_cm: z.number().positive().min(20).max(80).nullable().optional(),
    waist_navel_cm: z.number().positive().min(40).max(250).nullable().optional(),
    waist_navel_inches: z.number().positive().min(15).max(100).nullable().optional(),
    hip_cm: z.number().positive().min(40).max(260).nullable().optional(),
    hip_inches: z.number().positive().min(15).max(110).nullable().optional(),
    waist_cm: z.number().positive().min(40).max(260).nullable().optional(),
    waist_inches: z.number().positive().min(15).max(120).nullable().optional(),
    progress_photo_path: z.string().trim().max(260).nullable().optional(),
    notes: z.string().max(500).nullable().optional(),
  })
  .refine(
    (data) => {
      const waistCm =
        data.waist_navel_cm ??
        (data.waist_navel_inches != null
          ? inchesToCm(data.waist_navel_inches)
          : null);
      const hipCm =
        data.hip_cm ??
        (data.hip_inches != null ? inchesToCm(data.hip_inches) : null);

      if (waistCm != null && data.neck_cm != null) {
        if (data.sex === 'female') {
          if (hipCm != null) {
            return waistCm + hipCm > data.neck_cm;
          }
          return true;
        }
        return waistCm > data.neck_cm;
      }
      return true;
    },
    {
      message: 'Circumference values must be valid to compute U.S. Navy body fat',
      path: ['waist_navel_cm'],
    },
  );

measurementsRouter.get(
  '/',
  validateRequest({ query: measurementsQuerySchema }),
  asyncHandler(fetchMeasurements),
);

measurementsRouter.post(
  '/',
  validateRequest({ body: saveMeasurementBodySchema }),
  asyncHandler(saveMeasurement),
);
