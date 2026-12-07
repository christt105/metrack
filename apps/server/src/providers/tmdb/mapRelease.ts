import type { TmdbReleaseResponse } from './TmdbReleaseResponse.js';

const REGION = 'ES';
const LIMITED_THEATRICAL = 2;
const THEATRICAL = 3;

/** Only `flatrate` counts: `buy` and `rent` mean the title is not included in a subscription. */
export function hasFlatrateInSpain(response: TmdbReleaseResponse): boolean {
  return (response['watch/providers']?.results?.[REGION]?.flatrate ?? []).length > 0;
}

function theatricalDates(response: TmdbReleaseResponse, region: string | null): string[] {
  return (response.release_dates?.results ?? [])
    .filter((r) => region === null || r.iso_3166_1 === region)
    .flatMap((r) => r.release_dates)
    .filter((d) => d.type === THEATRICAL || d.type === LIMITED_THEATRICAL)
    .map((d) => d.release_date.slice(0, 10))
    .filter((date) => date !== '')
    .sort();
}

/** Earliest premiere or limited release in any country; null while TMDB lists none. */
export function movieOfficialDate(response: TmdbReleaseResponse): string | null {
  return theatricalDates(response, null)[0] ?? null;
}

/** Earliest premiere or limited release in Spain; null while TMDB lists none. */
export function movieSpainDate(response: TmdbReleaseResponse): string | null {
  return theatricalDates(response, REGION)[0] ?? null;
}

/** The Spanish date, else the official one, else the worldwide release date, which may be a placeholder. */
export function movieReleaseDate(response: TmdbReleaseResponse): string | null {
  return (
    movieSpainDate(response) ??
    movieOfficialDate(response) ??
    (response.release_date ? response.release_date : null)
  );
}
