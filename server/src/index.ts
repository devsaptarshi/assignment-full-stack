import { createServer } from 'node:http';
import { Redis } from 'ioredis';
import { createApp } from './app.js';
import { verifyToken } from './auth.js';
import { config } from './config.js';
import { rateLimit } from './rate-limit/rateLimit.middleware.js';
import { createNotificationHub, type NotificationHub } from './realtime/notificationHub.js';

const redis = new Redis(config.redisUrl, { maxRetriesPerRequest: 1, lazyConnect: true });
redis.on('error', (e) => console.error('[redis]', e.message));
await redis.connect().catch(() => console.warn('[redis] not reachable: rate limiting fails open until it is'));

let hub: NotificationHub | null = null;
const app = createApp({
  rateLimit: rateLimit(redis, { limit: config.rateLimit, windowSec: config.rateWindowSec }),

  emit: (type, task) => hub?.broadcast({ type, task }),
});

const server = createServer(app);
hub = createNotificationHub({ server, verifyToken: (t) => verifyToken(t, config.jwtSecret), heartbeatMs: config.heartbeatMs });

server.listen(config.port, () => console.log(`API on http://localhost:${config.port} · WebSocket on ws://localhost:${config.port}/ws?token=...`));

const shutdown = async () => {
  server.close();
  await hub?.close();
  redis.disconnect();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
