/** The details to store; an absent one is left as it is. */
export interface TitleDetails {
  originalLanguage?: string;
  /** Minutes, 0 when TMDB has none; only for movies. */
  runtime?: number;
}
