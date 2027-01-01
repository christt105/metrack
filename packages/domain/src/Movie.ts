import type { Artwork } from './Artwork.js';
import type { Tracking } from './Tracking.js';

export interface Movie extends Tracking, Artwork {
  id: number;
  tmdbId: number | null;
  jellyfinId: string | null;
  title: string;
  originalTitle: string | null;
  /** TMDB's ISO 639-1 code of the original language, `xx` for none; null before it is known. */
  originalLanguage: string | null;
  releaseDate: string | null;
  /** Earliest theatrical release in any country, once a release check confirmed one. */
  officialReleaseDate?: string | null;
  /** Earliest theatrical release in Spain, once a release check confirmed one. */
  spainReleaseDate?: string | null;
  /** True when a release check found no theatrical release anywhere, so `releaseDate` may be a placeholder. */
  releaseDateEstimated?: boolean;
  overview: string | null;
  genres: string[];
  cast: string[];
  director: string | null;
  /** Running time in minutes as TMDB reports it; null before it is known and 0 when TMDB has none. */
  runtime: number | null;
  follow: boolean;
  note: string | null;
  /** File name the item had in the vault. It keeps exported page addresses stable. */
  slug: string | null;
  tags: string[];
  /** This user's answer to whether it is anime; null lets its data decide. */
  animeOverride: boolean | null;
}
