import type { Book } from '../Book.js';
import type { Movie } from '../Movie.js';
import type { Season } from '../Season.js';
import type { SeasonEpisodes } from '../SeasonEpisodes.js';
import type { Series } from '../Series.js';
import type { SeasonTimeInput } from '../timeSpent/SeasonTimeInput.js';
import type { Videogame } from '../Videogame.js';
import type { WrappedEpisodeViewing } from './WrappedEpisodeViewing.js';
import type { WrappedPass } from './WrappedPass.js';
import type { WrappedPlaytime } from './WrappedPlaytime.js';

/** Everything dated in a library, read once, that the summary of any period is computed from. */
export interface WrappedFacts {
  movies: WrappedPass<Movie>[];
  seasons: WrappedPass<Season>[];
  episodes: WrappedEpisodeViewing[];
  games: WrappedPass<Videogame>[];
  books: WrappedPass<Book>[];
  seasonTimes: SeasonTimeInput[];
  movieList: readonly Movie[];
  videogames: readonly Videogame[];
  bookList: readonly Book[];
  seriesById: ReadonlyMap<number, Series>;
  catalogs: ReadonlyMap<number, SeasonEpisodes>;
  playtime: readonly WrappedPlaytime[];
  undated: number;
}
