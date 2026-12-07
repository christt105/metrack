/** What a release source knows about a movie. */
export interface MovieRelease {
  posterUrl: string | null;
  /** First release in Spain (premiere or limited), else the earliest theatrical one anywhere, else the worldwide release date. */
  releaseDate: string | null;
  /** Earliest premiere or limited release in any country; null while the date is only the worldwide placeholder. */
  officialDate: string | null;
  /** Earliest premiere or limited release in Spain. */
  spainDate: string | null;
  flatrateEs: boolean;
}
