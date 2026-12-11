import { MAX_TIME_SPENT_MINUTES } from '@metrack/domain';
import { DATE_PATTERN } from './fieldTypes.js';

const date = { type: 'string', pattern: DATE_PATTERN } as const;
const minutes = { type: 'integer', minimum: 1, maximum: MAX_TIME_SPENT_MINUTES } as const;

export const timeEntryParams = {
  type: 'object',
  properties: { id: { type: 'integer', minimum: 1 }, entryId: { type: 'integer', minimum: 1 } },
  required: ['id', 'entryId'],
} as const;

export const addTimeEntryBody = {
  type: 'object',
  properties: { date, minutes },
  required: ['date', 'minutes'],
  additionalProperties: false,
} as const;

export const timeEntryPatchBody = {
  type: 'object',
  properties: { date, minutes },
  additionalProperties: false,
  minProperties: 1,
} as const;

export const undatedTimeBody = {
  type: 'object',
  properties: { minutes: { type: 'integer', minimum: 0, maximum: MAX_TIME_SPENT_MINUTES } },
  required: ['minutes'],
  additionalProperties: false,
} as const;
