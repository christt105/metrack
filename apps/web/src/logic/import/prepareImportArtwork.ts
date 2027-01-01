import {
  IMPORT_ARTWORK_BOOKS,
  type ImportArtworkResponse,
  type ImportArtworkRequest,
} from '@metrack/domain';
import type { ImportTally } from './ImportTally';

/**
 * Asks, a few per request, for the covers of the books and the artwork of the games an import wrote. It stops when a
 * request finishes nothing; what is left stays linked and the server goes on with the games later.
 */
export async function prepareImportArtwork(
  written: Pick<ImportTally, 'games' | 'books'>,
  send: (request: ImportArtworkRequest) => Promise<ImportArtworkResponse>,
  onProgress: (left: number) => void = () => {},
): Promise<void> {
  const books = written.books ?? [];
  for (let start = 0; start < books.length; start += IMPORT_ARTWORK_BOOKS) {
    onProgress(books.length - start);
    await send({ books: books.slice(start, start + IMPORT_ARTWORK_BOOKS) });
  }
  if (!written.games) return;
  for (;;) {
    const { processed, games } = await send({ books: [] });
    if (games === 0 || processed === 0) return;
    onProgress(games);
  }
}
