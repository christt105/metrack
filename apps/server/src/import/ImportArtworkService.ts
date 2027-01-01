import type { ImportArtworkResponse } from '@metrack/domain';
import type { GameArtworkBackfill } from '../backfill/GameArtworkBackfill.js';
import type { ImageStore } from '../images/ImageStore.js';
import type { Logger } from '../notify/Logger.js';
import type { BookRepository } from '../storage/repositories/BookRepository.js';

const OPEN_LIBRARY_COVERS = 'https://covers.openlibrary.org/';

/**
 * Copies the artwork an import left linked: the covers of the given books, or else as many of the user's games as fit
 * in one request. A book cover that cannot be copied stays linked, which is how it is shown until then.
 */
export class ImportArtworkService {
  constructor(
    private readonly books: BookRepository,
    private readonly images: ImageStore,
    private readonly games: GameArtworkBackfill | undefined,
    private readonly logger: Logger,
  ) {}

  async prepare(userId: number, books: readonly number[]): Promise<ImportArtworkResponse> {
    let processed = 0;
    for (const id of books) {
      await this.copyCover(id);
      processed += 1;
    }
    if (books.length === 0 && this.games) processed = await this.games.runBatch({ userId });
    return { processed, games: (await this.games?.remaining(userId)) ?? 0 };
  }

  private async copyCover(id: number): Promise<void> {
    const cover = (await this.books.get(id))?.cover;
    if (!cover?.startsWith(OPEN_LIBRARY_COVERS)) return;
    try {
      const copy = await this.images.reference(cover);
      if (copy !== cover)
        await this.books.updateCatalog(id, { cover: copy }, { expected: { cover } });
    } catch (error) {
      this.logger.error(`Copying the cover of imported book ${id} failed: ${String(error)}`);
    }
  }
}
