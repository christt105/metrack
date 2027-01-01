import { isAnimatedGenres } from '../filler/isAnimatedGenres.js';
import type { AnimeSubject } from './AnimeSubject.js';
import { isAnime } from './isAnime.js';

/** Whether to offer skipping filler: for anime, and for any animation whose original language is still unknown. */
export function offersFillerSkip(subject: AnimeSubject): boolean {
  if (isAnime(subject)) return true;
  return (
    subject.animeOverride === null &&
    subject.originalLanguage === null &&
    isAnimatedGenres(subject.genres)
  );
}
