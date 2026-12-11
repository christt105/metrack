/** Body of `PUT /api/{games|books}/{id}/time-entries/undated`: the minutes of the item's total that no day holds. */
export interface SetUndatedTimeRequest {
  minutes: number;
}
