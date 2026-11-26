import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import type { TaskStore } from './task.store.js';

describe('Task API', () => {
  it('creates (201), lists, updates status, deletes (204)', async () => {
    const events: string[] = [];
    const app = createApp({ emit: (e) => events.push(e) });
    const created = await request(app).post('/tasks').send({ title: '  Write tests ', description: 'cover the API', status: 'todo', extra: 'dropped' });
    expect(created.status).toBe(201);
    expect(created.headers.location).toBe(`/tasks/${created.body.id}`);
    expect(created.body).toMatchObject({ title: 'Write tests', description: 'cover the API', status: 'todo' });
    expect(created.body.extra).toBeUndefined();

    const list = await request(app).get('/tasks');
    expect(list.status).toBe(200);
    expect(list.body).toHaveLength(1);

    const patched = await request(app).patch(`/tasks/${created.body.id}`).send({ status: 'in-progress' });
    expect(patched.status).toBe(200);
    expect(patched.body.status).toBe('in-progress');

    expect((await request(app).delete(`/tasks/${created.body.id}`)).status).toBe(204);
    expect((await request(app).get('/tasks')).body).toEqual([]);
    expect(events).toEqual(['task.created', 'task.updated', 'task.deleted']);
  });

  it('defaults status to todo and description to empty', async () => {
    const res = await request(createApp()).post('/tasks').send({ title: 'Only a title' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ status: 'todo', description: '' });
  });

  it.each([
    [{}, 'title is required'],
    [{ title: '   ' }, 'title is required'],
    [{ title: 'x', status: 'blocked' }, 'status must be one of: todo, in-progress, done'],
    [{ title: 'x', description: 42 }, 'description must be a string'],
    [{ title: 'x'.repeat(201) }, 'title must be at most 200 characters'],
  ])('rejects an invalid POST with 400 %#', async (body, error) => {
    const res = await request(createApp()).post('/tasks').send(body);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error });
  });

  it('rejects a PATCH with a missing or invalid status (400) before looking the task up', async () => {
    const app = createApp();
    expect((await request(app).patch('/tasks/anything').send({})).body).toEqual({ error: 'status is required' });
    const bad = await request(app).patch('/tasks/anything').send({ status: 'DONE' });
    expect(bad.status).toBe(400);
  });

  it('returns 404 for an unknown task and an unknown route', async () => {
    const app = createApp();
    const patch = await request(app).patch('/tasks/nope').send({ status: 'done' });
    expect(patch.status).toBe(404);
    expect(patch.body).toEqual({ error: 'Task nope not found' });
    expect((await request(app).delete('/tasks/nope')).status).toBe(404);
    expect((await request(app).get('/nothing-here')).body).toEqual({ error: 'Route GET /nothing-here not found' });
  });

  it('returns 400 for malformed JSON', async () => {
    const res = await request(createApp()).post('/tasks').set('Content-Type', 'application/json').send('{"title":');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Malformed JSON body' });
  });

  it('turns an unexpected failure into a generic 500 without leaking details', async () => {
    const broken: TaskStore = {
      list: async () => { throw new Error('connection refused at 10.0.0.5'); },
      create: async () => { throw new Error('x'); },
      updateStatus: async () => null,
      remove: async () => false,
    };
    const res = await request(createApp({ store: broken })).get('/tasks');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'Internal server error' });
  });
});
