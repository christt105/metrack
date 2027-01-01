import { isAnimatedGenres } from '../filler/isAnimatedGenres.js';
import type { AnimeSubject } from './AnimeSubject.js';
import { hasAnimeTag } from './hasAnimeTag.js';

/**
 * The user's answer wins; otherwise a title is anime when it is tagged `anime`, has the `Anime` genre, or is an
 * animation whose original language is Japanese.
 */
export function isAnime(subject: AnimeSubject): boolean {
  if (subject.animeOverride !== null) return subject.animeOverride;
  if (hasAnimeTag(subject.tags)) return true;
  if (subject.genres.some((genre) => genre.trim().toLowerCase() === 'anime')) return true;
  return subject.originalLanguage === 'ja' && isAnimatedGenres(subject.genres);
}
