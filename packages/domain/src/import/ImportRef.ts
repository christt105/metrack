/** A title as another service names it: the id it has on IMDb or TVmaze, or the TMDB id itself for a movie. */
export interface ImportRef {
  kind: 'movie' | 'series';
  source: 'imdb' | 'tvmaze' | 'tmdb';
  /** `tt` and digits for IMDb, digits for TVmaze and TMDB. */
  id: string;
}
