import type { NextMarks } from '../repositories/NextMarks.js';
import type { Row } from './Row.js';
import { text } from './rowMapping.js';

export function nextMarks(row: Row): NextMarks {
  return { hiddenAt: text(row.next_hidden_at), pinnedAt: text(row.next_pinned_at) };
}
