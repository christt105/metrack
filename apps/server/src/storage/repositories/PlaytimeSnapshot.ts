/** A game's lifetime Steam playtime as last seen in a month (`YYYY-MM`, UTC), so the last write of a month is its closing total. */
export interface PlaytimeSnapshot {
  videogameId: number;
  month: string;
  minutes: number;
  recordedAt: string;
}
