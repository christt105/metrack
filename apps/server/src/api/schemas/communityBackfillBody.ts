export const communityBackfillBody = {
  type: 'object',
  properties: {
    dryRun: { type: 'boolean' },
    userId: { type: 'integer', minimum: 1 },
    cursor: {
      type: 'object',
      properties: {
        userId: { type: 'integer', minimum: 1 },
        source: { enum: ['movie', 'season', 'videogame', 'book', 'series'] },
        after: { type: 'integer', minimum: 0 },
      },
      required: ['userId', 'source', 'after'],
    },
  },
  required: ['dryRun'],
} as const;
