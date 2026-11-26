import type { NextFunction, Request, Response } from 'express';
import { notFound } from '../errors.js';
import type { TaskStore } from './task.store.js';
import type { CreateTaskInput, Task, TaskStatus } from './task.types.js';

export type TaskEvents = (event: 'task.created' | 'task.updated' | 'task.deleted', task: Pick<Task, 'id'> & Partial<Task>) => void;

export function createTaskController(store: TaskStore, emit: TaskEvents = () => {}) {
  return {
    async list(_req: Request, res: Response, next: NextFunction) {
      try {
        res.status(200).json(await store.list());
      } catch (err) {
        next(err);
      }
    },

    async create(req: Request<object, Task, CreateTaskInput>, res: Response, next: NextFunction) {
      try {
        const task = await store.create(req.body);
        emit('task.created', task);
        res.status(201).location(`/tasks/${task.id}`).json(task);
      } catch (err) {
        next(err);
      }
    },

    async updateStatus(req: Request<{ id: string }, Task, { status: TaskStatus }>, res: Response, next: NextFunction) {
      try {
        const task = await store.updateStatus(req.params.id, req.body.status);
        if (!task) throw notFound(`Task ${req.params.id} not found`);
        emit('task.updated', task);
        res.status(200).json(task);
      } catch (err) {
        next(err);
      }
    },

    async remove(req: Request<{ id: string }>, res: Response, next: NextFunction) {
      try {
        if (!(await store.remove(req.params.id))) throw notFound(`Task ${req.params.id} not found`);
        emit('task.deleted', { id: req.params.id });
        res.status(204).end();
      } catch (err) {
        next(err);
      }
    },
  };
}
