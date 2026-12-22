import type { AvatarCandidate, AvatarTitleType } from '@metrack/domain';
import type { TvdbCharacter } from '../providers/tvdb/TvdbCharacter.js';
import type { TvdbClient } from '../providers/tvdb/TvdbClient.js';
import { TvdbIdResolver } from '../providers/tvdb/TvdbIdResolver.js';
import type { SeriesRepository } from '../storage/repositories/SeriesRepository.js';
import type { AvatarProvider } from './AvatarProvider.js';
import type { AvatarSubject } from './AvatarSubject.js';

/** The characters TheTVDB has a picture of; the picture of the actor is never used. */
export class TvdbAvatarProvider implements AvatarProvider {
  readonly name = 'tvdb';
  private readonly ids: TvdbIdResolver;

  constructor(
    private readonly client: TvdbClient,
    private readonly series: SeriesRepository,
  ) {
    this.ids = new TvdbIdResolver(client);
  }

  supports(type: AvatarTitleType): boolean {
    return type === 'movie' || type === 'series';
  }

  async candidates(subject: AvatarSubject): Promise<AvatarCandidate[]> {
    const characters = await this.characters(subject);
    return characters
      .filter((character) => character.peopleType === 'Actor')
      .sort((a, b) => (a.sort ?? Infinity) - (b.sort ?? Infinity) || 0)
      .flatMap((character) => {
        const url = character.image;
        if (!url) return [];
        return [{ provider: this.name, name: character.name || null, url, thumbUrl: url }];
      });
  }

  private async characters(subject: AvatarSubject): Promise<TvdbCharacter[]> {
    const tmdbId = subject.externalId;
    if (subject.type === 'movie') {
      const movieId = await this.ids.movie({ tmdbId });
      return movieId === null ? [] : this.client.movieCharacters(movieId);
    }
    const [held] = await this.series.findByTmdbIds([tmdbId]);
    const seriesId = await this.ids.series({ tmdbId, tvdbId: held?.tvdbId ?? null });
    return seriesId === null ? [] : this.client.seriesCharacters(seriesId);
  }
}
