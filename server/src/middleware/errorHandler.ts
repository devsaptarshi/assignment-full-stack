import type { NextFunction, Request, Response } from 'express';
import { HttpError } from '../errors.js';

export function notFoundHandler(req: Request, _res: Response, next: NextFunction) {
  next(new HttpError(404, `Route ${req.method} ${req.path} not found`));
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof SyntaxError && 'status' in err && (err as { status: number }).status === 400) {
    return res.status(400).json({ error: 'Malformed JSON body' });
  }
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  console.error(`[error] ${req.method} ${req.originalUrl}`, err);
  return res.status(500).json({ error: 'Internal server error' });
}
