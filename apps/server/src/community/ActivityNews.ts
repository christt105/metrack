import type { DueActivity } from '../storage/repositories/DueActivity.js';

/** What a notification about activity says, without what only claiming it needed. */
export interface ActivityNews extends Pick<
  DueActivity,
  'language' | 'people' | 'rows' | 'titleCount'
> {
  kind: 'activity';
  personCount: number;
}
