import type { NextEpisode } from './alerts/NextEpisode.js';
import type { Artwork } from './Artwork.js';

/**
 * Groups seasons and holds descriptive metadata. Status, dates and rating live on the seasons;
 * the series only has a free-text review.
 */
export interface Series extends Artwork {
  id: number;
  tmdbId: number | null;
  tvdbId: number | null;
  /** The TMDB episode group suggested to whoever adds the series; it moves nobody. Null when there is none. */
  tmdbEpisodeGroup: string | null;
  /** The ordering this user follows the series by, with null for the regular TMDB seasons. */
  entryTmdbEpisodeGroup?: string | null;
  jellyfinId: string | null;
  title: string;
  originalTitle: string | null;
  /** TMDB's ISO 639-1 code of the original language, `xx` for none; null before it is known. */
  originalLanguage: string | null;
  firstAirDate: string | null;
  overview: string | null;
  genres: string[];
  cast: string[];
  follow: boolean;
  note: string | null;
  /** File name the item had in the vault. It keeps exported page addresses stable. */
  slug: string | null;
  tags: string[];
  /** This user's answer to whether it is anime; null lets its data decide. */
  animeOverride: boolean | null;
  review: string | null;
  /** The usual running time of an episode in minutes as TMDB reports it; null when unknown. */
  episodeRuntime: number | null;
  /** The next episode the last release check announced; null when there is none or it was never checked. */
  nextEpisode: NextEpisode | null;
  /** When the release check last stored `nextEpisode`, as an ISO timestamp; null before the first check. */
  nextEpisodeCheckedAt: string | null;
}
