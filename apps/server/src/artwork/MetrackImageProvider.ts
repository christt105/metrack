import type { ImageCandidate, ImageKind, MediaType } from '@metrack/domain';
import { imageRef } from '../images/imageRef.js';
import type { ImageStore } from '../images/ImageStore.js';
import type { ImageProvider } from './ImageProvider.js';
import type { ImageSubject } from './ImageSubject.js';

/**
 * Offers the stored images other users currently use as the cover or banner of the same title. The
 * candidates are anonymous; choosing one is checked by `ArtworkService`, never by `owns`.
 */
export class MetrackImageProvider implements ImageProvider {
  readonly name = 'metrack';

  constructor(private readonly images: ImageStore) {}

  supports(type: MediaType, kind: ImageKind): boolean {
    return kind === 'cover' || type !== 'book';
  }

  async candidates(
    subject: ImageSubject,
    kind: ImageKind,
    userId: number,
  ): Promise<ImageCandidate[]> {
    const used = await this.images.usedByOthers(subject.type, kind, subject.entity.id, userId);
    return used.map((image) => ({
      provider: this.name,
      url: imageRef(image.hash),
      thumbUrl: imageRef(image.hash),
      width: image.width,
      height: image.height,
      score: null,
      language: null,
    }));
  }

  owns(): boolean {
    return false;
  }
}
