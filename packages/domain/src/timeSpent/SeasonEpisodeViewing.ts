/**
 * Episodes of a season watched together on one date: one viewing of one catalog episode (`key` set, `episodes` 1), or the watched episodes of a season without a catalog, or of a completed one that records no watches, placed on the day the season finished (`key` null), as are the episodes of a season with a finish date that were watched on an unknown date. `date` is null when the viewing has none and `minutes` is null when no running time is known.
 */
export interface SeasonEpisodeViewing {
  key: string | null;
  date: string | null;
  episodes: number;
  minutes: number | null;
}
