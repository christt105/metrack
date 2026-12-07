import type { AlertSubjectType, DateAlertKey, DateAlertKind } from '@metrack/domain';
import type { Row } from './Row.js';

export function dateAlertKeyFromRow(row: Row): DateAlertKey {
  return {
    subjectType: row.subject_type as AlertSubjectType,
    subjectId: Number(row.subject_id),
    kind: row.kind as DateAlertKind,
    releaseDate: String(row.release_date),
  };
}
