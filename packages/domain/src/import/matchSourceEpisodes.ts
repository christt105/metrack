import type { OrderedEpisode } from '../sync/OrderedEpisode.js';
import type { SourceEpisode } from './SourceEpisode.js';

/** How far apart two services may date the same episode, as in `matchSeasonsByAirDate`. */
const TOLERANCE_DAYS = 3;
const DAY_MS = 86_400_000;

const keyOf = (episode: SourceEpisode): string => `s${episode.season}e${episode.number}`;

function groupBy<T, K>(items: readonly T[], keyOfItem: (item: T) => K | null): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const item of items) {
    const key = keyOfItem(item);
    if (key === null) continue;
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}

function isSameTime(a: string | null, b: string | null): boolean {
  if (a === null || b === null) return true;
  return Math.abs(Date.parse(a) - Date.parse(b)) <= TOLERANCE_DAYS * DAY_MS;
}

function pairByDay(
  source: readonly SourceEpisode[],
  target: readonly OrderedEpisode[],
): Map<string, OrderedEpisode> {
  const pairs = new Map<string, OrderedEpisode>();
  const targets = groupBy(target, (episode) => episode.airDate);
  for (const [day, episodes] of groupBy(source, (episode) => episode.airDate)) {
    const sameDay = targets.get(day);
    if (sameDay?.length !== episodes.length) continue;
    episodes.forEach((episode, i) => pairs.set(keyOf(episode), sameDay[i] as OrderedEpisode));
  }
  return pairs;
}

function pairByPosition(
  source: readonly SourceEpisode[],
  target: readonly OrderedEpisode[],
  byDay: ReadonlyMap<string, OrderedEpisode>,
): Map<string, OrderedEpisode> {
  const pairs = new Map<string, OrderedEpisode>();
  const targets = groupBy(target, (episode) => episode.seasonNumber);
  for (const [number, episodes] of groupBy(source, (episode) => episode.season)) {
    const season = targets.get(number);
    if (season?.length !== episodes.length) continue;
    const agrees = episodes.every((episode, i) => {
      const other = season[i] as OrderedEpisode;
      const dated = byDay.get(keyOf(episode));
      return (
        isSameTime(episode.airDate, other.airDate) &&
        (dated === undefined || dated.tmdbId === other.tmdbId)
      );
    });
    if (!agrees) continue;
    episodes.forEach((episode, i) => pairs.set(keyOf(episode), season[i] as OrderedEpisode));
  }
  return pairs;
}

/**
 * Finds which TMDB episode each episode of another service is, by `s<season>e<episode>` in that service's numbering,
 * when both lists are complete. Two signs are trusted, whatever the seasons are called: a day on which both list the
 * same number of episodes pairs them in order, and a season with the same number and length on both sides pairs by
 * position, as long as no two dates are more than three days apart and no day says otherwise. An episode without
 * either sign, or whose TMDB episode another one claims too, is left out rather than guessed.
 */
export function matchSourceEpisodes(
  source: readonly SourceEpisode[],
  target: readonly OrderedEpisode[],
): Map<string, OrderedEpisode> {
  const sources = [...source].sort((a, b) => a.season - b.season || a.number - b.number);
  const targets = [...target].sort(
    (a, b) => a.seasonNumber - b.seasonNumber || a.number - b.number,
  );
  const byDay = pairByDay(sources, targets);
  const pairs = new Map([...byDay, ...pairByPosition(sources, targets, byDay)]);
  const claims = new Map<number, number>();
  for (const { tmdbId } of pairs.values()) claims.set(tmdbId, (claims.get(tmdbId) ?? 0) + 1);
  return new Map([...pairs].filter(([, { tmdbId }]) => claims.get(tmdbId) === 1));
}
