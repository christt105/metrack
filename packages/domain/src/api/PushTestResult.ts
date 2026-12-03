/** What sending a test notification did: how many devices the user has and how many push services accepted it. */
export interface PushTestResult {
  devices: number;
  delivered: number;
}
