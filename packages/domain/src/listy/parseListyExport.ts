import type { ListyExport } from './ListyExport.js';
import { ListyFormatError } from './ListyFormatError.js';
import type { ListySeason } from './ListySeason.js';
import type { ListyTitle } from './ListyTitle.js';
import { readListyDay } from './readListyDay.js';

type Fields = Record<string, unknown>;

const SEASON_KEY = /^SEASON_(TITLE|EPISODES|EPISODES_COMPLETION|COMPLETED_AT|YEAR)([1-9]\d{0,3})$/;

function invalid(path: string): ListyFormatError {
  return new ListyFormatError('invalid', path);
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

function titleOf(
  item: Fields,
  path: string,
  kind: 'movie' | 'tv',
  day: (value: unknown) => string | null,
): ListyTitle {
  if (item.marked !== undefined && typeof item.marked !== 'boolean') {
    throw invalid(`${path}.marked`);
  }
  const url = typeof item.url === 'string' ? item.url : '';
  const id = new RegExp(`themoviedb\\.org/${kind}/([1-9]\\d{0,8})(?!\\d)`).exec(url)?.[1];
  return {
    title: textOf(item.title, `${path}.title`),
    tmdbId: id === undefined ? null : Number(id),
    marked: item.marked === true,
    doneOn: day(item.dateDone),
    updatedOn: day(item.dateUpdated),
  };
}

function seasonsOf(
  value: unknown,
  path: string,
  day: (value: unknown) => string | null,
): ListySeason[] {
  const seasons = new Map<number, ListySeason>();
  for (const [index, raw] of listOf(value ?? [], path).entries()) {
    const attribute = fieldsOf(raw, `${path}[${index}]`);
    const key = SEASON_KEY.exec(textOf(attribute.key, `${path}[${index}].key`));
    if (!key) continue;
    const position = Number(key[2]);
    const season = seasons.get(position) ?? {
      position,
      title: null,
      watched: null,
      completedOn: null,
    };
    seasons.set(position, season);
    const text = String(attribute.value ?? '');
    if (key[1] === 'TITLE') season.title = text.trim() || null;
    if (key[1] === 'COMPLETED_AT') season.completedOn = day(text);
    if (key[1] === 'EPISODES_COMPLETION') {
      if (!/^[01]*$/.test(text)) throw invalid(`${path}[${index}].value`);
      season.watched = [...text].map((flag) => flag === '1');
    }
  }
  return [...seasons.values()].sort((a, b) => a.position - b.position);
}

/**
 * Reads the text of a `.listy` file: movies and series, with every other list only counted. Throws `ListyFormatError`
 * when it is not a Listy export or a field metrack needs is malformed. A date that is missing or not a possible one,
 * or after `latest`, is no date.
 */
export function parseListyExport(text: string, latest: string): ListyExport {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ListyFormatError('not_json');
  }
  const file = raw as Fields | null;
  if (typeof file?.engine_version !== 'number' || !Array.isArray(file.lists)) {
    throw new ListyFormatError('not_listy');
  }
  const locale = typeof file.appLocale === 'string' ? file.appLocale : '';
  const day = (value: unknown): string | null => readListyDay(value, locale, latest);
  const result: ListyExport = { movies: [], series: [], unsupportedLists: 0 };
  for (const [index, rawList] of file.lists.entries()) {
    const list = fieldsOf(rawList, `lists[${index}]`);
    const type = textOf(list.type, `lists[${index}].type`);
    if (type !== 'Movies' && type !== 'TV Shows') {
      result.unsupportedLists += 1;
      continue;
    }
    const items = listOf(list.items, `lists[${index}].items`);
    for (const [position, rawItem] of items.entries()) {
      const path = `lists[${index}].items[${position}]`;
      const item = fieldsOf(rawItem, path);
      if (type === 'Movies') {
        result.movies.push(titleOf(item, path, 'movie', day));
      } else {
        result.series.push({
          ...titleOf(item, path, 'tv', day),
          seasons: seasonsOf(item.attributes, `${path}.attributes`, day),
        });
      }
    }
  }
  return result;
}
