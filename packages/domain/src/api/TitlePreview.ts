import type { SearchResult } from './SearchResult.js';

/** What a card needs to show a title that is not in the library yet. */
export type TitlePreview = Pick<
  SearchResult,
  'title' | 'originalTitle' | 'year' | 'overview' | 'posterUrl'
>;
