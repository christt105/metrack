import type { MediaStatus } from '../MediaStatus.js';
import type { MalEntry } from './MalEntry.js';
import type { MalExport } from './MalExport.js';
import type { MalExtras } from './MalExtras.js';
import type { MalFields } from './MalFields.js';
import { MalFormatError } from './MalFormatError.js';

const NO_DATE = '0000-00-00';

const STATUSES: Readonly<Record<string, MediaStatus>> = {
  watching: 'in_progress',
  completed: 'completed',
  'on-hold': 'paused',
  dropped: 'dropped',
  'plan to watch': 'planned',
};

function numberOf(fields: MalFields, name: string, path: string, max: number): number {
  const text = fields[name] ?? '';
  const value = /^\d{1,9}$/.test(text) ? Number(text) : NaN;
  if (Number.isNaN(value) || value > max) throw new MalFormatError('invalid', `${path}.${name}`);
  return value;
}

function isWholeDay(text: string, latest: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || text > latest) return false;
  const time = Date.parse(`${text}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === text;
}

function datesOf(
  fields: MalFields,
  extras: MalExtras,
  latest: string,
): Pick<MalEntry, 'startedOn' | 'finishedOn'> {
  const [startedOn = null, finishedOn = null] = ['my_start_date', 'my_finish_date'].map((name) => {
    const text = fields[name] ?? '';
    if (text === '' || text === NO_DATE) return null;
    if (isWholeDay(text, latest)) return text;
    extras.dates += 1;
    return null;
  });
  if (startedOn !== null && finishedOn !== null && startedOn > finishedOn) {
    extras.dates += 1;
    return { startedOn: null, finishedOn };
  }
  return { startedOn, finishedOn };
}

/**
 * Reads the `anime` elements of a MyAnimeList export, given as the text of their fields. Throws `MalFormatError` when
 * one metrack needs is missing or malformed. A date that is not a whole day, is after `latest` (`YYYY-MM-DD`) or
 * starts an entry after its finish is left empty and counted. A title listed twice counts once.
 */
export function readMalEntries(list: readonly MalFields[], latest: string): MalExport {
  const extras: MalExtras = { dates: 0, rewatched: 0, comments: 0, tags: 0 };
  const entries = new Map<number, MalEntry>();
  for (const [index, fields] of list.entries()) {
    const path = `anime[${index}]`;
    const malId = numberOf(fields, 'series_animedb_id', path, 999_999_999);
    if (malId === 0) throw new MalFormatError('invalid', `${path}.series_animedb_id`);
    if (entries.has(malId)) continue;
    const title = fields.series_title ?? '';
    if (title === '') throw new MalFormatError('invalid', `${path}.series_title`);
    const status = STATUSES[(fields.my_status ?? '').toLowerCase()];
    if (status === undefined) throw new MalFormatError('invalid', `${path}.my_status`);
    const total = numberOf(fields, 'series_episodes', path, 100_000);
    const watched = numberOf(fields, 'my_watched_episodes', path, 100_000);
    entries.set(malId, {
      malId,
      title,
      movie: fields.series_type?.toLowerCase() === 'movie',
      total,
      watched: total > 0 ? Math.min(watched, total) : watched,
      status,
      score: numberOf(fields, 'my_score', path, 10),
      ...datesOf(fields, extras, latest),
    });
    const again = [fields.my_times_watched, fields.my_rewatching];
    if (again.some((text) => /^[1-9]\d*$/.test(text ?? ''))) extras.rewatched += 1;
    if (fields.my_comments) extras.comments += 1;
    if (fields.my_tags) extras.tags += 1;
  }
  return { entries: [...entries.values()], extras };
}
