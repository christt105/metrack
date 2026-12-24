export const communityPushBody = {
  type: 'object',
  properties: {
    claim: { type: 'boolean' },
    vapidPublicKey: { type: 'string', maxLength: 200 },
    outcomes: {
      type: 'object',
      properties: {
        userId: { type: 'integer', minimum: 1 },
        devices: {
          type: 'array',
          maxItems: 100,
          items: {
            type: 'object',
            properties: {
              id: { type: 'integer', minimum: 1 },
              outcome: { enum: ['accepted', 'gone'] },
            },
            required: ['id', 'outcome'],
            additionalProperties: false,
          },
        },
      },
      required: ['userId', 'devices'],
      additionalProperties: false,
    },
  },
  required: ['claim', 'vapidPublicKey'],
  additionalProperties: false,
} as const;
