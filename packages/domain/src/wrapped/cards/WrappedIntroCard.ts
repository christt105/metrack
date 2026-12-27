/** The opening card: the year, its period and the days with activity. */
export interface WrappedIntroCard {
  kind: 'intro';
  year: number;
  start: string;
  end: string;
  inProgress: boolean;
  activeDays: number;
}
