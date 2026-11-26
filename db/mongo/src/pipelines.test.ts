import { type Collection, MongoClient, ObjectId } from 'mongodb';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { engagedAuthorsPipeline, monthlyViewsPipeline, topTagsPipeline } from './pipelines.js';

const url = process.env.TEST_MONGO_URL ?? 'mongodb://127.0.0.1:27017';
const client = new MongoClient(url, { serverSelectionTimeoutMS: 1500 });
let posts: Collection;
let up = false;
const now = new Date(Date.UTC(2026, 10, 15));
const a1 = new ObjectId(), a2 = new ObjectId(), a3 = new ObjectId();
const at = (y: number, m: number) => new Date(Date.UTC(y, m, 10));

beforeAll(async () => {
  up = await client.connect().then(() => true, () => false);
  if (!up) return;
  posts = client.db(`assess_test_${Date.now()}`).collection('posts');
  await posts.insertMany([
    { title: 'a', authorId: a1, tags: ['react', 'node'], views: 100, likes: 10, status: 'published', createdAt: at(2026, 10) },
    { title: 'b', authorId: a1, tags: ['react'], views: 200, likes: 12, status: 'published', createdAt: at(2026, 9) },
    { title: 'c', authorId: a2, tags: ['node', 'redis'], views: 1000, likes: 20, status: 'published', createdAt: at(2026, 6) },
    { title: 'd', authorId: a2, tags: ['react', 'redis'], views: 500, likes: 5, status: 'draft', createdAt: at(2026, 10) },
    { title: 'e', authorId: a3, tags: ['kafka'], views: 0, likes: 0, status: 'published', createdAt: at(2026, 4) },
    { title: 'f', authorId: a3, tags: ['react'], views: 50, likes: 1, status: 'published', createdAt: at(2025, 11) },
  ]);
});
afterAll(async () => {
  if (up) await posts.db.dropDatabase();
  await client.close();
});

describe('posts aggregations', () => {
  it('pipeline 1: published post count per tag, most used first', async ({ skip }) => {
    if (!up) skip();
    const rows = await posts.aggregate(topTagsPipeline()).toArray();
    expect(rows).toEqual([
      { tag: 'react', postCount: 3 },
      { tag: 'node', postCount: 2 },
      { tag: 'kafka', postCount: 1 },
      { tag: 'redis', postCount: 1 },
    ]);
    expect(await posts.aggregate(topTagsPipeline(2)).toArray()).toHaveLength(2);
  });

  it('pipeline 2: authors whose average like-to-view ratio is above 0.05 (drafts and zero views ignored)', async ({ skip }) => {
    if (!up) skip();
    const rows = await posts.aggregate(engagedAuthorsPipeline()).toArray();
    expect(rows).toEqual([{ authorId: a1, avgLikeToView: 0.08, posts: 2 }]);
  });

  it('pipeline 3: total views per month for the last 6 months, oldest first', async ({ skip }) => {
    if (!up) skip();
    const rows = await posts.aggregate(monthlyViewsPipeline(now)).toArray();
    expect(rows).toEqual([
      { year: 2026, month: 7, totalViews: 1000, posts: 1 },
      { year: 2026, month: 10, totalViews: 200, posts: 1 },
      { year: 2026, month: 11, totalViews: 100, posts: 1 },
    ]);
  });
});
