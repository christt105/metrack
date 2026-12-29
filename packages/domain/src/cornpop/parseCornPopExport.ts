import type { ImportRef } from '../import/ImportRef.js';
import type { SourceWatch } from '../import/SourceWatch.js';
import type { CornPopExport } from './CornPopExport.js';
import { CornPopFormatError } from './CornPopFormatError.js';
import type { CornPopMovie } from './CornPopMovie.js';
import type { CornPopShow } from './CornPopShow.js';

type Fields = Record<string, unknown>;

function invalid(path: string): CornPopFormatError {
  return new CornPopFormatError('invalid', path);
}

function fieldsOf(value: unknown, path: string): Fields {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw invalid(path);
  return value as Fields;
}

function listOf(value: unknown, path: string): unknown[] {
  if (!Array.isArray(value)) throw invalid(path);
  return value;
}

function textOf(value: unknown, path: string): string {
  if (typeof value !== 'string' || value.trim() === '') throw invalid(path);
  return value.trim();
}

function flagOf(value: unknown, path: string): boolean {
  if (value === undefined || value === null) return false;
  if (typeof value !== 'boolean') throw invalid(path);
  return value;
}

function dayOf(value: unknown, path: string, latest: string): string {
  if (typeof value !== 'string') throw invalid(path);
  const day = /^(\d{4}-\d{2}-\d{2})(?:T[\d:.]+(?:Z|[+-]\d{2}:?\d{2})?)?$/.exec(value)?.[1];
  const time = day === undefined ? NaN : Date.parse(`${day}T00:00:00Z`);
  if (day === undefined || Number.isNaN(time)) throw invalid(path);
  if (new Date(time).toISOString().slice(0, 10) !== day || day > latest) throw invalid(path);
  return day;
}

function optionalDayOf(value: unknown, path: string, latest: string): string | null {
  return value === undefined || value === null ? null : dayOf(value, path, latest);
}

function refOf(value: unknown, path: string): ImportRef | null {
  const ref = textOf(value, path);
  const imdb = /^(show|movie)_imdb_(?:tt)?(\d{1,10})$/.exec(ref);
  if (imdb) {
    return {
      kind: imdb[1] === 'show' ? 'series' : 'movie',
      source: 'imdb',
      id: `tt${(imdb[2] as string).padStart(7, '0')}`,
    };
  }
  const tvmaze = /^show_tvmaze_([1-9]\d{0,8})$/.exec(ref);
  return tvmaze ? { kind: 'series', source: 'tvmaze', id: tvmaze[1] as string } : null;
}

function watchesOf(value: unknown, path: string, latest: string): SourceWatch[] {
  if (value === undefined || value === null) return [];
  return Object.entries(fieldsOf(value, path)).map(([key, raw]) => {
    const position = /^s(\d{1,5})e(\d{1,5})$/.exec(key);
    if (!position) throw invalid(`${path}.${key}`);
    const watch = fieldsOf(raw, `${path}.${key}`);
    return {
      season: Number(position[1]),
      number: Number(position[2]),
      watchedOn: optionalDayOf(watch.watchedAt, `${path}.${key}.watchedAt`, latest),
    };
  });
}

function showOf(value: unknown, path: string, latest: string): CornPopShow {
  const show = fieldsOf(value, path);
  const total = show.totalEpisodes;
  return {
    title: textOf(show.title, `${path}.title`),
    ref: refOf(show.ref, `${path}.ref`),
    favorite: flagOf(show.favorite, `${path}.favorite`),
    totalEpisodes: typeof total === 'number' && Number.isInteger(total) && total > 0 ? total : null,
    watched: watchesOf(show.watched, `${path}.watched`, latest),
  };
}

function movieOf(value: unknown, path: string, latest: string): CornPopMovie {
  const movie = fieldsOf(value, path);
  const watchedOn = optionalDayOf(movie.watchedAt, `${path}.watchedAt`, latest);
  const year = /^\d{4}/.exec(String(movie.year ?? ''))?.[0];
  return {
    title: textOf(movie.title, `${path}.title`),
    year: year === undefined ? null : Number(year),
    ref: refOf(movie.ref, `${path}.ref`),
    favorite: flagOf(movie.favorite, `${path}.favorite`),
    watched: watchedOn !== null || movie.status === 'completed',
    watchedOn,
  };
}

/**
 * Reads the text of a CornPop export. Throws `CornPopFormatError` when it is not one, when its `schemaVersion` is not
 * 1, or when a field metrack needs is missing or malformed. Days are taken as written, in the zone CornPop wrote
 * them; none may be after `latest`, a `YYYY-MM-DD` day.
 */
export function parseCornPopExport(text: string, latest: string): CornPopExport {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new CornPopFormatError('not_json');
  }
  if (typeof raw !== 'object' || raw === null || (raw as Fields).app !== 'CornPop') {
    throw new CornPopFormatError('not_cornpop');
  }
  const file = raw as Fields;
  if (file.schemaVersion !== 1) throw new CornPopFormatError('unsupported_version');
  return {
    exportedOn: dayOf(file.exportedAt, 'exportedAt', latest),
    shows: listOf(file.shows, 'shows').map((s, i) => showOf(s, `shows[${i}]`, latest)),
    movies: listOf(file.movies, 'movies').map((m, i) => movieOf(m, `movies[${i}]`, latest)),
  };
}
