import { finishedIn } from './finishedIn.js';
import type { WrappedCount } from './WrappedCount.js';
import type { WrappedFacts } from './WrappedFacts.js';
import type { WrappedMovies } from './WrappedMovies.js';
import type { WrappedPeriod } from './WrappedPeriod.js';
import type { WrappedRuntimeItem } from './WrappedRuntimeItem.js';

/** The movie card of a period. */
export function movieCard(facts: WrappedFacts, period: WrappedPeriod): WrappedMovies {
  const viewings = finishedIn(facts.movies, period);
  const dated = viewings.map((pass) => ({ item: pass.item, date: pass.finishedAt }));
  const movies = [...new Map(viewings.map((pass) => [pass.source.id, pass])).values()];
  let longest: WrappedRuntimeItem | null = null;
  const directors = new Map<string, number>();
  for (const { source, item } of movies) {
    if (source.runtime !== null && source.runtime > 0 && source.runtime > (longest?.minutes ?? 0)) {
      longest = { item, minutes: source.runtime };
    }
    const director = source.director?.trim();
    if (director) directors.set(director, (directors.get(director) ?? 0) + 1);
  }
  const director: WrappedCount | undefined = [...directors]
    .map(([name, count]) => ({ name, count }))
    .filter((entry) => entry.count >= 2)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))[0];
  return {
    first: dated[0] ?? null,
    last: dated.at(-1) ?? null,
    longest,
    director: director ?? null,
    rewatched: viewings
      .filter((pass) => pass.rewatch)
      .map((pass) => ({ item: pass.item, date: pass.finishedAt })),
  };
}
