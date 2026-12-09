import type { WrappedImageCount } from './WrappedImageCount.js';
import type { WrappedImageFact } from './WrappedImageFact.js';

/**
 * Everything the shared image shows, as plain JSON with the texts already written. hours and hoursLine are null when the year has no time; covers holds one address per cover slot, null for a slot without a loadable picture; banner is the picture behind the top of the image; address is the public page without its scheme. fileName has no format and no extension.
 */
export interface WrappedImageContent {
  year: number;
  kicker: string;
  title: string;
  hours: string | null;
  hoursLine: string | null;
  counts: WrappedImageCount[];
  facts: WrappedImageFact[];
  covers: (string | null)[];
  banner: string | null;
  address: string | null;
  period: string;
  fileName: string;
  shareTitle: string;
}
