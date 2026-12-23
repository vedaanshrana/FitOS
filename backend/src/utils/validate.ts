import type { NextFunction, Request, Response } from 'express';
import type { ZodTypeAny } from 'zod';

type ValidatableSchema = ZodTypeAny;

/**
 * Validates request body, query, or params against a Zod schema.
 */
export function validateRequest(schema: {
  body?: ValidatableSchema;
  query?: ValidatableSchema;
  params?: ValidatableSchema;
}) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (schema.body) {
      const result = schema.body.safeParse(req.body);
      if (!result.success) {
        res.status(400).json({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid request body',
            details: result.error.flatten(),
          },
          timestamp: new Date().toISOString(),
        });
        return;
      }
      req.body = result.data;
    }

    if (schema.query) {
      const result = schema.query.safeParse(req.query);
      if (!result.success) {
        res.status(400).json({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid query parameters',
            details: result.error.flatten(),
          },
          timestamp: new Date().toISOString(),
        });
        return;
      }
      req.query = result.data;
    }

    if (schema.params) {
      const result = schema.params.safeParse(req.params);
      if (!result.success) {
        res.status(400).json({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid route parameters',
            details: result.error.flatten(),
          },
          timestamp: new Date().toISOString(),
        });
        return;
      }
      req.params = result.data;
    }

    next();
  };
}
