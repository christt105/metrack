import type { ImageCandidate, ImageKind, MediaType } from '@metrack/domain';
import type { IgdbClient } from '../providers/igdb/IgdbClient.js';
import type { IgdbImage } from '../providers/igdb/IgdbImage.js';
import { igdbImageUrl } from '../providers/igdb/igdbImageUrl.js';
import type { ImageProvider } from './ImageProvider.js';
import type { ImageSubject } from './ImageSubject.js';

const IGDB_IMAGE_HOST = 'images.igdb.com';

/** Offers the IGDB cover of a game with an IGDB id as its cover, and its key art and screenshots as banners. */
export class IgdbImageProvider implements ImageProvider {
  readonly name = 'igdb';

  constructor(private readonly client: IgdbClient) {}

  supports(type: MediaType): boolean {
    return type === 'videogame';
  }

  async candidates(subject: ImageSubject, kind: ImageKind): Promise<ImageCandidate[]> {
    if (subject.type !== 'videogame' || subject.entity.igdbId === null) return [];
    const game = await this.client.images(subject.entity.igdbId);
    if (!game) return [];
    if (kind === 'cover') return this.offer(game.cover ? [game.cover] : [], 'cover_big');
    return this.offer([...(game.artworks ?? []), ...(game.screenshots ?? [])], 'screenshot_med');
  }

  owns(url: string): boolean {
    try {
      const parsed = new URL(url);
      return parsed.protocol === 'https:' && parsed.hostname === IGDB_IMAGE_HOST;
    } catch {
      return false;
    }
  }

  private offer(images: IgdbImage[], thumbSize: string): ImageCandidate[] {
    return images.flatMap((image) => {
      const url = igdbImageUrl(image.url, '1080p');
      const thumbUrl = igdbImageUrl(image.url, thumbSize);
      if (!url || !thumbUrl) return [];
      return [
        {
          provider: this.name,
          url,
          thumbUrl,
          width: image.width ?? null,
          height: image.height ?? null,
          score: null,
          language: null,
        },
      ];
    });
  }
}
