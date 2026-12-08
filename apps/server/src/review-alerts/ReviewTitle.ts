import type { ReviewSubject } from '../storage/repositories/ReviewSubject.js';

/** A title still pending review, with what its notification shows. `season` is set for a season, named after `name`, its series. */
export interface ReviewTitle {
  subject: ReviewSubject;
  name: string;
  season?: number;
  cover: string | null;
}
