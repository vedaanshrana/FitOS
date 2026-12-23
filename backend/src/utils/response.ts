import type { Response } from 'express';
import type { ApiResponse } from '../types/api.types';

export function sendSuccess<T>(
  res: Response,
  data: T,
  statusCode = 200,
): void {
  const payload: ApiResponse<T> = {
    success: true,
    data,
    timestamp: new Date().toISOString(),
  };
  res.status(statusCode).json(payload);
}
