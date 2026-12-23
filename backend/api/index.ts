import { app } from '../src/app';

/**
 * Vercel Serverless Function entrypoint.
 * Routes all /api/* (and rewritten /*) requests through the Express app.
 */
export default app;
