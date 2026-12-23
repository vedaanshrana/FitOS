import cors from 'cors';
import express from 'express';
import { apiRouter } from './routes';
import { errorHandler, notFoundHandler } from './utils/errorHandler';
import { env } from './utils/env';

const configuredOrigins = env.CORS_ORIGIN.split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

if (process.env.VERCEL_URL) {
  configuredOrigins.push(`https://${process.env.VERCEL_URL}`);
}
if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
  configuredOrigins.push(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);
}
if (process.env.VERCEL_BRANCH_URL) {
  configuredOrigins.push(`https://${process.env.VERCEL_BRANCH_URL}`);
}

export function isOriginAllowed(
  origin: string | undefined,
  requestHost?: string,
): boolean {
  if (!origin) return true;
  if (configuredOrigins.includes('*')) return true;

  let originHost = '';
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch {
    originHost = origin.toLowerCase();
  }

  if (requestHost && originHost === requestHost.toLowerCase()) {
    return true;
  }

  for (const allowedRaw of configuredOrigins) {
    const allowed = allowedRaw.trim().toLowerCase();
    if (!allowed) continue;
    if (origin.toLowerCase() === allowed) return true;
    if (originHost === allowed || originHost === allowed.replace(/^https?:\/\//, '')) {
      return true;
    }
    if (allowed.startsWith('https://*.')) {
      const suffix = allowed.slice('https://*'.length);
      if (origin.startsWith('https://') && originHost.endsWith(suffix)) {
        return true;
      }
    }
    if (allowed.startsWith('*.')) {
      const suffix = allowed.slice(1);
      if (originHost.endsWith(suffix)) {
        return true;
      }
    }
  }

  return false;
}

const corsOptionsDelegate: cors.CorsOptionsDelegate<express.Request> = (
  req,
  callback,
) => {
  const origin = req.header('origin');
  const host = req.header('x-forwarded-host') || req.header('host');
  if (isOriginAllowed(origin, host)) {
    callback(null, {
      origin: true,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    });
    return;
  }
  callback(null, { origin: false });
};

export function createApp() {
  const app = express();

  app.use(cors(corsOptionsDelegate));
  app.options('*', cors(corsOptionsDelegate));

  app.use(express.json({ limit: '1mb' }));

  app.get('/', (_req, res) => {
    res.status(200).json({
      success: true,
      data: {
        name: 'FitOS API',
        health: '/api/health',
      },
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api', apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export const app = createApp();
export default app;
