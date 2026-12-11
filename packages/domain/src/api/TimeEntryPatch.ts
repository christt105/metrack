/** Body of `PATCH /api/{games|books}/{id}/time-entries/{entryId}`: the new day (`YYYY-MM-DD`), minutes, or both. */
export interface TimeEntryPatch {
  date?: string;
  minutes?: number;
}
