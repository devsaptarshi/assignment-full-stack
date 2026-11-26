import { MongoClient, ObjectId } from 'mongodb';
import { engagedAuthorsPipeline, monthlyViewsPipeline, recommendedIndexes, topTagsPipeline } from './pipelines.js';

const url = process.env.MONGO_URL ?? 'mongodb://127.0.0.1:27017';
const client = new MongoClient(url);
await client.connect();
const posts = client.db(process.env.MONGO_DB ?? 'blog').collection('posts');

const authors = [new ObjectId(), new ObjectId(), new ObjectId()];
const tags = ['react', 'node', 'mongodb', 'redis', 'kafka', 'typescript', 'css', 'testing', 'devops', 'sql', 'graphql', 'docker'];
const now = new Date();
await posts.deleteMany({});
await posts.insertMany(
  Array.from({ length: 120 }, (_, i) => ({
    title: `Post ${i + 1}`,
    authorId: authors[i % authors.length],
    tags: [tags[i % tags.length], tags[(i * 7) % tags.length]],
    views: 100 + ((i * 37) % 900),
    likes: (i * 13) % 80,
    status: i % 5 === 0 ? 'draft' : 'published',
    createdAt: new Date(now.getTime() - (i % 9) * 30 * 24 * 3600 * 1000),
  })),
);
await posts.createIndexes(recommendedIndexes);

console.log('Top tags', await posts.aggregate(topTagsPipeline()).toArray());
console.log('Engaged authors', await posts.aggregate(engagedAuthorsPipeline()).toArray());
console.log('Views per month', await posts.aggregate(monthlyViewsPipeline(now)).toArray());
await client.close();
