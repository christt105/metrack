import { pruneCommunityActivity } from '../community/pruneCommunityActivity.js';
import type { CatalogRefreshLimits } from '../seasons/CatalogRefreshLimits.js';
import { TICK_LIBRARY_STATEMENTS } from '../steam/SteamLibraryRefreshBudget.js';
import type { ScheduledTickDeps } from './ScheduledTickDeps.js';

/** The most accounts one tick erases, to stay far from the subrequest limit of an invocation. */
export const ERASE_ACCOUNTS_PER_TICK = 1;

/** The subrequests the tick may spend on game artwork, kept below the invocation limit for what runs before it. */
export const TICK_ARTWORK_BUDGET = 30;

/**
 * The users one tick sends due review reminders to: at most three notifications, or one summary, each, for at most
 * `reviewReminderSubrequests(devices)` subrequests (24 with two devices), however many reminders are due.
 */
export const TICK_REMINDER_USERS = 1;

/** The users one tick sends community notifications to, only while the home connector, which sends them, is silent. */
export const TICK_COMMUNITY_USERS = 1;

/** The most Steam libraries one tick refreshes, and the games, across users, whose achievements it checks. */
export const TICK_STEAM_REFRESH = {
  maxUsers: 1,
  maxStatements: TICK_LIBRARY_STATEMENTS,
  achievements: 4,
} as const;

/**
 * The series one tick checks against TMDB for the background catalog refresh: one request each, and 16 set aside for
 * the one season it may fetch again, so at most 19 TMDB requests.
 */
export const TICK_CATALOG_REFRESH: CatalogRefreshLimits = { series: 3, requests: 19 };

/**
 * How long past its due time a series waits before the tick checks it: one connector pass (`CONNECTOR_PASS_HOURS`, 6
 * by default) plus an hour, so the tick only takes over when the connector missed a pass. A series never checked is
 * taken at once.
 */
export const TICK_CATALOG_REFRESH_GRACE_HOURS = 7;

/**
 * What one cron trigger does: first warn the owner when the home connector went silent (one D1 query unless that changes), then send the review reminders due for one user (`TICK_REMINDER_USERS`; one D1 query when none is due, at most `reviewReminderSubrequests(devices)` otherwise, and when it sent any, every later job but the account erasing waits for the next tick), then, only while the home connector is silent and when there was no reminder, send the community notification of one user (`CommunityPushJob`, with the same wait), then erase at most one due account and fill in the missing details of a few movies and series and, only when none of that was needed, the artwork of a few games or, when there was none to do, fetch the missing episode catalogs of up to two tracked seasons (`SeasonCatalogBackfill`) and, when that tried none, check a few series whose stored catalogs are overdue by more than `TICK_CATALOG_REFRESH_GRACE_HOURS`, or were never checked, against TMDB (`SeasonCatalogRefresh`, `TICK_CATALOG_REFRESH`; the home connector checks them as soon as they are due, so this is its fallback; when it checked any, the jobs below wait for the next tick) and, when it checked none, refresh one user's Steam library when a day has passed (at most `TICK_LIBRARY_STATEMENTS` writes, the rest on the next ticks) and check the achievements of a few games that lack them (`TICK_STEAM_REFRESH`, at most about 25 subrequests in total; the checks below then wait for the next tick), then check a few series for season entries that differ from their episodes (report only) and delete the seasons of up to a few episode orderings nobody uses (two subrequests at most). A failure is logged and never rejects, so a
 * bad account cannot make the invocation fail.
 */
export class ScheduledTick {
  constructor(private readonly deps: ScheduledTickDeps) {}

  async run(scheduledTime: number): Promise<void> {
    const now = new Date(scheduledTime);
    const { logger } = this.deps;
    const connectorSilent = await this.deps.connectorWatch?.run(now);
    if (this.deps.community) await pruneCommunityActivity(this.deps.community, logger, now);
    let reminded: number | undefined;
    try {
      reminded = await this.deps.reviewReminders?.run(now, TICK_REMINDER_USERS);
    } catch (error) {
      logger.error(
        `review reminders failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    let pushed: number | undefined;
    try {
      if (connectorSilent && !reminded) {
        pushed = (await this.deps.communityPush?.run(now, TICK_COMMUNITY_USERS))?.processed;
      }
    } catch (error) {
      logger.error(
        `community notifications failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    const notified = Boolean(reminded || pushed);
    let erased: number[] = [];
    let idle = true;
    try {
      erased = await this.deps.accounts.eraseDue(ERASE_ACCOUNTS_PER_TICK);
    } catch (error) {
      idle = false;
      logger.error(
        `account erasing failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    let titleDetails: number | undefined;
    try {
      if (!notified) titleDetails = await this.deps.titleDetails?.runBatch();
    } catch (error) {
      idle = false;
      logger.error(
        `title details backfill failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    let artwork: number | undefined;
    try {
      if (idle && !notified && erased.length === 0 && !titleDetails) {
        artwork = await this.deps.artwork?.runBatch({ budget: TICK_ARTWORK_BUDGET });
      }
    } catch (error) {
      logger.error(
        `game artwork backfill failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    let catalogs: number | undefined;
    try {
      if (idle && !notified && erased.length === 0 && !titleDetails && !artwork) {
        catalogs = await this.deps.seasonCatalogs?.runBatch();
      }
    } catch (error) {
      logger.error(
        `season catalog backfill failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    let catalogChecks: number | undefined;
    try {
      if (idle && !notified && erased.length === 0 && !titleDetails && !artwork && !catalogs) {
        catalogChecks = await this.deps.catalogRefresh?.runBatch(
          TICK_CATALOG_REFRESH,
          TICK_CATALOG_REFRESH_GRACE_HOURS * 3_600_000,
        );
      }
    } catch (error) {
      logger.error(
        `season catalog refresh failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    let steamGames: number | undefined;
    try {
      if (
        idle &&
        !notified &&
        erased.length === 0 &&
        !titleDetails &&
        !artwork &&
        !catalogs &&
        !catalogChecks
      ) {
        const refreshed = await this.deps.steamRefresh?.run(TICK_STEAM_REFRESH);
        const checked = await this.deps.steamBacklog?.run(TICK_STEAM_REFRESH.achievements);
        if (refreshed?.users || checked) steamGames = refreshed?.games ?? 0;
      }
    } catch (error) {
      logger.error(
        `steam library refresh failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    let differing: number | undefined;
    try {
      if (
        idle &&
        !notified &&
        erased.length === 0 &&
        !titleDetails &&
        !artwork &&
        !catalogChecks &&
        steamGames === undefined
      ) {
        differing = await this.deps.seasonCache?.run(now);
      }
    } catch (error) {
      logger.error(
        `season cache check failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    let orderings: number | undefined;
    try {
      if (
        idle &&
        !notified &&
        erased.length === 0 &&
        !titleDetails &&
        !artwork &&
        !catalogChecks &&
        steamGames === undefined
      ) {
        orderings = await this.deps.orderingCleanup?.run();
      }
    } catch (error) {
      logger.error(
        `ordering cleanup failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    logger.info(
      `scheduled tick ${now.toISOString()}: erased=${erased.length}${reminded ? ` reviewReminders=${reminded}` : ''}${pushed ? ` communityPush=${pushed}` : ''}${titleDetails === undefined ? '' : ` titleDetails=${titleDetails}`}${artwork === undefined ? '' : ` artwork=${artwork}`}${catalogs === undefined ? '' : ` seasonCatalogs=${catalogs}`}${catalogChecks === undefined ? '' : ` catalogRefresh=${catalogChecks}`}${steamGames === undefined ? '' : ` steamGames=${steamGames}`}${differing === undefined ? '' : ` seasonCacheDiffers=${differing}`}${orderings === undefined ? '' : ` orderingsDeleted=${orderings}`}`,
    );
  }
}
