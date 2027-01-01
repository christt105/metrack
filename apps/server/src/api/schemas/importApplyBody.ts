import { MEDIA_STATUSES, RATING_MAX, RATING_MIN } from '@metrack/domain';

const day = { type: ['string', 'null'], pattern: '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' } as const;
const tmdbId = { type: 'integer', minimum: 1, maximum: 2_147_483_647 } as const;
const key = { type: 'string', minLength: 1, maxLength: 80 } as const;

const tracking = {
  type: 'object',
  properties: {
    status: { enum: MEDIA_STATUSES },
    startedOn: day,
    finishedOn: day,
    rating: { type: ['integer', 'null'], minimum: RATING_MIN, maximum: RATING_MAX },
  },
  required: ['status', 'startedOn', 'finishedOn', 'rating'],
  additionalProperties: false,
} as const;

const movie = {
  type: 'object',
  properties: { kind: { const: 'movie' }, key, tmdbId, watchedOn: day, tracking },
  required: ['kind', 'key', 'tmdbId', 'watchedOn'],
  additionalProperties: false,
} as const;

const series = {
  type: 'object',
  properties: {
    kind: { const: 'series' },
    key,
    tmdbId,
    seasons: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          number: { type: 'integer', minimum: 1, maximum: 100_000 },
          episodes: {
            type: 'array',
            items: {
              type: 'object',
              properties: { tmdbId, watchedOn: day },
              required: ['tmdbId', 'watchedOn'],
              additionalProperties: false,
            },
          },
          tracking,
        },
        required: ['number', 'episodes'],
        additionalProperties: false,
      },
    },
  },
  required: ['kind', 'key', 'tmdbId', 'seasons'],
  additionalProperties: false,
} as const;

const work = {
  type: 'object',
  properties: {
    kind: { enum: ['game', 'book'] },
    key,
    externalId: { type: ['string', 'null'], pattern: '^([1-9][0-9]{0,8}|OL[1-9][0-9]{0,11}W)$' },
    entryId: { type: ['integer', 'null'], minimum: 1, maximum: 2_147_483_647 },
    completed: { type: 'boolean' },
    completedOn: day,
  },
  required: ['kind', 'key', 'externalId', 'entryId', 'completed', 'completedOn'],
  additionalProperties: false,
} as const;

/** The titles of a history to write, as `ImportApplyRequest`. */
export const importApplyBody = {
  type: 'object',
  properties: { items: { type: 'array', items: { anyOf: [movie, series, work] } } },
  required: ['items'],
  additionalProperties: false,
} as const;
