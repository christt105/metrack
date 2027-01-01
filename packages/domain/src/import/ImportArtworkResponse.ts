export interface ImportArtworkResponse {
  /** Games and books finished by this request. */
  processed: number;
  /** Games of the library still waiting for their artwork. */
  games: number;
}
