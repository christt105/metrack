import type { ShareLink } from './ShareLink.js';
import { firstUrl } from './firstUrl.js';

type PathReader = (segments: string[]) => ShareLink | null;

const LOCALE = /^[a-z]{2}(-[a-z]{2})?$/i;
const SLUG = /^[a-z0-9-]{1,200}$/;

const tmdb: PathReader = ([kind, page = '']) => {
  const id = /^(\d{1,10})(-.*)?$/.exec(page)?.[1];
  if (!id || (kind !== 'movie' && kind !== 'tv')) return null;
  return { provider: 'tmdb', type: kind === 'tv' ? 'series' : 'movie', id };
};

const imdb: PathReader = (segments) => {
  const [kind, id = ''] = LOCALE.test(segments[0] ?? '') ? segments.slice(1) : segments;
  return kind === 'title' && /^tt\d{7,10}$/.test(id) ? { provider: 'imdb', type: null, id } : null;
};

const steam: PathReader = ([kind, id = '']) =>
  kind === 'app' && /^\d{1,10}$/.test(id) ? { provider: 'steam', type: 'videogame', id } : null;

const letterboxd: PathReader = ([kind, id = '']) =>
  kind === 'film' && SLUG.test(id) ? { provider: 'letterboxd', type: 'movie', id } : null;

const igdb: PathReader = ([kind, id = '']) =>
  kind === 'games' && SLUG.test(id) ? { provider: 'igdb', type: 'videogame', id } : null;

const openLibrary: PathReader = ([kind, id = '']) =>
  kind === 'works' && /^OL\d{1,12}W$/.test(id)
    ? { provider: 'openlibrary', type: 'book', id }
    : null;

const READERS = new Map<string, PathReader>([
  ['themoviedb.org', tmdb],
  ['www.themoviedb.org', tmdb],
  ['imdb.com', imdb],
  ['www.imdb.com', imdb],
  ['m.imdb.com', imdb],
  ['store.steampowered.com', steam],
  ['letterboxd.com', letterboxd],
  ['www.letterboxd.com', letterboxd],
  ['igdb.com', igdb],
  ['www.igdb.com', igdb],
  ['openlibrary.org', openLibrary],
  ['www.openlibrary.org', openLibrary],
]);

/** The title page the first web address of a text points to, or null when it is not one metrack knows. */
export function parseShareLink(text: string): ShareLink | null {
  const address = firstUrl(text);
  if (!address) return null;
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return null;
  }
  const read = READERS.get(url.hostname);
  return read ? read(url.pathname.split('/').filter(Boolean)) : null;
}
