import { MalFormatError, readMalEntries, type MalExport, type MalFields } from '@metrack/domain';

function fieldsOf(element: Element): MalFields {
  return Object.fromEntries(
    [...element.children].map((child) => [child.tagName, (child.textContent ?? '').trim()]),
  );
}

/**
 * Reads the XML of a MyAnimeList export. A document type or an entity declaration, which no export has, is refused
 * before parsing. Throws `MalFormatError` when it is not an anime list; see `readMalEntries` for `latest`.
 */
export function parseMalExport(xml: string, latest: string): MalExport {
  if (/<!(?:DOCTYPE|ENTITY)/i.test(xml)) throw new MalFormatError('unsafe');
  const document = new DOMParser().parseFromString(xml, 'text/xml');
  const root = document.documentElement;
  if (root?.tagName !== 'myanimelist' || document.querySelector('parsererror')) {
    throw new MalFormatError('not_mal');
  }
  const children = [...root.children];
  const anime = children.filter(({ tagName }) => tagName === 'anime');
  if (anime.length === 0 && children.some(({ tagName }) => tagName === 'manga')) {
    throw new MalFormatError('manga');
  }
  return readMalEntries(anime.map(fieldsOf), latest);
}
