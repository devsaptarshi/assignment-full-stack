import type { NextFunction, Request, Response } from 'express';
import { badRequest } from '../errors.js';
import { TASK_STATUSES, type TaskStatus } from './task.types.js';

const isStatus = (v: unknown): v is TaskStatus => typeof v === 'string' && (TASK_STATUSES as readonly string[]).includes(v);
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);


export function validateCreateTask(req: Request, _res: Response, next: NextFunction) {
  const body = req.body;
  if (!isObject(body)) return next(badRequest('Request body must be a JSON object'));
  const { title, description = '', status = 'todo' } = body;
  if (typeof title !== 'string' || !title.trim()) return next(badRequest('title is required'));
  if (title.trim().length > 200) return next(badRequest('title must be at most 200 characters'));
  if (typeof description !== 'string') return next(badRequest('description must be a string'));
  if (description.length > 2000) return next(badRequest('description must be at most 2000 characters'));
  if (!isStatus(status)) return next(badRequest(`status must be one of: ${TASK_STATUSES.join(', ')}`));
  req.body = { title: title.trim(), description: description.trim(), status };
  next();
}

export function validateUpdateStatus(req: Request, _res: Response, next: NextFunction) {
  const body = req.body;
  if (!isObject(body)) return next(badRequest('Request body must be a JSON object'));
  if (body.status === undefined) return next(badRequest('status is required'));
  if (!isStatus(body.status)) return next(badRequest(`status must be one of: ${TASK_STATUSES.join(', ')}`));
  req.body = { status: body.status };
  next();
}
