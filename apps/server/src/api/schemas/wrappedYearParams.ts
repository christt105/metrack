export const wrappedYearParams = {
  type: 'object',
  properties: { year: { type: 'integer', minimum: 1900, maximum: 9999 } },
  required: ['year'],
} as const;
