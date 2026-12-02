import type { AlertCandidate } from '@metrack/domain';

/** One thing a check can send an alert about: a season or a movie, with the text to title the alert. */
export interface ReleaseSubject {
  candidate: AlertCandidate;
  title: string;
}
