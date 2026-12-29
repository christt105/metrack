/** The part of a TVmaze show metrack reads. */
export interface TvmazeShow {
  id: number;
  externals?: { imdb?: string | null; thetvdb?: number | null };
}
