import type { AvatarCandidate, AvatarTitleType, Videogame } from '@metrack/domain';
import type { IgdbClient } from '../providers/igdb/IgdbClient.js';
import { findSteamGridDbGameId } from '../providers/steamgriddb/findSteamGridDbGameId.js';
import type { SteamGridDbClient } from '../providers/steamgriddb/SteamGridDbClient.js';
import type { VideogameRepository } from '../storage/repositories/VideogameRepository.js';
import type { AvatarProvider } from './AvatarProvider.js';
import type { AvatarSubject } from './AvatarSubject.js';

const MIN_ICON_SIDE = 128;
const STEAM_SOURCE = 1;

type GameIdentity = Pick<Videogame, 'steamGridDbId' | 'steamAppId' | 'title'>;

/** The square icons SteamGridDB has for a game. */
export class SteamGridDbAvatarProvider implements AvatarProvider {
  readonly name = 'steamgriddb';

  constructor(
    private readonly client: SteamGridDbClient,
    private readonly videogames: VideogameRepository,
    private readonly igdb: IgdbClient | null,
  ) {}

  supports(type: AvatarTitleType): boolean {
    return type === 'videogame';
  }

  async candidates(subject: AvatarSubject): Promise<AvatarCandidate[]> {
    const game = await this.identity(subject.externalId);
    if (!game) return [];
    const gameId = await findSteamGridDbGameId(this.client, game);
    if (gameId === null) return [];
    const icons = await this.client.icons(gameId);
    return icons
      .filter(
        (icon) =>
          icon.width === icon.height &&
          icon.width >= MIN_ICON_SIDE &&
          !icon.url.toLowerCase().endsWith('.ico'),
      )
      .map((icon) => ({ provider: this.name, name: null, url: icon.url, thumbUrl: icon.thumb }));
  }

  private async identity(igdbId: number): Promise<GameIdentity | null> {
    const held = await this.videogames.findByIgdbId(igdbId);
    if (held) return held;
    const game = await this.igdb?.game(igdbId);
    if (!game?.name) return null;
    const steam = game.external_games?.find((e) => e.external_game_source === STEAM_SOURCE);
    return { steamGridDbId: null, steamAppId: steam?.uid ?? null, title: game.name };
  }
}
