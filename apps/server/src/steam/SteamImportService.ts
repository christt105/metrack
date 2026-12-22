import type {
  SteamApplyOutcome,
  SteamArtworkResponse,
  SteamImportReport,
  SteamImportRow,
} from '@metrack/domain';
import { ApiError } from '../api/ApiError.js';
import { HttpError } from '../http/HttpError.js';
import type { GameArtworkBackfill } from '../backfill/GameArtworkBackfill.js';
import type { IgdbClient } from '../providers/igdb/IgdbClient.js';
import type { SteamLibraryRepository } from '../storage/repositories/SteamLibraryRepository.js';
import type { SteamLibraryUpdate } from '../storage/repositories/SteamLibraryUpdate.js';
import type { SteamClient } from '../providers/steam/SteamClient.js';
import type { SteamOwnedGame } from '../providers/steam/SteamOwnedGame.js';
import type { UserSettingsRepository } from '../storage/repositories/UserSettingsRepository.js';
import type { VideogameRepository } from '../storage/repositories/VideogameRepository.js';
import { emptyVideogame } from '../media/emptyEntities.js';
import type { SteamClassification } from './SteamClassification.js';
import type { SteamGameAdder } from './SteamGameAdder.js';
import type { SteamImportTarget } from './SteamImportTarget.js';
import { STEAM_APPLY_BUDGET } from './SteamApplyBudget.js';
import { classifySteamGames } from './classifySteamGames.js';
import { lastPlayedAt } from './lastPlayedAt.js';

const IGDB_BATCH = 400;

function update(videogameId: number, game: SteamOwnedGame, day: boolean): SteamLibraryUpdate {
  return {
    videogameId,
    minutes: game.playtime_forever ?? 0,
    lastPlayedAt: lastPlayedAt(game),
    entry: true,
    snapshot: true,
    day,
  };
}

/**
 * Imports the signed-in user's Steam library into their games. The report only reads; applying recomputes the
 * classification of the requested games from Steam's current answer, so nothing the browser sends but app ids is trusted.
 */
export class SteamImportService {
  constructor(
    private readonly steam: SteamClient,
    private readonly igdb: IgdbClient,
    private readonly games: VideogameRepository,
    private readonly adder: SteamGameAdder,
    private readonly settings: UserSettingsRepository,
    private readonly artwork: GameArtworkBackfill,
    private readonly library: SteamLibraryRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async report(userId: number): Promise<SteamImportReport> {
    const steamId = await this.steamIdOf(userId);
    const owned = await this.owned(steamId);
    const { report } = await this.classify(owned);
    return { steamId, ...report };
  }

  /**
   * Writes the requested games, one outcome each; a failure on one does not stop the others. Games that would not fit
   * in `STEAM_APPLY_BUDGET` come back `deferred` and are not touched. Every requested game that ends in the library
   * also gets its last played time from Steam and the snapshot of the current month, written in one batch at the end.
   */
  async apply(userId: number, appIds: readonly string[]): Promise<SteamApplyOutcome[]> {
    const steamId = await this.steamIdOf(userId);
    const wanted = [...new Set(appIds)];
    const owned = (await this.owned(steamId)).filter((game) => wanted.includes(String(game.appid)));
    const ownedByApp = new Map(owned.map((game) => [String(game.appid), game]));
    const { report, targets, linked } = await this.classify(owned);
    const rows = new Map(report.rows.map((row) => [row.appId, row]));
    const outcomes: SteamApplyOutcome[] = [];
    const updates: { appId: string; update: SteamLibraryUpdate }[] = [];
    let spent: number = STEAM_APPLY_BUDGET.overhead;
    let written = 0;
    for (const appId of wanted) {
      const target = targets.get(appId);
      const row = rows.get(appId);
      const game = ownedByApp.get(appId);
      if (!target || !row || !game) {
        outcomes.push({ appId, result: 'skipped' });
        const entryId = linked.get(appId);
        if (entryId !== undefined && game)
          updates.push({ appId, update: update(entryId, game, true) });
        continue;
      }
      const cost = STEAM_APPLY_BUDGET[target.kind];
      if (written > 0 && spent + cost > STEAM_APPLY_BUDGET.limit) {
        outcomes.push({ appId, result: 'deferred' });
        continue;
      }
      spent += cost;
      written += 1;
      const outcome = await this.write(appId, row, target);
      outcomes.push(outcome.outcome);
      if (outcome.entryId !== undefined) {
        updates.push({
          appId,
          update: update(outcome.entryId, game, outcome.outcome.result === 'updated'),
        });
      }
    }
    await this.storeDates(userId, updates, outcomes);
    return outcomes;
  }

  /**
   * Prepares the artwork of the games the user imported, as many as fit in one request, and answers how many it
   * finished and how many are left. Call it again until nothing remains.
   */
  async prepareArtwork(userId: number): Promise<SteamArtworkResponse> {
    const processed = await this.artwork.runBatch({ userId });
    return { processed, remaining: await this.artwork.remaining(userId) };
  }

  private async write(
    appId: string,
    row: SteamImportRow,
    target: SteamImportTarget,
  ): Promise<{ outcome: SteamApplyOutcome; entryId?: number }> {
    try {
      if (target.kind === 'update') {
        return { outcome: { appId, result: 'updated' }, entryId: target.entryId };
      }
      const entry = {
        status: row.status ?? 'planned',
        timeSpentMinutes: row.playtimeMinutes,
      } as const;
      let id: number;
      if (target.kind === 'catalog') {
        id = (
          await this.games.create({
            ...emptyVideogame(),
            igdbId: target.igdbId,
            steamAppId: appId,
            title: target.title,
            ...entry,
          })
        ).id;
      } else {
        id = (await this.adder.addWithDeferredArtwork(String(target.igdbId), entry)).id;
      }
      return { outcome: { appId, result: 'imported' }, entryId: id };
    } catch (error) {
      if (error instanceof ApiError && error.code === 'already_added') {
        return { outcome: { appId, result: 'skipped' } };
      }
      return {
        outcome: {
          appId,
          result: 'failed',
          error: error instanceof Error ? error.message : 'Failed',
        },
      };
    }
  }

  private async storeDates(
    userId: number,
    updates: readonly { appId: string; update: SteamLibraryUpdate }[],
    outcomes: SteamApplyOutcome[],
  ): Promise<void> {
    if (updates.length === 0) return;
    try {
      await this.library.apply(
        userId,
        updates.map((item) => item.update),
        this.now().toISOString(),
      );
    } catch (error) {
      const failed = new Set(updates.map((item) => item.appId));
      const message = error instanceof Error ? error.message : 'Failed';
      outcomes.forEach((outcome, index) => {
        if (failed.has(outcome.appId) && outcome.result !== 'skipped') {
          outcomes[index] = { appId: outcome.appId, result: 'failed', error: message };
        }
      });
    }
  }

  private async classify(owned: readonly SteamOwnedGame[]): Promise<SteamClassification> {
    const [library, catalog] = await Promise.all([
      this.games.list(),
      this.games.listCatalogSteamGames(),
    ]);
    const known = new Set([
      ...library.flatMap((game) => (game.steamAppId ? [game.steamAppId] : [])),
      ...catalog.map((game) => game.steamAppId),
    ]);
    const pending = owned.map((game) => String(game.appid)).filter((appId) => !known.has(appId));
    const matches = new Map<string, number>();
    for (let start = 0; start < pending.length; start += IGDB_BATCH) {
      const found = await this.igdb.gamesBySteamApp(pending.slice(start, start + IGDB_BATCH));
      for (const [appId, igdbId] of found) matches.set(appId, igdbId);
    }
    return classifySteamGames(owned, library, catalog, matches);
  }

  private async steamIdOf(userId: number): Promise<string> {
    const steamId = (await this.settings.get(userId))?.steamId;
    if (!steamId) {
      throw ApiError.badRequest('steam_id_missing', 'Set your Steam account in the settings first');
    }
    return steamId;
  }

  private async owned(steamId: string): Promise<SteamOwnedGame[]> {
    let games: SteamOwnedGame[];
    try {
      games = await this.steam.ownedGames(steamId);
    } catch (error) {
      if (error instanceof HttpError && (error.status === 401 || error.status === 403)) {
        throw new ApiError(502, 'steam_key_rejected', 'Steam rejected the server API key');
      }
      throw new ApiError(502, 'steam_unavailable', 'Steam could not be reached');
    }
    if (games.length === 0) {
      throw new ApiError(
        422,
        'steam_profile_private',
        'Steam returned no games: the profile or its Game details are private, or the account owns none',
      );
    }
    return games;
  }
}
