/** Body of `POST /api/{games|books}/{id}/time-entries`: minutes to add to one day (`YYYY-MM-DD`). */
export interface AddTimeEntryRequest {
  date: string;
  minutes: number;
}
