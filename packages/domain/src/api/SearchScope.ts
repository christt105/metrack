import { SEARCHABLE_TYPES, type SearchableType } from './SearchableType.js';

/** What `GET /api/search` looks through: one entity type, or `all` for the movies and series of one TMDB query. */
export const SEARCH_SCOPES = ['all', ...SEARCHABLE_TYPES] as const;

export type SearchScope = 'all' | SearchableType;
