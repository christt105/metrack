/** What Listy keeps of any game or book. */
export interface ListyWork {
  title: string;
  /** The IMDb or Goodreads id in its address, only to tell two lists name the same one; null when added by hand. */
  sourceId: string | null;
  year: number | null;
  marked: boolean;
  /** ISO `YYYY-MM-DD` of the day it was marked, or null. */
  doneOn: string | null;
  /** ISO `YYYY-MM-DD` of its last change, or null. */
  updatedOn: string | null;
}
