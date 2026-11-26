import { randomUUID } from 'node:crypto';
import type { Redis } from 'ioredis';

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfter?: number;
}

const SLIDING_WINDOW = `
local key, now, windowStart, limit, ttlMs, member = KEYS[1], tonumber(ARGV[1]), tonumber(ARGV[2]), tonumber(ARGV[3]), tonumber(ARGV[4]), ARGV[5]
redis.call('ZREMRANGEBYSCORE', key, '-inf', windowStart)
local count = redis.call('ZCARD', key)
if count < limit then
  redis.call('ZADD', key, now, member)
  redis.call('PEXPIRE', key, ttlMs)
  return {1, limit - count - 1, 0}
end
local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
local retryMs = ttlMs
if oldest[2] then retryMs = tonumber(oldest[2]) + ttlMs - now end
return {0, 0, retryMs}
`;

export async function rateLimiter(redis: Redis, userId: string, limit = 100, windowSec = 60, now = Date.now()): Promise<RateLimitResult> {
  const key = `rate_limit:${userId}`;
  const windowMs = windowSec * 1000;
  const windowStart = now - windowMs;

  const member = `${now}-${randomUUID()}`;
  const [allowed, remaining, retryMs] = (await redis.eval(SLIDING_WINDOW, 1, key, now, windowStart, limit, windowMs, member)) as [number, number, number];
  return allowed === 1
    ? { allowed: true, remaining }
    : { allowed: false, remaining: 0, retryAfter: Math.max(1, Math.ceil(retryMs / 1000)) };
}
