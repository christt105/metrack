import type { ImageCandidate, ImageKind, MediaType, Videogame } from '@metrack/domain';
import { normalizedGameName } from '../providers/steamgriddb/normalizedGameName.js';
import type { SteamGridDbClient } from '../providers/steamgriddb/SteamGridDbClient.js';
import type { ImageProvider } from './ImageProvider.js';
import type { ImageSubject } from './ImageSubject.js';

/**
 * Community covers and banners from SteamGridDB. A game without a SteamGridDB id (a DLC, or a game that is not on
 * Steam) is looked up by its Steam app id, else by a SteamGridDB game with the same name.
 */
export class SteamGridDbImageProvider implements ImageProvider {
  readonly name = 'steamgriddb';

  constructor(private readonly client: SteamGridDbClient) {}

  supports(type: MediaType): boolean {
    return type === 'videogame';
  }

  async candidates(subject: ImageSubject, kind: ImageKind): Promise<ImageCandidate[]> {
    if (subject.type !== 'videogame') return [];
    const gameId = await this.gameId(subject.entity);
    if (gameId === null) return [];
    const images = await this.client.images(gameId, kind === 'cover' ? 'poster' : 'backdrop');
    return images.map((image) => ({
      provider: this.name,
      url: image.url,
      thumbUrl: image.thumb,
      width: image.width,
      height: image.height,
      score: image.score,
      language: null,
    }));
  }

  owns(url: string): boolean {
    try {
      const parsed = new URL(url);
      return (
        parsed.protocol === 'https:' &&
        (parsed.hostname === 'steamgriddb.com' || parsed.hostname.endsWith('.steamgriddb.com'))
      );
    } catch {
      return false;
    }
  }

  private async gameId(game: Videogame): Promise<number | null> {
    if (game.steamGridDbId !== null) return game.steamGridDbId;
    if (game.steamAppId !== null) {
      const byApp = await this.client.gameIdForSteamApp(game.steamAppId).catch(() => null);
      if (byApp !== null) return byApp;
    }
    const name = normalizedGameName(game.title);
    if (name === '') return null;
    const found = await this.client.search(game.title);
    return found.find((candidate) => normalizedGameName(candidate.name) === name)?.id ?? null;
  }
}
