import type { EpisodePair } from './EpisodePair.js';
import { findShiftedSeasons } from './findShiftedSeasons.js';
import type { ImportEpisode } from './ImportEpisode.js';
import { pairByDay } from './pairByDay.js';
import { pairByNextDay } from './pairByNextDay.js';
import { pairByPosition } from './pairByPosition.js';
import { pairByTitle } from './pairByTitle.js';
import type { SourceEpisode } from './SourceEpisode.js';

/** How far apart two services may date the same episode, as in `matchSeasonsByAirDate`. */
const TOLERANCE_DAYS = 3;

/**
 * Finds which TMDB episode each episode of another service is, by `s<season>e<episode>` in that service's numbering,
 * when both lists are complete. The signs, from the strongest: the same title, the same day, the same position in a
 * season that looks the same on both sides, and the same season and number one day apart. An identical title that
 * points elsewhere rules out a pair made by any other sign. An episode without a sign, or whose TMDB episode another
 * one claims too, is left out rather than guessed.
 */
export function matchSourceEpisodes(
  source: readonly SourceEpisode[],
  target: readonly ImportEpisode[],
): Map<string, ImportEpisode> {
  const sources = [...source].sort((a, b) => a.season - b.season || a.number - b.number);
  const targets = [...target].sort(
    (a, b) => a.seasonNumber - b.seasonNumber || a.number - b.number,
  );
  const titles = pairByTitle(sources, targets, TOLERANCE_DAYS);
  const shifted = findShiftedSeasons(sources, targets, titles.confirmed);
  const placed = new Map<SourceEpisode, ImportEpisode>();
  const place = (pairs: readonly EpisodePair[]): void => {
    for (const pair of pairs) {
      if (!titles.contradicts(pair)) placed.set(pair.source, pair.target);
    }
  };
  place(pairByPosition(sources, targets, shifted, TOLERANCE_DAYS));
  place(pairByDay(sources, targets, titles));
  place(titles.confirmed);
  const taken = new Set(placed.values());
  place(
    pairByNextDay(
      sources.filter((episode) => !placed.has(episode)),
      targets.filter((episode) => !taken.has(episode)),
      shifted,
    ),
  );
  const claims = new Map<number, number>();
  for (const { tmdbId } of placed.values()) claims.set(tmdbId, (claims.get(tmdbId) ?? 0) + 1);
  return new Map(
    [...placed]
      .filter(([, { tmdbId }]) => claims.get(tmdbId) === 1)
      .map(([{ season, number }, episode]) => [`s${season}e${number}`, episode]),
  );
}
