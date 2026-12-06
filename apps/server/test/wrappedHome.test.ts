import { describe, expect, it } from 'vitest';
import type { WrappedSummary } from '@metrack/domain';
import { createIsolationApi } from './support/createIsolationApi.js';
import { seedIsolationWorld } from './support/seedIsolationWorld.js';

describe('the yearly summary on the home server', () => {
  it('is computed from the SQLite library of the signed-in user', async () => {
    const { api, scope } = await createIsolationApi();
    await seedIsolationWorld(api, scope);
    const headers = { 'x-test-user': '1' };
    const years = await api.app.inject({ method: 'GET', url: '/api/wrapped', headers });
    expect(years.statusCode).toBe(200);
    expect(years.json().years).toContain(2026);
    const response = await api.app.inject({ method: 'GET', url: '/api/wrapped/2026', headers });
    expect(response.statusCode).toBe(200);
    const summary = response.json() as WrappedSummary;
    expect(summary.totals).toMatchObject({ movies: 1, seasonsFinished: 2, rewatches: 2 });
    expect(summary.movies.rewatched[0]).toMatchObject({
      date: '2026-01-01',
      item: { title: 'U1 secret movie' },
    });
  });
});
