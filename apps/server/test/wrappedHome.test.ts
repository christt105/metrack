import { describe, expect, it } from 'vitest';
import type { WrappedSummary } from '@metrack/domain';
import { createIsolationApi } from './support/createIsolationApi.js';
import { seedIsolationWorld } from './support/seedIsolationWorld.js';

describe('the yearly summary on the home server', () => {
  it('is computed from the SQLite library of the signed-in user', async () => {
    const { api, scope } = await createIsolationApi(() => new Date('2027-01-15T12:00:00Z'));
    await seedIsolationWorld(api, scope);
    const headers = { 'x-test-user': '1' };
    const years = await api.app.inject({ method: 'GET', url: '/api/wrapped', headers });
    expect(years.statusCode).toBe(200);
    expect(years.json().years).toContain(2026);
    expect(years.json().years).not.toContain(2027);
    expect(
      (await api.app.inject({ method: 'GET', url: '/api/wrapped/2027', headers })).statusCode,
    ).toBe(404);
    const response = await api.app.inject({ method: 'GET', url: '/api/wrapped/2026', headers });
    expect(response.statusCode).toBe(200);
    const summary = response.json() as WrappedSummary;
    expect(summary.totals.rewatches).toBe(2);
    expect(summary.movies.rewatched[0]).toMatchObject({
      date: '2026-01-01',
      item: { title: 'U1 secret movie' },
    });
  });
});
