import { observeMovieDates, type MovieDateObservation, type MovieDateState } from '@metrack/domain';
import type { MovieDateRepository } from '../storage/repositories/MovieDateRepository.js';

/** Applies one look to the stored state of a catalog movie and saves it when it changed. Null for an unknown movie. */
export async function observeStoredMovieDates(
  repository: MovieDateRepository,
  movieId: number,
  observed: MovieDateObservation,
  at: string,
): Promise<{ state: MovieDateState; changed: boolean } | null> {
  const before = await repository.get(movieId);
  if (!before) return null;
  const state = observeMovieDates(before, observed, at);
  const changed = JSON.stringify(state) !== JSON.stringify(before);
  if (changed) await repository.save(movieId, state);
  return { state, changed };
}
