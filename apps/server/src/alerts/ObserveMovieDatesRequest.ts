import type { MovieDateObservation } from '@metrack/domain';

export interface ObserveMovieDatesRequest {
  movieId: number;
  observed: MovieDateObservation;
  /** When the look happened, as an ISO timestamp. */
  observedAt: string;
}
