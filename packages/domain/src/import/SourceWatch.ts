/** A watched episode in the numbering of the service the history comes from. */
export interface SourceWatch {
  season: number;
  number: number;
  /** ISO `YYYY-MM-DD`, or null when it was watched on an unknown date. */
  watchedOn: string | null;
}
