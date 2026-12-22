/** The minutes a Steam game gained on one UTC day (`YYYY-MM-DD`). */
export interface PlaytimeDay {
  videogameId: number;
  day: string;
  minutes: number;
}
