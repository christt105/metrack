import type { AvatarCandidate, AvatarTitleType } from '@metrack/domain';
import type { IgdbClient } from '../providers/igdb/IgdbClient.js';
import { igdbImageUrl } from '../providers/igdb/igdbImageUrl.js';
import type { AvatarProvider } from './AvatarProvider.js';
import type { AvatarSubject } from './AvatarSubject.js';

/** The characters of a game that IGDB has a portrait of. */
export class IgdbAvatarProvider implements AvatarProvider {
  readonly name = 'igdb';

  constructor(private readonly client: IgdbClient) {}

  supports(type: AvatarTitleType): boolean {
    return type === 'videogame';
  }

  async candidates(subject: AvatarSubject): Promise<AvatarCandidate[]> {
    const characters = await this.client.characters(subject.externalId);
    return characters.flatMap((character) => {
      const url = igdbImageUrl(character.mug_shot?.url, '720p');
      const thumbUrl = igdbImageUrl(character.mug_shot?.url, 'cover_big');
      if (!url || !thumbUrl) return [];
      return [{ provider: this.name, name: character.name ?? null, url, thumbUrl }];
    });
  }
}
