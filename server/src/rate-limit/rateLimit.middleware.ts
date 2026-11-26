import type { NextFunction, Request, Response } from 'express';
import type { Redis } from 'ioredis';
import { rateLimiter } from './rateLimiter.js';

interface Options {
  limit?: number;
  windowSec?: number;
  identify?: (req: Request) => string;
  failOpen?: boolean;
}

const defaultIdentify = (req: Request) => {
  const user = (req as Request & { user?: { id?: string } }).user?.id;
  return user ? `user:${user}` : `ip:${req.ip}`;
};

export function rateLimit(redis: Redis, { limit = 100, windowSec = 60, identify = defaultIdentify, failOpen = true }: Options = {}) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const r = await rateLimiter(redis, identify(req), limit, windowSec);
      res.setHeader('X-RateLimit-Limit', String(limit));
      res.setHeader('X-RateLimit-Remaining', String(r.remaining));
      if (!r.allowed) {
        res.setHeader('Retry-After', String(r.retryAfter));
        return res.status(429).json({ error: 'Too Many Requests' });
      }
      next();
    } catch (err) {
      console.error('[rate-limit] redis error', (err as Error).message);
      if (failOpen) return next();
      next(err);
    }
  };
}
