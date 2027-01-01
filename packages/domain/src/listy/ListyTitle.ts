/** What Listy keeps of any movie or series. */
export interface ListyTitle {
  title: string;
  /** Null when its address is not one of TMDB, as for a title added by hand. */
  tmdbId: number | null;
  marked: boolean;
  /** ISO `YYYY-MM-DD` of the day it was marked, or null. */
  doneOn: string | null;
  /** ISO `YYYY-MM-DD` of its last change, or null. */
  updatedOn: string | null;
}
