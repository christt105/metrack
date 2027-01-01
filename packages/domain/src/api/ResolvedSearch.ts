import type { SearchScope } from './SearchScope.js';

/** A shared link that can only be turned into a search. */
export interface ResolvedSearch {
  search: { type: SearchScope; q: string; year: number | null };
}
