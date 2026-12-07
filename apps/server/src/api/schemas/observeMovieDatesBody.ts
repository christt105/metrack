const date = { anyOf: [{ type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' }, { type: 'null' }] };

export const observeMovieDatesBody = {
  type: 'object',
  properties: {
    movieId: { type: 'integer', minimum: 1 },
    observed: {
      type: 'object',
      properties: { officialDate: date, spainDate: date },
      required: ['officialDate', 'spainDate'],
    },
    observedAt: { type: 'string', minLength: 1, maxLength: 40 },
  },
  required: ['movieId', 'observed', 'observedAt'],
} as const;
