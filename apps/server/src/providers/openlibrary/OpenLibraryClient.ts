import type { FetchFn } from '../../http/FetchFn.js';
import { HttpError } from '../../http/HttpError.js';
import type { OpenLibraryEditionRecord } from './OpenLibraryEditionRecord.js';
import type { OpenLibraryWork } from './OpenLibraryWork.js';
import type { OpenLibraryWorkRecord } from './OpenLibraryWorkRecord.js';

const BASE_URL = 'https://openlibrary.org';
const COVERS_URL = 'https://covers.openlibrary.org';
const COVER_LOCATION = /^\/b\/id\/(\d+)\.json$/;
const USER_AGENT = 'metrack (+https://github.com/christt105/metrack)';
const SEARCH_FIELDS = [
  'key',
  'title',
  'author_name',
  'first_publish_year',
  'cover_i',
  'number_of_pages_median',
  'subject',
  'editions',
  'editions.key',
  'editions.title',
  'editions.subtitle',
  'editions.cover_i',
  'editions.language',
  'editions.publisher',
  'editions.isbn',
].join(',');

/**
 * Open Library catalogue. It needs no key. Every work found comes with the edition that best matches
 * `language` (an ISO 639-1 code such as `es`), which carries the translated title and cover.
 */
export class OpenLibraryClient {
  constructor(
    private readonly fetchFn: FetchFn,
    readonly language: string,
  ) {}

  /** Works matching `query`, optionally first published in `year`. */
  search(query: string, year: number | null): Promise<OpenLibraryWork[]> {
    return this.find(year === null ? query : `${query} first_publish_year:${year}`, 20);
  }

  /** The work with id `workId` (such as `OL8479867W`), or null when there is none. */
  async work(workId: string): Promise<OpenLibraryWork | null> {
    const [work] = await this.find(`key:/works/${workId}`, 1);
    return work ?? null;
  }

  /** The parts of the work record the search does not return, such as the description. */
  workRecord(workId: string): Promise<OpenLibraryWorkRecord> {
    return this.get<OpenLibraryWorkRecord>(new URL(`/works/${workId}.json`, BASE_URL));
  }

  /** Up to 100 editions of the work, with their cover ids and languages. */
  async editions(workId: string): Promise<OpenLibraryEditionRecord[]> {
    const url = new URL(`/works/${workId}/editions.json`, BASE_URL);
    url.searchParams.set('limit', '100');
    return (await this.get<{ entries?: OpenLibraryEditionRecord[] }>(url)).entries ?? [];
  }

  /**
   * The id of the cover of the book with the given ISBN, or null when there is none or the lookup
   * fails. The covers service answers a redirect to the cover record when it has one.
   */
  async coverIdForIsbn(isbn: string): Promise<number | null> {
    const normalised = isbn.replace(/[\s-]/g, '').toUpperCase();
    if (!/^(\d{9}[\dX]|\d{13})$/.test(normalised)) return null;
    try {
      const response = await this.fetchFn(new URL(`/b/isbn/${normalised}.json`, COVERS_URL), {
        headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
        redirect: 'manual',
      });
      if (response.status < 300 || response.status > 399) return null;
      const location = response.headers.get('location');
      if (location === null) return null;
      const target = new URL(location, COVERS_URL);
      if (target.origin !== COVERS_URL) return null;
      const id = COVER_LOCATION.exec(target.pathname)?.[1];
      return id === undefined || Number(id) <= 0 ? null : Number(id);
    } catch {
      return null;
    }
  }

  private async find(q: string, limit: number): Promise<OpenLibraryWork[]> {
    const url = new URL('/search.json', BASE_URL);
    url.searchParams.set('q', q);
    url.searchParams.set('lang', this.language);
    url.searchParams.set('limit', String(limit));
    url.searchParams.set('fields', SEARCH_FIELDS);
    return (await this.get<{ docs?: OpenLibraryWork[] }>(url)).docs ?? [];
  }

  private async get<T>(url: URL): Promise<T> {
    const response = await this.fetchFn(url, {
      headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
    });
    if (!response.ok) {
      throw new HttpError(
        `Request failed (${response.status}) for ${url.pathname}`,
        response.status,
      );
    }
    return (await response.json()) as T;
  }
}
