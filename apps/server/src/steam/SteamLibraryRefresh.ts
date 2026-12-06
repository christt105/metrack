import type { Videogame } from '@metrack/domain';
import type { Logger } from '../notify/Logger.js';
import type { SteamClient } from '../providers/steam/SteamClient.js';
import type { SteamOwnedGame } from '../providers/steam/SteamOwnedGame.js';
import type { SteamLibraryRepository } from '../storage/repositories/SteamLibraryRepository.js';
import type { SteamLibraryUpdate } from '../storage/repositories/SteamLibraryUpdate.js';
import type { UserSettingsRepository } from '../storage/repositories/UserSettingsRepository.js';
import type { VideogameRepository } from '../storage/repositories/VideogameRepository.js';
import type { UserScope } from '../users/UserScope.js';
import type { SteamAchievementsService } from './SteamAchievementsService.js';
import type { SteamLibraryRefreshOptions } from './SteamLibraryRefreshOptions.js';
import type { SteamLibraryRefreshResult } from './SteamLibraryRefreshResult.js';
import { lastPlayedAt } from './lastPlayedAt.js';

/** How long a user's library waits between refreshes. */
export const STEAM_REFRESH_INTERVAL_MS = 24 * 3_600_000;

/**
 * Once a day per user with a Steam id, asks Steam for the owned games (one request) and, for the games already in
 * that user's library, raises the stored time to Steam's when greater, stores the last played time and records the
 * month's playtime snapshot. It never adds games. Then it checks the achievements of up to `achievements` games
 * played since their last check. The attempt is stamped before Steam is asked, so a failing account is retried the
 * next day and not on every run. It never rejects.
 */
export class SteamLibraryRefresh {
  constructor(
    private readonly steam: SteamClient,
    private readonly games: VideogameRepository,
    private readonly settings: UserSettingsRepository,
    private readonly library: SteamLibraryRepository,
    private readonly achievements: SteamAchievementsService,
    private readonly scope: UserScope,
    private readonly logger: Logger,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async run(options: SteamLibraryRefreshOptions): Promise<SteamLibraryRefreshResult> {
    const result: SteamLibraryRefreshResult = { users: 0, games: 0, achievements: 0 };
    const at = this.now();
    let due: number[];
    try {
      due = await this.library.dueUsers(
        new Date(at.getTime() - STEAM_REFRESH_INTERVAL_MS).toISOString(),
        options.maxUsers,
      );
    } catch (error) {
      this.fail('listing users', error);
      return result;
    }
    for (const userId of due) {
      try {
        const done = await this.refreshUser(userId, at.toISOString(), options.achievements);
        result.users += 1;
        result.games += done.games;
        result.achievements += done.achievements;
      } catch (error) {
        this.fail(`user ${userId}`, error);
      }
    }
    return result;
  }

  private async refreshUser(
    userId: number,
    at: string,
    achievementsCap: number,
  ): Promise<{ games: number; achievements: number }> {
    await this.library.markRefreshed(userId, at);
    const steamId = (await this.settings.get(userId))?.steamId;
    if (!steamId) return { games: 0, achievements: 0 };
    const owned = await this.steam.ownedGames(steamId);
    if (owned.length === 0) return { games: 0, achievements: 0 };
    return this.scope.run(userId, async () => {
      const linked = new Map<string, Videogame>();
      for (const game of await this.games.list()) {
        if (game.steamAppId !== null && !linked.has(game.steamAppId)) {
          linked.set(game.steamAppId, game);
        }
      }
      const updates: SteamLibraryUpdate[] = [];
      const played: Videogame[] = [];
      for (const steamGame of owned) {
        const game = linked.get(String(steamGame.appid));
        if (!game) continue;
        const update = updateFor(game, steamGame);
        updates.push(update);
        const lastPlayed = update.lastPlayedAt ?? game.lastPlayedAt;
        if (
          lastPlayed !== null &&
          (game.achievementsCheckedAt === null || lastPlayed > game.achievementsCheckedAt)
        ) {
          played.push({ ...game, lastPlayedAt: lastPlayed });
        }
      }
      await this.library.apply(userId, updates, at);
      const recent = played
        .sort((a, b) => (b.lastPlayedAt ?? '').localeCompare(a.lastPlayedAt ?? '') || a.id - b.id)
        .slice(0, achievementsCap);
      await this.achievements.refreshGames(steamId, recent);
      return { games: updates.length, achievements: recent.length };
    });
  }

  private fail(what: string, error: unknown): void {
    this.logger.error(
      `steam library refresh failed for ${what}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

function updateFor(game: Videogame, steamGame: SteamOwnedGame): SteamLibraryUpdate {
  const minutes = steamGame.playtime_forever ?? 0;
  const lastPlayed = lastPlayedAt(steamGame);
  return {
    videogameId: game.id,
    minutes,
    lastPlayedAt: lastPlayed,
    entry:
      minutes > (game.timeSpentMinutes ?? 0) ||
      (lastPlayed !== null && lastPlayed !== game.lastPlayedAt),
  };
}
