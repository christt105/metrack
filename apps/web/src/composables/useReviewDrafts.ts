import { inject } from 'vue';
import { deviceStorage } from '../logic/review/deviceStorage';
import { ReviewDrafts } from '../logic/review/ReviewDrafts';
import { reviewDraftsKey } from '../logic/review/reviewDraftsKey';

/** The unsaved reviews kept on this device, as provided by the app root. */
export function useReviewDrafts(): ReviewDrafts {
  return inject(reviewDraftsKey, () => new ReviewDrafts(deviceStorage()), true);
}
