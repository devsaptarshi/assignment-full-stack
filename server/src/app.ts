import express, { type RequestHandler } from 'express';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import type { TaskEvents } from './tasks/task.controller.js';
import { taskRoutes } from './tasks/task.routes.js';
import { createMemoryTaskStore, type TaskStore } from './tasks/task.store.js';

export interface AppDeps {
  store?: TaskStore;
  rateLimit?: RequestHandler;
  emit?: TaskEvents;
}

export function createApp({ store = createMemoryTaskStore(), rateLimit, emit }: AppDeps = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));
  app.get('/health', (_req, res) => { res.json({ ok: true }); });
  if (rateLimit) app.use('/tasks', rateLimit);
  app.use('/tasks', taskRoutes(store, emit));
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
