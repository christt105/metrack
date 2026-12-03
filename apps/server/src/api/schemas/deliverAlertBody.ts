export const deliverAlertBody = {
  type: 'object',
  properties: {
    title: { type: 'string', minLength: 1, maxLength: 1000 },
    message: { type: 'string', maxLength: 2000 },
    imageUrl: { type: 'string', maxLength: 1000 },
    url: { type: 'string', maxLength: 1000 },
    tag: { type: 'string', maxLength: 200 },
  },
  required: ['title', 'message'],
  additionalProperties: false,
} as const;
