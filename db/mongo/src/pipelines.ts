import type { Document, IndexDescription } from 'mongodb';

export const topTagsPipeline = (limit = 10): Document[] => [
  { $match: { status: 'published' } },
  { $unwind: '$tags' },
  { $group: { _id: '$tags', postCount: { $sum: 1 } } },
  { $sort: { postCount: -1, _id: 1 } },
  { $limit: limit },
  { $project: { _id: 0, tag: '$_id', postCount: 1 } },
];

export const engagedAuthorsPipeline = (minRatio = 0.05): Document[] => [
  { $match: { status: 'published', views: { $gt: 0 } } },
  { $group: { _id: '$authorId', avgLikeToView: { $avg: { $divide: ['$likes', '$views'] } }, posts: { $sum: 1 } } },
  { $match: { avgLikeToView: { $gt: minRatio } } },
  { $sort: { avgLikeToView: -1 } },
  { $project: { _id: 0, authorId: '$_id', avgLikeToView: { $round: ['$avgLikeToView', 4] }, posts: 1 } },
];

export const monthlyViewsPipeline = (now = new Date(), months = 6): Document[] => {
  const since = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (months - 1), 1));
  return [
    { $match: { status: 'published', createdAt: { $gte: since, $lte: now } } },
    { $group: { _id: { year: { $year: '$createdAt' }, month: { $month: '$createdAt' } }, totalViews: { $sum: '$views' }, posts: { $sum: 1 } } },
    { $sort: { '_id.year': 1, '_id.month': 1 } },
    { $project: { _id: 0, year: '$_id.year', month: '$_id.month', totalViews: 1, posts: 1 } },
  ];
};

export const recommendedIndexes: IndexDescription[] = [
  { key: { status: 1, tags: 1 }, name: 'status_tags' },
  { key: { status: 1, authorId: 1 }, name: 'status_author' },
  { key: { status: 1, createdAt: -1 }, name: 'status_createdAt' },
];
