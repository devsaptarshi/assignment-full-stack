const num = (v: string | undefined, fallback: number) => (v && Number.isFinite(Number(v)) ? Number(v) : fallback);

export const config = {
  port: num(process.env.PORT, 4000),
  redisUrl: process.env.REDIS_URL ?? 'redis://127.0.0.1:6379',
  jwtSecret: process.env.JWT_SECRET ?? 'dev-only-secret',
  rateLimit: num(process.env.RATE_LIMIT, 100),
  rateWindowSec: num(process.env.RATE_WINDOW_SEC, 60),
  heartbeatMs: num(process.env.WS_HEARTBEAT_MS, 30_000),
};

if (process.env.NODE_ENV === 'production' && config.jwtSecret === 'dev-only-secret') {
  throw new Error('JWT_SECRET must be set in production');
}
