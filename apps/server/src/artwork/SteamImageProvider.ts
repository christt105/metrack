import type { ImageCandidate, ImageKind, MediaType } from '@metrack/domain';
import { steamArtwork } from '../providers/igdb/steamArtwork.js';
import type { ImageProvider } from './ImageProvider.js';
import type { ImageSubject } from './ImageSubject.js';

const SIZES = {
  cover: { width: 600, height: 900 },
  banner: { width: 3840, height: 1240 },
} as const;

/** Offers the official Steam library cover and hero of a game with a Steam app id. It needs no key and makes no request. */
export class SteamImageProvider implements ImageProvider {
  readonly name = 'steam';

  supports(type: MediaType): boolean {
    return type === 'videogame';
  }

  async candidates(subject: ImageSubject, kind: ImageKind): Promise<ImageCandidate[]> {
    if (subject.type !== 'videogame' || subject.entity.steamAppId === null) return [];
    const art = steamArtwork(subject.entity.steamAppId);
    const url = kind === 'cover' ? art.cover : art.banner;
    return [
      {
        provider: this.name,
        url,
        thumbUrl: url,
        width: SIZES[kind].width,
        height: SIZES[kind].height,
        score: null,
        language: null,
      },
    ];
  }

  owns(url: string): boolean {
    try {
      const parsed = new URL(url);
      return parsed.protocol === 'https:' && parsed.hostname.endsWith('.steamstatic.com');
    } catch {
      return false;
    }
  }
}
