/** The words of the notifications about titles pending review, in one language. */
export interface ReviewAlertTexts {
  /** The heading of a notification about one title. */
  title(name: string): string;
  body: string;
  /** How a season is named: its series and its number. */
  season(series: string, number: number): string;
  /** The heading of the notification that stands for several titles. */
  summary(count: number): string;
  summaryBody: string;
  /** The button that publishes the title without a review. */
  publish: string;
}
