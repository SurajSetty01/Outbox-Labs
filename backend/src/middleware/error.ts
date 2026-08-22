import type { Request, Response, NextFunction } from 'express';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import { AppError } from '../lib/errors';
import { logger } from '../lib/logger';
import { isProd } from '../config/env';

export function notFoundHandler(req: Request, res: Response) {
  res.status(404).json({
    error: { code: 'not_found', message: `No route for ${req.method} ${req.path}` },
  });
}

interface Normalised {
  status: number;
  code: string;
  message: string;
  details?: unknown;
}

function normalise(err: unknown): Normalised {
  if (err instanceof AppError) {
    return { status: err.status, code: err.code, message: err.message, details: err.details };
  }

  if (err instanceof ZodError) {
    return {
      status: 400,
      code: 'validation_error',
      message: 'Request validation failed',
      details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    };
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      return { status: 409, code: 'conflict', message: 'That record already exists' };
    }
    if (err.code === 'P2025') {
      return { status: 404, code: 'not_found', message: 'Record not found' };
    }
    return { status: 400, code: `prisma_${err.code}`, message: err.message };
  }

  return {
    status: 500,
    code: 'internal_error',
    message: err instanceof Error ? err.message : 'Unexpected server error',
  };
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  const { status, code, message, details } = normalise(err);

  if (status >= 500) {
    logger.error({ err, path: req.path, method: req.method }, 'unhandled request error');
  } else {
    logger.debug({ code, message, path: req.path }, 'request rejected');
  }

  res.status(status).json({
    error: {
      code,
      message: status >= 500 && isProd ? 'Internal server error' : message,
      ...(details ? { details } : {}),
    },
  });
}

export function asyncHandler<T>(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<T>,
) {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req, res, next).catch(next);
  };
}
