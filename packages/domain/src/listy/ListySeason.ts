/** One season of a Listy series, named by its place in the list, which is not its season number. */
export interface ListySeason {
  position: number;
  title: string | null;
  /** One flag per episode, or null when Listy keeps none for the season. */
  watched: boolean[] | null;
  /** ISO `YYYY-MM-DD` of the day it was finished, or null. */
  completedOn: string | null;
}
