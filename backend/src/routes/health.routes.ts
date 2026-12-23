import { Router } from 'express';
import { getPublicClientConfig, healthCheck } from '../controllers/health.controller';

export const healthRouter = Router();

healthRouter.get('/', healthCheck);
healthRouter.get('/client-config', getPublicClientConfig);
