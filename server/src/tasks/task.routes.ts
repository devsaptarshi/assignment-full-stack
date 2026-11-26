import { Router } from 'express';
import { createTaskController, type TaskEvents } from './task.controller.js';
import type { TaskStore } from './task.store.js';
import { validateCreateTask, validateUpdateStatus } from './task.validation.js';

export function taskRoutes(store: TaskStore, emit?: TaskEvents) {
  const c = createTaskController(store, emit);
  const router = Router();
  router.get('/', c.list);
  router.post('/', validateCreateTask, c.create);
  router.patch('/:id', validateUpdateStatus, c.updateStatus);
  router.delete('/:id', c.remove);
  return router;
}
