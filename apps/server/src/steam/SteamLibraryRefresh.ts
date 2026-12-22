import type { Videogame } from '@metrack/domain';
import type { Logger } from '../notify/Logger.js';
import type { ContentVersions } from '../site/ContentVersions.js';
import type { SteamClient } from '../providers/steam/SteamClient.js';
import type { SteamOwnedGame } from '../providers/steam/SteamOwnedGame.js';
import type { SteamLibraryRepository } from '../storage/repositories/SteamLibraryRepository.js';
import type { SteamLibraryUpdate } from '../storage/repositories/SteamLibraryUpdate.js';
import type { UserSettingsRepository } from '../storage/repositories/UserSettingsRepository.js';
import type { VideogameRepository } from '../storage/repositories/VideogameRepository.js';
import type { UserScope } from '../users/UserScope.js';
import type { CatchUpBatch } from '../sync/CatchUpBatch.js';
import { CATCH_UP_LIBRARY_STATEMENTS } from './SteamLibraryRefreshBudget.js';
import type { SteamLibraryRefreshOptions } from './SteamLibraryRefreshOptions.js';
import type { SteamLibraryRefreshResult } from './SteamLibraryRefreshResult.js';
import type { SteamLibraryRefreshStep } from './SteamLibraryRefreshStep.js';
import { lastPlayedAt } from './lastPlayedAt.js';

/** How long a user's library waits between refreshes. */
export const STEAM_REFRESH_INTERVAL_MS = 24 * 3_600_000;

/**
 * Once a day per user with a Steam id, asks Steam for the owned games (one request) and, for the games already in
 * that user's library, raises the stored time to Steam's when greater (adding the rise to the playtime of the day of
 * its last played time), stores the last played time and records the month's playtime snapshot. It never adds games and writes only what differs from what is stored, at most
 * `maxStatements` statements per run, so a large library is finished over several runs: the user stays due until
 * nothing is left to write and is stamped then. A step that wrote something bumps the user's content version. A failing attempt (Steam failed, answered nothing or a write failed)
 * is stamped at once, so it is retried the next day and not on every run. It never rejects.
 */
export class SteamLibraryRefresh {
  constructor(
    private readonly steam: SteamClient,
    private readonly games: VideogameRepository,
    private readonly settings: UserSettingsRepository,
    private readonly library: SteamLibraryRepository,
    private readonly scope: UserScope,
    private readonly versions: ContentVersions,
    private readonly logger: Logger,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async run(options: SteamLibraryRefreshOptions): Promise<SteamLibraryRefreshResult> {
    const result: SteamLibraryRefreshResult = { users: 0, games: 0, more: false };
    const at = this.now();
    let due: number[];
    try {
      due = await this.library.dueUsers(
        new Date(at.getTime() - STEAM_REFRESH_INTERVAL_MS).toISOString(),
        options.maxUsers + 1,
      );
    } catch (error) {
      this.fail('listing users', error);
      return result;
    }
    let statements = options.maxStatements;
    result.more = due.length > options.maxUsers;
    for (const userId of due.slice(0, options.maxUsers)) {
      if (statements <= 0) {
        result.more = true;
        break;
      }
      const step = await this.refreshUser(userId, at.toISOString(), statements);
      if (!step) continue;
      result.users += 1;
      result.games += step.games;
      statements -= step.statements;
      if (!step.complete) result.more = true;
    }
    return result;
  }

  /** Runs one step sized for a connector request and tells whether more users or writes wait. */
  async runCatchUp(): Promise<CatchUpBatch> {
    const result = await this.run({ maxUsers: 1, maxStatements: CATCH_UP_LIBRARY_STATEMENTS });
    return { processed: result.users, more: result.more };
  }

  private async refreshUser(
    userId: number,
    at: string,
    budget: number,
  ): Promise<SteamLibraryRefreshStep | undefined> {
    try {
      const steamId = (await this.settings.get(userId))?.steamId;
      const owned = steamId ? await this.steam.ownedGames(steamId) : [];
      if (owned.length === 0) {
        await this.library.markRefreshed(userId, at);
        return { games: 0, statements: 0, complete: true };
      }
      const step = await this.scope.run(userId, () => this.writeNeeded(userId, owned, at, budget));
      if (step.complete) await this.library.markRefreshed(userId, at);
      return step;
    } catch (error) {
      this.fail(`user ${userId}`, error);
      try {
        await this.library.markRefreshed(userId, at);
      } catch (stampError) {
        this.fail(`stamping user ${userId}`, stampError);
      }
      return undefined;
    }
  }

  private async writeNeeded(
    userId: number,
    owned: readonly SteamOwnedGame[],
    at: string,
    budget: number,
  ): Promise<SteamLibraryRefreshStep> {
    const linked = new Map<string, Videogame>();
    for (const game of await this.games.list()) {
      if (game.steamAppId !== null && !linked.has(game.steamAppId)) {
        linked.set(game.steamAppId, game);
      }
    }
    const stored = await this.library.monthSnapshots(userId, at.slice(0, 7));
    const needed: SteamLibraryUpdate[] = [];
    for (const steamGame of owned) {
      const game = linked.get(String(steamGame.appid));
      if (!game) continue;
      const update = updateFor(game, steamGame, stored.get(game.id));
      if (update.entry || update.snapshot || update.day) needed.push(update);
    }
    const batch: SteamLibraryUpdate[] = [];
    let statements = 0;
    for (const update of needed) {
      const cost = Number(update.entry) + Number(update.snapshot) + Number(update.day);
      if (batch.length > 0 && statements + cost > budget) break;
      batch.push(update);
      statements += cost;
    }
    if (batch.length > 0) {
      await this.library.apply(userId, batch, at);
      await this.versions.bump(userId);
    }
    return { games: batch.length, statements, complete: batch.length === needed.length };
  }

  private fail(what: string, error: unknown): void {
    this.logger.error(
      `steam library refresh failed for ${what}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

function updateFor(
  game: Videogame,
  steamGame: SteamOwnedGame,
  storedMinutes: number | undefined,
): SteamLibraryUpdate {
  const minutes = steamGame.playtime_forever ?? 0;
  const lastPlayed = lastPlayedAt(steamGame);
  return {
    videogameId: game.id,
    minutes,
    lastPlayedAt: lastPlayed,
    entry:
      minutes > (game.timeSpentMinutes ?? 0) ||
      (lastPlayed !== null && lastPlayed !== game.lastPlayedAt),
    snapshot: minutes > 0 && storedMinutes !== minutes,
    day: game.timeSpentMinutes !== null && minutes > game.timeSpentMinutes,
  };
}
