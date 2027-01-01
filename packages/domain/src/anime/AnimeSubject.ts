/** What is known about a title when deciding whether it is anime. */
export interface AnimeSubject {
  /** The user's own answer; null lets the title's data decide. */
  animeOverride: boolean | null;
  tags: readonly string[];
  genres: readonly string[];
  /** ISO 639-1 code of the original language; null when unknown. */
  originalLanguage: string | null;
}
