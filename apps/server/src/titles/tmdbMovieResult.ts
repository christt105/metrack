import type { SearchResult } from '@metrack/domain';
import type { TmdbTitleResponse } from '../providers/tmdb/TmdbTitleResponse.js';
import { clean, emptyToNull } from '../providers/tmdb/mapTitle.js';
import { TMDB_POSTER_PREVIEW, yearFrom } from './tmdbPreview.js';

export function tmdbMovieResult(r: TmdbTitleResponse, existingId: number | null): SearchResult {
  return {
    type: 'movie',
    provider: 'tmdb',
    externalId: String(r.id),
    title: r.title ?? '',
    originalTitle: emptyToNull(r.original_title),
    year: yearFrom(r.release_date),
    overview: clean(r.overview),
    posterUrl: r.poster_path ? `${TMDB_POSTER_PREVIEW}${r.poster_path}` : null,
    existingId,
  };
}
