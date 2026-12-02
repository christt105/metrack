/** A followed title whose release check is due, with the user it belongs to. */
export interface DueRelease {
  userId: number;
  subjectType: 'series' | 'movie';
  subjectId: number;
  tmdbId: number;
  title: string;
  /** The TMDB episode group the user follows the series by, when it is not the regular seasons. */
  episodeGroup: string | null;
}
