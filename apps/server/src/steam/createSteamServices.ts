import type { GameArtworkBackfill } from '../backfill/GameArtworkBackfill.js';
import type { IgdbClient } from '../providers/igdb/IgdbClient.js';
import { SteamClient } from '../providers/steam/SteamClient.js';
import type { FetchFn } from '../http/FetchFn.js';
import type { Logger } from '../notify/Logger.js';
import type { ContentVersions } from '../site/ContentVersions.js';
import type { SteamLibraryRepository } from '../storage/repositories/SteamLibraryRepository.js';
import type { UserScope } from '../users/UserScope.js';
import type { UserSettingsRepository } from '../storage/repositories/UserSettingsRepository.js';
import type { VideogameRepository } from '../storage/repositories/VideogameRepository.js';
import { SteamAchievementsService } from './SteamAchievementsService.js';
import { SteamAchievementsBacklog } from './SteamAchievementsBacklog.js';
import { SteamLibraryRefresh } from './SteamLibraryRefresh.js';
import type { SteamGameAdder } from './SteamGameAdder.js';
import { SteamIdResolver } from './SteamIdResolver.js';
import { SteamImportService } from './SteamImportService.js';
import type { SteamServices } from './SteamServices.js';

/** Steam is configured with `STEAM_API_KEY`; importing games also needs IGDB, which matches and adds them. */
export function createSteamServices(
  apiKey: string | undefined,
  fetchFn: FetchFn,
  games: VideogameRepository,
  settings: UserSettingsRepository,
  library: SteamLibraryRepository,
  scope: UserScope,
  versions: ContentVersions,
  logger: Logger,
  igdb: { client: IgdbClient; adder: SteamGameAdder; artwork: GameArtworkBackfill } | undefined,
): SteamServices {
  const client = apiKey ? new SteamClient(fetchFn, apiKey) : null;
  const achievements = client && new SteamAchievementsService(client, games, settings);
  return {
    ids: new SteamIdResolver(client),
    ...(client && achievements
      ? {
          achievements,
          backlog: new SteamAchievementsBacklog(library, achievements, scope, versions, logger),
          refresh: new SteamLibraryRefresh(
            client,
            games,
            settings,
            library,
            scope,
            versions,
            logger,
          ),
        }
      : {}),
    ...(client && igdb
      ? {
          importer: new SteamImportService(
            client,
            igdb.client,
            games,
            igdb.adder,
            settings,
            igdb.artwork,
            library,
          ),
        }
      : {}),
  };
}
