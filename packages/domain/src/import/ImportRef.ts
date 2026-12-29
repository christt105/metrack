/** A title as another service names it: the id it has on IMDb or TVmaze. */
export interface ImportRef {
  kind: 'movie' | 'series';
  source: 'imdb' | 'tvmaze';
  /** `tt` and digits for IMDb, digits for TVmaze. */
  id: string;
}
