import type { Book } from '../Book.js';
import type { Movie } from '../Movie.js';
import type { Season } from '../Season.js';
import type { SeasonEpisodes } from '../SeasonEpisodes.js';
import type { Series } from '../Series.js';
import type { TimeEntry } from '../timeSpent/TimeEntry.js';
import type { Videogame } from '../Videogame.js';
import type { WrappedPlaytime } from './WrappedPlaytime.js';
import type { WrappedSeriesWatches } from './WrappedSeriesWatches.js';

/** One user's whole library, as stored, that a yearly summary is computed from. */
export interface WrappedInput {
  movies: readonly Movie[];
  series: readonly Series[];
  seasons: readonly Season[];
  videogames: readonly Videogame[];
  books: readonly Book[];
  /** The episode catalogs of the seasons. */
  seasonEpisodes: readonly SeasonEpisodes[];
  episodeWatches: readonly WrappedSeriesWatches[];
  /** The monthly Steam playtime snapshots of the user's games. */
  playtime: readonly WrappedPlaytime[];
  /** The time entries of the user's games and books. */
  timeEntries: readonly TimeEntry[];
}
