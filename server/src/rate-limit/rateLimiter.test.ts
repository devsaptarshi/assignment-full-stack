import express from 'express';
import { Redis } from 'ioredis';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { rateLimit } from './rateLimit.middleware.js';
import { rateLimiter } from './rateLimiter.js';

const url = process.env.TEST_REDIS_URL ?? 'redis://127.0.0.1:6379/15';
const redis = new Redis(url, { lazyConnect: true, maxRetriesPerRequest: 0, retryStrategy: () => null });
let up = false;
beforeAll(async () => { up = await redis.connect().then(() => true, () => false); });
afterAll(() => redis.disconnect());

describe('rateLimiter (Redis sliding window)', () => {
  beforeEach(async () => { if (up) await redis.del('rate_limit:u1', 'rate_limit:u2', 'rate_limit:ip:::ffff:127.0.0.1', 'rate_limit:race'); });

  it('allows up to the limit, then blocks with a Retry-After', async ({ skip }) => {
    if (!up) skip();
    const t0 = 1_000_000;
    for (let i = 0; i < 3; i++) expect(await rateLimiter(redis, 'u1', 3, 60, t0 + i)).toEqual({ allowed: true, remaining: 2 - i });
    const blocked = await rateLimiter(redis, 'u1', 3, 60, t0 + 10_000);
    expect(blocked).toEqual({ allowed: false, remaining: 0, retryAfter: 50 });
    expect(await redis.zcard('rate_limit:u1')).toBe(3);
  });

  it('slides: once old requests leave the window, new ones are allowed again', async ({ skip }) => {
    if (!up) skip();
    const t0 = 2_000_000;
    for (let i = 0; i < 3; i++) await rateLimiter(redis, 'u2', 3, 60, t0);
    expect((await rateLimiter(redis, 'u2', 3, 60, t0 + 59_999)).allowed).toBe(false);
    expect((await rateLimiter(redis, 'u2', 3, 60, t0 + 60_001)).allowed).toBe(true);
  });

  it('sets a TTL on the key so idle users do not leak memory', async ({ skip }) => {
    if (!up) skip();
    await rateLimiter(redis, 'u1', 100, 60);
    const ttl = await redis.pttl('rate_limit:u1');
    expect(ttl).toBeGreaterThan(55_000);
    expect(ttl).toBeLessThanOrEqual(60_000);
  });

  it('is atomic: 50 concurrent requests with a limit of 10 let exactly 10 through', async ({ skip }) => {
    if (!up) skip();
    const results = await Promise.all(Array.from({ length: 50 }, () => rateLimiter(redis, 'race', 10, 60)));
    expect(results.filter((r) => r.allowed)).toHaveLength(10);
  });

  it('middleware: 429 with Retry-After and rate-limit headers', async ({ skip }) => {
    if (!up) skip();
    const app = express().use(rateLimit(redis, { limit: 2, windowSec: 60, identify: () => 'u2' })).get('/', (_req, res) => { res.json({ ok: true }); });
    const a = await request(app).get('/');
    expect(a.status).toBe(200);
    expect(a.headers['x-ratelimit-remaining']).toBe('1');
    await request(app).get('/');
    const c = await request(app).get('/');
    expect(c.status).toBe(429);
    expect(Number(c.headers['retry-after'])).toBeGreaterThan(0);
    expect(c.body).toEqual({ error: 'Too Many Requests' });
  });
});

describe('rateLimit middleware when Redis is down', () => {
  it('fails open by default and closed when asked', async () => {
    const dead = new Redis('redis://127.0.0.1:1', { lazyConnect: true, maxRetriesPerRequest: 0, retryStrategy: () => null, enableOfflineQueue: false });
    const make = (failOpen: boolean) => {
      const app = express().use(rateLimit(dead, { failOpen })).get('/', (_req, res) => { res.json({ ok: true }); });
      app.use((_e: unknown, _q: express.Request, res: express.Response, _n: express.NextFunction) => { res.status(503).json({ error: 'unavailable' }); });
      return app;
    };
    expect((await request(make(true)).get('/')).status).toBe(200);
    expect((await request(make(false)).get('/')).status).toBe(503);
    dead.disconnect();
  });
});
