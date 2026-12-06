/** A game's lifetime Steam playtime in minutes as it stood at the end of a month (`YYYY-MM`, UTC). */
export interface WrappedPlaytime {
  videogameId: number;
  month: string;
  minutes: number;
}
