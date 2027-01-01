import { describe, expect, it } from 'vitest';
import { AccountDeletionService } from '../src/account/AccountDeletionService.js';
import type { ImageStore } from '../src/images/ImageStore.js';
import type { AccountRepository } from '../src/storage/repositories/AccountRepository.js';
import type { UserRepository } from '../src/storage/repositories/UserRepository.js';
import type { UnusedOrderingsCleanup } from '../src/seasons/UnusedOrderingsCleanup.js';
import type { SeasonCatalogBackfill } from '../src/seasons/SeasonCatalogBackfill.js';
import type { SeasonCatalogRefresh } from '../src/seasons/SeasonCatalogRefresh.js';
import type { SeasonCacheJob } from '../src/seasons/SeasonCacheJob.js';
import type { CommunityPushJob } from '../src/community/CommunityPushJob.js';
import { createWorkerHandler } from '../src/worker/createWorkerHandler.js';
import type { ConnectorSilenceWatch } from '../src/alerts/ConnectorSilenceWatch.js';
import type { SteamAchievementsBacklog } from '../src/steam/SteamAchievementsBacklog.js';
import type { SteamLibraryRefresh } from '../src/steam/SteamLibraryRefresh.js';
import {
  ScheduledTick,
  TICK_CATALOG_REFRESH,
  TICK_COMMUNITY_USERS,
  TICK_STEAM_REFRESH,
} from '../src/worker/ScheduledTick.js';
import type { WorkerEnv } from '../src/worker/WorkerEnv.js';
import type { ReviewReminderJob } from '../src/review-alerts/ReviewReminderJob.js';
import type { TitleDetailsBackfill } from '../src/backfill/TitleDetailsBackfill.js';

const HOUR_MS = 3_600_000;
const DAY = '2026-11-20T';

function setup(options: { dueUsers?: number[]; failing?: boolean } = {}) {
  const erased: number[] = [];
  const lines: string[] = [];
  const logger = { info: (m: string) => lines.push(m), error: (m: string) => lines.push(`E ${m}`) };
  const pending = [...(options.dueUsers ?? [])];
  const accounts = {
    dueForDeletion: async () => {
      if (options.failing) throw new Error('D1 down');
      return [...pending];
    },
    erase: async (id: number) => {
      erased.push(id);
      pending.splice(pending.indexOf(id), 1);
      return [];
    },
  } as unknown as AccountRepository;
  const images = { removeUnused: async () => [] } as unknown as ImageStore;
  const service = new AccountDeletionService(
    accounts,
    {} as UserRepository,
    images,
    null,
    logger,
    () => new Date(`${DAY}03:00:00Z`),
  );
  const tick = new ScheduledTick({ accounts: service, logger });
  return { tick, erased, lines, service };
}

const at = (hour: number): number => Date.parse(`${DAY}00:00:00Z`) + hour * HOUR_MS;

describe('ScheduledTick Steam refresh', () => {
  const refreshing = (users: number) => {
    const calls: unknown[] = [];
    const refresh = {
      run: async (options: unknown) => {
        calls.push(options);
        return { users, games: 7 };
      },
    } as unknown as SteamLibraryRefresh;
    return { calls, refresh };
  };

  it('refreshes one library within the cap and skips the later checks when it did', async () => {
    const { service } = setup();
    const { calls, refresh } = refreshing(1);
    const lines: string[] = [];
    const logger = {
      info: (m: string) => lines.push(m),
      error: (m: string) => lines.push(`E ${m}`),
    };
    let checked = 0;
    const seasonCache = { run: async () => ++checked } as unknown as SeasonCacheJob;
    await new ScheduledTick({ accounts: service, steamRefresh: refresh, seasonCache, logger }).run(
      at(3),
    );
    expect(calls).toEqual([TICK_STEAM_REFRESH]);
    expect(checked).toBe(0);
    expect(lines.at(-1)).toContain('steamGames=7');
  });

  it('checks a few achievements per tick and skips the later checks only when it did', async () => {
    const { service } = setup();
    const seen: number[] = [];
    const backlog = {
      run: async (limit: number) => (seen.push(limit), seen.length === 1 ? 3 : 0),
    } as unknown as SteamAchievementsBacklog;
    let checked = 0;
    const seasonCache = { run: async () => ++checked } as unknown as SeasonCacheJob;
    const logger = { info: () => undefined, error: () => undefined };
    const tick = new ScheduledTick({
      accounts: service,
      steamBacklog: backlog,
      seasonCache,
      logger,
    });
    await tick.run(at(3));
    await tick.run(at(4));
    expect(seen).toEqual([TICK_STEAM_REFRESH.achievements, TICK_STEAM_REFRESH.achievements]);
    expect(TICK_STEAM_REFRESH.achievements).toBe(4);
    expect(checked).toBe(1);
  });

  it('lets the later checks run when no library was due, and survives a failure', async () => {
    const { service } = setup();
    const { refresh } = refreshing(0);
    let checked = 0;
    const seasonCache = { run: async () => ++checked } as unknown as SeasonCacheJob;
    const lines: string[] = [];
    const logger = {
      info: (m: string) => lines.push(m),
      error: (m: string) => lines.push(`E ${m}`),
    };
    await new ScheduledTick({ accounts: service, steamRefresh: refresh, seasonCache, logger }).run(
      at(3),
    );
    expect(checked).toBe(1);
    const failing = {
      run: async () => Promise.reject(new Error('boom')),
    } as unknown as SteamLibraryRefresh;
    await new ScheduledTick({ accounts: service, steamRefresh: failing, seasonCache, logger }).run(
      at(4),
    );
    expect(lines.some((line) => line.startsWith('E steam library refresh failed: boom'))).toBe(
      true,
    );
    expect(checked).toBe(2);
  });
});

describe('ScheduledTick', () => {
  it('sends the review reminders of one user after the silence check, and the external jobs wait when it sent any', async () => {
    const { service, lines } = setup();
    const order: string[] = [];
    const calls: unknown[] = [];
    let sent = 2;
    const reviewReminders = {
      run: async (now: Date, maxUsers: number) => {
        order.push('reminders');
        calls.push([now.toISOString(), maxUsers]);
        return sent;
      },
    } as unknown as ReviewReminderJob;
    const seasonCatalogs = {
      runBatch: async () => {
        order.push('catalogs');
        return 0;
      },
    } as unknown as SeasonCatalogBackfill;
    const watch = { run: async () => void order.push('watch') } as unknown as ConnectorSilenceWatch;
    const runtimes = {
      runBatch: async () => {
        order.push('runtimes');
        return 0;
      },
    } as unknown as TitleDetailsBackfill;
    const tick = new ScheduledTick({
      accounts: service,
      connectorWatch: watch,
      reviewReminders,
      titleDetails: runtimes,
      seasonCatalogs,
      logger: { info: (m: string) => lines.push(m), error: (m: string) => lines.push(`E ${m}`) },
    });
    await tick.run(at(3));
    expect(order).toEqual(['watch', 'reminders']);
    expect(calls).toEqual([['2026-11-20T03:00:00.000Z', 1]]);
    expect(lines.at(-1)).toBe(
      'scheduled tick 2026-11-20T03:00:00.000Z: erased=0 reviewReminders=2',
    );
    sent = 0;
    order.length = 0;
    await tick.run(at(4));
    expect(order).toEqual(['watch', 'reminders', 'runtimes', 'catalogs']);
  });

  it('logs a failing reminder run and goes on with the tick', async () => {
    const { service, lines } = setup({ dueUsers: [5] });
    const reviewReminders = {
      run: async () => {
        throw new Error('D1 down');
      },
    } as unknown as ReviewReminderJob;
    await new ScheduledTick({
      accounts: service,
      reviewReminders,
      logger: { info: (m: string) => lines.push(m), error: (m: string) => lines.push(`E ${m}`) },
    }).run(at(3));
    expect(lines).toContain('E review reminders failed: D1 down');
    expect(lines.at(-1)).toBe('scheduled tick 2026-11-20T03:00:00.000Z: erased=1');
  });

  it('runs the connector silence check first and still erases accounts', async () => {
    const { erased, service } = setup({ dueUsers: [5] });
    const order: string[] = [];
    const watch = { run: async () => void order.push('watch') } as unknown as ConnectorSilenceWatch;
    const logger = { info: () => order.push('log'), error: () => undefined };
    const tick = new ScheduledTick({ accounts: service, connectorWatch: watch, logger });
    await tick.run(at(3));
    expect(order).toEqual(['watch', 'log']);
    expect(erased).toEqual([5]);
  });

  it('erases only one due account per tick and logs one line', async () => {
    const { tick, erased, lines } = setup({ dueUsers: [5, 6, 7] });
    await tick.run(at(3));
    expect(erased).toEqual([5]);
    await tick.run(at(4));
    expect(erased).toEqual([5, 6]);
    expect(lines.at(-1)).toBe('scheduled tick 2026-11-20T04:00:00.000Z: erased=1');
  });

  it('sends one community notification only while the connector is silent and no reminder went out', async () => {
    const { service, lines } = setup();
    let silent = false;
    let reminded = 0;
    let processed = 1;
    const calls: unknown[] = [];
    const later: string[] = [];
    const tick = new ScheduledTick({
      accounts: service,
      connectorWatch: { run: async () => silent } as unknown as ConnectorSilenceWatch,
      reviewReminders: { run: async () => reminded } as unknown as ReviewReminderJob,
      communityPush: {
        run: async (now: Date, users: number) => {
          calls.push([now.toISOString(), users]);
          if (processed < 0) throw new Error('D1 down');
          return { processed, more: true };
        },
      } as unknown as CommunityPushJob,
      titleDetails: {
        runBatch: async () => (later.push('runtimes'), 0),
      } as unknown as TitleDetailsBackfill,
      logger: { info: (m: string) => lines.push(m), error: (m: string) => lines.push(`E ${m}`) },
    });
    await tick.run(at(3));
    expect(calls).toEqual([]);
    silent = true;
    reminded = 1;
    await tick.run(at(4));
    expect(calls).toEqual([]);
    later.length = 0;
    reminded = 0;
    await tick.run(at(5));
    expect(calls).toEqual([['2026-11-20T05:00:00.000Z', TICK_COMMUNITY_USERS]]);
    expect(later).toEqual([]);
    expect(lines.at(-1)).toContain(' communityPush=1');
    processed = 0;
    await tick.run(at(6));
    expect(later).toEqual(['runtimes']);
    processed = -1;
    await tick.run(at(7));
    expect(lines).toContain('E community notifications failed: D1 down');
    expect(later).toEqual(['runtimes', 'runtimes']);
  });

  it('checks the season cache when nothing else ran and logs how many entries differ', async () => {
    const { service, lines } = setup();
    const seasonCache = { run: async () => 2 } as unknown as SeasonCacheJob;
    const tick = new ScheduledTick({
      accounts: service,
      seasonCache,
      logger: { info: (m: string) => lines.push(m), error: (m: string) => lines.push(`E ${m}`) },
    });
    await tick.run(at(3));
    expect(lines.at(-1)).toBe(
      'scheduled tick 2026-11-20T03:00:00.000Z: erased=0 seasonCacheDiffers=2',
    );
  });

  it('fills season catalogs when nothing else ran and a failure does not stop the later jobs', async () => {
    const { service, lines } = setup();
    const failing = {
      runBatch: async () => {
        throw new Error('TMDB down');
      },
    } as unknown as SeasonCatalogBackfill;
    const orderingCleanup = { run: async () => 1 } as unknown as UnusedOrderingsCleanup;
    const logger = {
      info: (m: string) => lines.push(m),
      error: (m: string) => lines.push(`E ${m}`),
    };
    await new ScheduledTick({
      accounts: service,
      seasonCatalogs: failing,
      orderingCleanup,
      logger,
    }).run(at(3));
    expect(lines[0]).toBe('E season catalog backfill failed: TMDB down');
    expect(lines.at(-1)).toContain('orderingsDeleted=1');
    lines.length = 0;
    const filling = { runBatch: async () => 2 } as unknown as SeasonCatalogBackfill;
    await new ScheduledTick({ accounts: service, seasonCatalogs: filling, logger }).run(at(4));
    expect(lines.at(-1)).toBe('scheduled tick 2026-11-20T04:00:00.000Z: erased=0 seasonCatalogs=2');
  });

  it('refreshes stored catalogs only when the backfill fetched none, and the later jobs wait when it checked any', async () => {
    const { service, lines } = setup();
    const limits: unknown[] = [];
    const refresh = (checked: number) =>
      ({
        runBatch: async (cap: unknown, grace: unknown) => (limits.push([cap, grace]), checked),
      }) as unknown as SeasonCatalogRefresh;
    const ran: string[] = [];
    const steamRefresh = {
      run: async () => (ran.push('steam'), { users: 0, games: 0 }),
    } as unknown as SteamLibraryRefresh;
    const seasonCache = { run: async () => (ran.push('cache'), 0) } as unknown as SeasonCacheJob;
    const orderingCleanup = {
      run: async () => (ran.push('orderings'), 0),
    } as unknown as UnusedOrderingsCleanup;
    const logger = {
      info: (m: string) => lines.push(m),
      error: (m: string) => lines.push(`E ${m}`),
    };
    const jobs = { steamRefresh, seasonCache, orderingCleanup, logger };

    const filling = { runBatch: async () => 1 } as unknown as SeasonCatalogBackfill;
    await new ScheduledTick({
      accounts: service,
      seasonCatalogs: filling,
      catalogRefresh: refresh(3),
      ...jobs,
    }).run(at(3));
    expect(limits).toEqual([]);

    ran.length = 0;
    await new ScheduledTick({ accounts: service, catalogRefresh: refresh(3), ...jobs }).run(at(4));
    expect(limits).toEqual([[TICK_CATALOG_REFRESH, 7 * HOUR_MS]]);
    expect(ran).toEqual([]);
    expect(lines.at(-1)).toBe('scheduled tick 2026-11-20T04:00:00.000Z: erased=0 catalogRefresh=3');

    ran.length = 0;
    await new ScheduledTick({ accounts: service, catalogRefresh: refresh(0), ...jobs }).run(at(5));
    expect(ran).toEqual(['steam', 'cache', 'orderings']);

    const failing = {
      runBatch: async () => Promise.reject(new Error('TMDB down')),
    } as unknown as SeasonCatalogRefresh;
    await new ScheduledTick({ accounts: service, catalogRefresh: failing, ...jobs }).run(at(6));
    expect(lines).toContain('E season catalog refresh failed: TMDB down');
    expect(TICK_CATALOG_REFRESH).toEqual({ series: 3, requests: 19 });
  });

  it('deletes unused orderings when nothing else ran and logs how many', async () => {
    const { service, lines } = setup();
    const orderingCleanup = { run: async () => 3 } as unknown as UnusedOrderingsCleanup;
    const tick = new ScheduledTick({
      accounts: service,
      orderingCleanup,
      logger: { info: (m: string) => lines.push(m), error: (m: string) => lines.push(`E ${m}`) },
    });
    await tick.run(at(3));
    expect(lines.at(-1)).toBe(
      'scheduled tick 2026-11-20T03:00:00.000Z: erased=0 orderingsDeleted=3',
    );
  });

  it('logs a failure of the erasing without rejecting', async () => {
    const { tick, lines } = setup({ dueUsers: [5], failing: true });
    await expect(tick.run(at(3))).resolves.toBeUndefined();
    expect(lines[0]).toBe('E account erasing failed: D1 down');
    expect(lines.at(-1)).toContain('erased=0');
  });
});

describe('Worker scheduled handler', () => {
  it('logs and resolves when the bindings are broken', async () => {
    const handler = createWorkerHandler();
    const error = console.error;
    const messages: string[] = [];
    console.error = (m: string) => messages.push(m);
    try {
      await expect(
        handler.scheduled(
          { scheduledTime: at(3), cron: '0 * * * *' },
          {} as WorkerEnv,
          {} as never,
        ),
      ).resolves.toBeUndefined();
    } finally {
      console.error = error;
    }
    expect(messages.join('\n')).toContain('account erasing failed');
  });
});
