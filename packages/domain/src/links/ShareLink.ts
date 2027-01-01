import type { SearchableType } from '../api/SearchableType.js';
import type { ShareProvider } from './ShareProvider.js';

/**
 * A title page recognized in shared text. `id` is the provider's own: a TMDB or Steam number, an IMDb `tt`
 * id, a Letterboxd or IGDB slug or an Open Library work id. `type` is null when the address does not say it.
 */
export interface ShareLink {
  provider: ShareProvider;
  type: SearchableType | null;
  id: string;
}
