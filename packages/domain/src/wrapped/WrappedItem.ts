import type { WrappedItemKind } from './WrappedItemKind.js';

/**
 * An item a summary card names. `title` is the series' title for a season, with `seasonNumber` and `seasonTitle` to tell the season apart. `cover` and `banner` are stored image references (`/api/images/<hash>`) or provider URLs, a season falling back to its series' artwork. `rating` is the user's (1 to 7), null when unrated.
 */
export interface WrappedItem {
  kind: WrappedItemKind;
  id: number;
  title: string;
  seriesId: number | null;
  seasonNumber: number | null;
  seasonTitle: string | null;
  cover: string | null;
  banner: string | null;
  rating: number | null;
}
