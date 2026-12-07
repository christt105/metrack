import type { AlertSubjectType } from './AlertSubjectType.js';
import type { DateAlertKind } from './DateAlertKind.js';

/** Identifies one date alert. The date is part of the key, so a title whose date moves again alerts again. */
export interface DateAlertKey {
  subjectType: AlertSubjectType;
  subjectId: number;
  kind: DateAlertKind;
  releaseDate: string;
}
