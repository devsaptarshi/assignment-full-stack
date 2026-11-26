import { randomUUID } from 'node:crypto';
import type { CreateTaskInput, Task, TaskStatus } from './task.types.js';

export interface TaskStore {
  list(): Promise<Task[]>;
  create(input: CreateTaskInput): Promise<Task>;
  updateStatus(id: string, status: TaskStatus): Promise<Task | null>;
  remove(id: string): Promise<boolean>;
}

export function createMemoryTaskStore(seed: Task[] = []): TaskStore {
  const tasks: Task[] = [...seed];
  return {
    async list() {
      return tasks.map((t) => ({ ...t }));
    },
    async create(input) {
      const now = new Date().toISOString();
      const task: Task = { id: randomUUID(), ...input, createdAt: now, updatedAt: now };
      tasks.push(task);
      return { ...task };
    },
    async updateStatus(id, status) {
      const task = tasks.find((t) => t.id === id);
      if (!task) return null;
      task.status = status;
      task.updatedAt = new Date().toISOString();
      return { ...task };
    },
    async remove(id) {
      const i = tasks.findIndex((t) => t.id === id);
      if (i === -1) return false;
      tasks.splice(i, 1);
      return true;
    },
  };
}
