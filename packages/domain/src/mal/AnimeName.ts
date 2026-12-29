/** What to look for on TMDB to find an anime by its title. */
export interface AnimeName {
  name: string;
  /** The season the title names, or null when it names none. */
  season: number | null;
  /** Whether the title is only a part of a season. */
  partial: boolean;
}
