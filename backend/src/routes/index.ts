import { Router } from 'express';
import { requireAuth } from '../middleware/auth.middleware';
import { authRouter } from './auth.routes';
import { dashboardRouter } from './dashboard.routes';
import { exerciseRouter } from './exercise.routes';
import { goalsRouter } from './goals.routes';
import { gymRouter } from './gym.routes';
import { healthRouter } from './health.routes';
import { measurementsRouter } from './measurements.routes';
import { nutritionRouter } from './nutrition.routes';
import { wellnessRouter } from './wellness.routes';
import { workoutRouter } from './workout.routes';

export const apiRouter = Router();

// Public health probe only (no user PII or metrics returned)
apiRouter.use('/health', healthRouter);

// Authenticated routes protected by Supabase Auth JWT + RLS
apiRouter.use('/auth', requireAuth, authRouter);
apiRouter.use('/gym', requireAuth, gymRouter);
apiRouter.use('/dashboard', requireAuth, dashboardRouter);
// Nutrition & Exercises apply per-route auth so read-only library lookups work in Demo Mode
apiRouter.use('/nutrition', nutritionRouter);
apiRouter.use('/workouts', requireAuth, workoutRouter);
apiRouter.use('/exercises', exerciseRouter);
apiRouter.use('/goals', requireAuth, goalsRouter);
apiRouter.use('/measurements', requireAuth, measurementsRouter);
apiRouter.use('/wellness', requireAuth, wellnessRouter);
