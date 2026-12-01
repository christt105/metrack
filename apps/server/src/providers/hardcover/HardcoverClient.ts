import type { FetchFn } from '../../http/FetchFn.js';
import type { HardcoverClientOptions } from './HardcoverClientOptions.js';
import type { HardcoverEdition } from './HardcoverEdition.js';
import { normalizeIsbn } from './normalizeIsbn.js';

const ENDPOINT = 'https://api.hardcover.app/v1/graphql';
const USER_AGENT = 'metrack (+https://github.com/christt105/metrack)';
const SIBLING_EDITIONS = 20;

/**
 * Hardcover's GraphQL API. A lookup is one top-level field, which is one request of the quota (5000 a day,
 * 60 a minute); nested selections are free. Any failure (an invalid token, the rate limit, the network) is
 * logged and answers nothing, so the picker never breaks because of Hardcover.
 */
export class HardcoverClient {
  private readonly token: string;

  constructor(
    private readonly fetchFn: FetchFn,
    options: HardcoverClientOptions,
  ) {
    this.token = options.apiKey.trim().replace(/^Bearer\s+/i, '');
  }

  /** The editions that carry the ISBN, each with its book and the images of the book's other editions. */
  async editionsByIsbn(isbn: string): Promise<HardcoverEdition[]> {
    const normalized = normalizeIsbn(isbn);
    if (!normalized) return [];
    const column = normalized.kind === 13 ? 'isbn_13' : 'isbn_10';
    const query = `{ editions(where: {${column}: {_in: ["${normalized.value}"]}}) {
      id language { code2 } image { url width height }
      book { id image { url width height }
        editions(limit: ${SIBLING_EDITIONS}, order_by: {users_count: desc}) {
          id language { code2 } image { url width height }
        }
      }
    } }`;
    try {
      const response = await this.fetchFn(ENDPOINT, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.token}`,
          'User-Agent': USER_AGENT,
        },
        body: JSON.stringify({ query }),
      });
      if (!response.ok) {
        console.warn(`Hardcover answered ${response.status}`);
        return [];
      }
      const body = (await response.json()) as {
        data?: { editions?: HardcoverEdition[] | null } | null;
        errors?: { message?: string }[];
      };
      if (body.errors?.length) {
        console.warn(`Hardcover query failed: ${body.errors[0]?.message ?? 'unknown error'}`);
      }
      return body.data?.editions ?? [];
    } catch (error) {
      console.warn(`Hardcover request failed: ${error instanceof Error ? error.message : error}`);
      return [];
    }
  }
}
