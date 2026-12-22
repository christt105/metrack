import type { SearchResult } from '@metrack/domain';
import type { TmdbTitleResponse } from '../providers/tmdb/TmdbTitleResponse.js';
import { clean, emptyToNull } from '../providers/tmdb/mapTitle.js';
import { TMDB_POSTER_PREVIEW, yearFrom } from './tmdbPreview.js';

export function tmdbSeriesResult(r: TmdbTitleResponse, existingId: number | null): SearchResult {
  return {
    type: 'series',
    provider: 'tmdb',
    externalId: String(r.id),
    title: r.name ?? '',
    originalTitle: emptyToNull(r.original_name),
    year: yearFrom(r.first_air_date),
    overview: clean(r.overview),
    posterUrl: r.poster_path ? `${TMDB_POSTER_PREVIEW}${r.poster_path}` : null,
    existingId,
  };
}
