import type { ImageCandidate, ImageKind, MediaType } from '@metrack/domain';
import type { HardcoverClient } from '../providers/hardcover/HardcoverClient.js';
import type { HardcoverImage } from '../providers/hardcover/HardcoverImage.js';
import type { ImageProvider } from './ImageProvider.js';
import type { ImageSubject } from './ImageSubject.js';

const HARDCOVER_IMAGE_HOST = 'assets.hardcover.app';

interface Found {
  image: HardcoverImage | null;
  language: string | null;
}

/**
 * Covers from Hardcover, found by the book's ISBN: the edition with that ISBN first, then the covers of the
 * book's other editions (those in the configured language first), then the book's own cover, which may
 * belong to an edition in another language.
 */
export class HardcoverImageProvider implements ImageProvider {
  readonly name = 'hardcover';

  constructor(
    private readonly client: HardcoverClient,
    private readonly language: string,
  ) {}

  supports(type: MediaType, kind: ImageKind): boolean {
    return type === 'book' && kind === 'cover';
  }

  async candidates(subject: ImageSubject): Promise<ImageCandidate[]> {
    if (subject.type !== 'book' || !subject.entity.isbn) return [];
    const editions = await this.client.editionsByIsbn(subject.entity.isbn);
    const exact: Found[] = [];
    const siblings: Found[] = [];
    const books: Found[] = [];
    for (const edition of editions) {
      exact.push({ image: edition.image, language: edition.language?.code2 ?? null });
      for (const sibling of edition.book?.editions ?? []) {
        siblings.push({ image: sibling.image, language: sibling.language?.code2 ?? null });
      }
      books.push({ image: edition.book?.image ?? null, language: null });
    }
    const own = siblings.filter((found) => found.language === this.language);
    const rest = siblings.filter((found) => found.language !== this.language);
    const seen = new Set<string>();
    const result: ImageCandidate[] = [];
    for (const { image, language } of [...exact, ...own, ...rest, ...books]) {
      if (!image?.url || seen.has(image.url)) continue;
      seen.add(image.url);
      result.push({
        provider: this.name,
        url: image.url,
        thumbUrl: image.url,
        width: image.width ?? null,
        height: image.height ?? null,
        score: null,
        language,
      });
    }
    return result;
  }

  owns(url: string): boolean {
    try {
      const parsed = new URL(url);
      return parsed.protocol === 'https:' && parsed.hostname === HARDCOVER_IMAGE_HOST;
    } catch {
      return false;
    }
  }
}
