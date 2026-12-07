import { ALERT_SUBJECT_TYPES, DATE_ALERT_KINDS } from '@metrack/domain';

export const recordDateAlertsBody = {
  type: 'object',
  properties: {
    alerts: {
      type: 'array',
      maxItems: 200,
      items: {
        type: 'object',
        properties: {
          subjectType: { enum: [...ALERT_SUBJECT_TYPES] },
          subjectId: { type: 'integer', minimum: 1 },
          kind: { enum: [...DATE_ALERT_KINDS] },
          releaseDate: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
          title: { type: 'string', maxLength: 1000 },
          message: { type: 'string', maxLength: 1000 },
          sentAt: { type: 'string', minLength: 1, maxLength: 40 },
        },
        required: ['subjectType', 'subjectId', 'kind', 'releaseDate', 'title', 'message', 'sentAt'],
      },
    },
  },
  required: ['alerts'],
} as const;
