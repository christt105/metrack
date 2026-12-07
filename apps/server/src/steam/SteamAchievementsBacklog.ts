import type { Logger } from '../notify/Logger.js';
import type { ContentVersions } from '../site/ContentVersions.js';
import type { CatchUpBatch } from '../sync/CatchUpBatch.js';
import type { SteamLibraryRepository } from '../storage/repositories/SteamLibraryRepository.js';
import type { UserScope } from '../users/UserScope.js';
import type { SteamAchievementsService } from './SteamAchievementsService.js';

/** How long a game whose unlock days are still missing waits before Steam is asked about it again. */
export const STEAM_ACHIEVEMENTS_RETRY_MS = 24 * 3_600_000;

/**
 * Checks the Steam achievements of up to `limit` games per run, across the users with a Steam id, most recently
 * played first: games never checked, played since their last check, or checked before the unlock days were stored.
 * Every game asked is stamped as checked, answered or not, and a game that stays without unlock days is only asked
 * again after `STEAM_ACHIEVEMENTS_RETRY_MS`, so a failing game never loops. One query when nothing is pending.
 * After the run, the content version of every user whose stored achievements changed is bumped once. It never
 * rejects.
 */
export class SteamAchievementsBacklog {
  constructor(
    private readonly library: SteamLibraryRepository,
    private readonly achievements: SteamAchievementsService,
    private readonly scope: UserScope,
    private readonly versions: ContentVersions,
    private readonly logger: Logger,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /** Answers how many games it checked. */
  async run(limit: number): Promise<number> {
    return (await this.process(limit)).processed;
  }

  /** Checks up to `limit` games for the home connector and tells whether more were pending beyond them. */
  runCatchUp(limit: number): Promise<CatchUpBatch> {
    return this.process(limit);
  }

  private async process(limit: number): Promise<CatchUpBatch> {
    let pending;
    try {
      pending = await this.library.achievementsBacklog(
        new Date(this.now().getTime() - STEAM_ACHIEVEMENTS_RETRY_MS).toISOString(),
        limit + 1,
      );
    } catch (error) {
      this.fail(error);
      return { processed: 0, more: false };
    }
    let checked = 0;
    const changed = new Set<number>();
    for (const game of pending.slice(0, limit)) {
      try {
        const games = await this.scope.run(game.userId, () =>
          this.achievements.refreshGames(game.steamId, [
            {
              id: game.videogameId,
              steamAppId: game.steamAppId,
              achievementsUnlocked: game.achievementsUnlocked,
              achievementsTotal: game.achievementsTotal,
              achievementsLastUnlockedAt: game.achievementsLastUnlockedAt,
              achievementUnlocks: game.achievementUnlocks,
            },
          ]),
        );
        if (games > 0) changed.add(game.userId);
        checked += 1;
      } catch (error) {
        this.fail(error);
      }
    }
    for (const userId of changed) {
      try {
        await this.versions.bump(userId);
      } catch (error) {
        this.fail(error);
      }
    }
    return { processed: checked, more: pending.length > limit };
  }

  private fail(error: unknown): void {
    this.logger.error(
      `steam achievements backlog failed: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}
