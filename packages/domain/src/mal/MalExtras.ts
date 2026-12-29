/** What a MyAnimeList export has that is not imported, counted. */
export interface MalExtras {
  /** Start or finish dates without a whole day, in the future or out of order. */
  dates: number;
  /** Titles watched more than once: the export does not say when. */
  rewatched: number;
  comments: number;
  tags: number;
}
