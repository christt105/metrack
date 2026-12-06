import { finishedIn } from './finishedIn.js';
import type { WrappedBooks } from './WrappedBooks.js';
import type { WrappedFacts } from './WrappedFacts.js';
import type { WrappedPeriod } from './WrappedPeriod.js';

/** The books finished in a period. */
export function bookCard(facts: WrappedFacts, period: WrappedPeriod): WrappedBooks {
  const passes = finishedIn(facts.books, period);
  const paged = passes.filter(
    (pass) => pass.source.pageCount !== null && pass.source.pageCount > 0,
  );
  return {
    count: passes.length,
    pages: paged.reduce((sum, pass) => sum + pass.source.pageCount!, 0),
    missingPages: passes.length - paged.length,
    items: passes.map((pass) => ({ item: pass.item, date: pass.finishedAt })),
  };
}
