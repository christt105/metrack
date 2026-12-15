import { describe, expect, it } from 'vitest';
import { CatchUp } from '../src/connector/CatchUp.js';
import { CloudClient } from '../src/connector/CloudClient.js';
import { runCatchUpCommand } from '../src/connector/runCatchUpCommand.js';
import type { ConnectorConfig } from '../src/connector/ConnectorConfig.js';

type Script = Record<
  string,
  Array<{ status?: number; processed?: number; more?: boolean; progressed?: boolean }>
>;

function setup(script: Script) {
  const calls: string[] = [];
  const logs: string[] = [];
  const errors: string[] = [];
  const pauses: number[] = [];
  const fetchFn = (async (input: string | URL | Request) => {
    const path = new URL(input.toString()).pathname.replace('/api/connector/maintenance/', '');
    calls.push(path);
    const step = script[path]?.shift() ?? { processed: 0, more: false };
    if (step.status) {
      return new Response(JSON.stringify({ error: 'nope', code: 'x' }), { status: step.status });
    }
    return Response.json({
      processed: step.processed,
      more: step.more,
      progressed: step.progressed,
    });
  }) as typeof fetch;
  const logger = { info: (m: string) => logs.push(m), error: (m: string) => errors.push(m) };
  const catchUp = (maxCalls = 200) =>
    new CatchUp(new CloudClient('https://cloud', 't', fetchFn), logger, 7, maxCalls, async (ms) => {
      pauses.push(ms);
    });
  return { calls, logs, errors, pauses, catchUp, fetchFn, logger };
}

const batch = (processed: number, more: boolean) => ({ processed, more });

describe('CatchUp', () => {
  it('loops each job until it reports nothing left, pausing between requests', async () => {
    const t = setup({
      'season-catalogs': [batch(2, true), batch(2, true), batch(1, false)],
      'season-catalog-refresh': [batch(5, true), batch(4, false)],
      'steam-library': [batch(1, true), batch(1, false)],
      'steam-achievements': [batch(5, true), batch(3, false)],
    });
    const totals = await t.catchUp().run();
    expect(totals).toEqual({
      seasonCatalogs: 5,
      catalogRefresh: 9,
      steamLibraries: 2,
      steamAchievements: 8,
      calls: 9,
    });
    expect(t.calls).toEqual([
      'season-catalogs',
      'season-catalogs',
      'season-catalogs',
      'season-catalog-refresh',
      'season-catalog-refresh',
      'steam-library',
      'steam-library',
      'steam-achievements',
      'steam-achievements',
    ]);
    expect(t.pauses).toEqual([7, 7, 7, 7, 7]);
    expect(t.logs).toEqual([
      'Catch-up: 5 season catalogs, 9 series checked, 2 Steam libraries, 8 Steam games, 9 requests',
    ]);
  });

  it('keeps asking while a batch only progressed and counts the series it finished once', async () => {
    const t = setup({
      'season-catalog-refresh': [
        { processed: 0, more: true, progressed: true },
        { processed: 1, more: false },
      ],
    });
    const totals = await t.catchUp().run();
    expect(totals.catalogRefresh).toBe(1);
    expect(t.calls.filter((c) => c === 'season-catalog-refresh')).toHaveLength(2);
  });

  it('makes a single request per job when nothing is pending', async () => {
    const t = setup({});
    expect(await t.catchUp().run()).toEqual({
      seasonCatalogs: 0,
      catalogRefresh: 0,
      steamLibraries: 0,
      steamAchievements: 0,
      calls: 4,
    });
  });

  it('stops a job at the call bound', async () => {
    const t = setup({
      'season-catalogs': Array.from({ length: 10 }, () => batch(2, true)),
    });
    const totals = await t.catchUp(3).run();
    expect(totals.seasonCatalogs).toBe(6);
    expect(t.calls.filter((c) => c === 'season-catalogs')).toHaveLength(3);
  });

  it('stops a job that handles nothing although more is reported', async () => {
    const t = setup({ 'season-catalogs': [batch(0, true), batch(2, true)] });
    await t.catchUp().run();
    expect(t.calls.filter((c) => c === 'season-catalogs')).toHaveLength(1);
  });

  it('logs an error, keeps what was done and still runs the other job', async () => {
    const t = setup({
      'season-catalogs': [batch(2, true), { status: 500 }],
      'steam-achievements': [batch(1, false)],
    });
    const totals = await t.catchUp().run();
    expect(totals).toEqual({
      seasonCatalogs: 2,
      catalogRefresh: 0,
      steamLibraries: 0,
      steamAchievements: 1,
      calls: 5,
    });
    expect(t.errors).toHaveLength(1);
    expect(t.errors[0]).toContain('season catalogs');
  });

  it('skips a job the cloud cannot run without an error', async () => {
    const t = setup({
      'season-catalogs': [{ status: 501 }],
      'season-catalog-refresh': [{ status: 501 }],
      'steam-library': [{ status: 501 }],
      'steam-achievements': [{ status: 501 }],
    });
    await t.catchUp().run();
    expect(t.errors).toEqual([]);
    expect(t.calls).toHaveLength(4);
  });

  it('never rejects when the cloud is unreachable', async () => {
    const logger = { info: () => {}, error: () => {} };
    const fetchFn = (async () => {
      throw new Error('offline');
    }) as typeof fetch;
    const totals = await new CatchUp(
      new CloudClient('https://cloud', 't', fetchFn),
      logger,
      0,
    ).run();
    expect(totals.calls).toBe(4);
  });
});

describe('runCatchUpCommand', () => {
  it('runs once and prints the totals', async () => {
    const t = setup({ 'season-catalogs': [batch(2, true), batch(1, false)] });
    const config = { cloudUrl: 'https://cloud', token: 't' } as ConnectorConfig;
    const text = await runCatchUpCommand(config, t.logger, t.fetchFn, 0);
    expect(text).toBe(
      'Caught up 3 season catalogs, 0 series checked, 0 Steam libraries and 0 Steam games in 5 requests',
    );
  });
});
