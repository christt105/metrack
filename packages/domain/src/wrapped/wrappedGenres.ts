import { finishedIn } from './finishedIn.js';
import { genreKey } from './genreKey.js';
import type { WrappedFacts } from './WrappedFacts.js';
import type { WrappedGenre } from './WrappedGenre.js';
import { WRAPPED_LIMITS } from './WRAPPED_LIMITS.js';
import type { WrappedPeriod } from './WrappedPeriod.js';

/** The most common genres of the period, counted by title: each movie viewing and each finished season pass counts once per genre group. */
export function wrappedGenres(facts: WrappedFacts, period: WrappedPeriod): WrappedGenre[] {
  const titles = [
    ...finishedIn(facts.movies, period).map((pass) => pass.source.genres),
    ...finishedIn(facts.seasons, period).map(
      (pass) => facts.seriesById.get(pass.source.seriesId)?.genres ?? [],
    ),
  ];
  const groups = new Map<string, { count: number; names: Map<string, number> }>();
  for (const genres of titles) {
    const seen = new Set<string>();
    for (const raw of genres) {
      const name = raw.trim();
      if (name === '') continue;
      const key = genreKey(name);
      const group = groups.get(key) ?? { count: 0, names: new Map<string, number>() };
      groups.set(key, group);
      group.names.set(name, (group.names.get(name) ?? 0) + 1);
      if (seen.has(key)) continue;
      seen.add(key);
      group.count += 1;
    }
  }
  return [...groups]
    .map(([key, group]) => ({
      key,
      name: [...group.names].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]![0],
      count: group.count,
    }))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key))
    .slice(0, WRAPPED_LIMITS.topEntries);
}
