import type { NewReleaseDateAlert } from '../storage/repositories/NewReleaseDateAlert.js';

export interface RecordDateAlertsRequest {
  alerts: NewReleaseDateAlert[];
}
