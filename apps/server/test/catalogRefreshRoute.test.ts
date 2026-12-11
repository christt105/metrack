import { describe, expect, it } from 'vitest';
import type { CatalogRefreshLimits } from '../src/seasons/CatalogRefreshLimits.js';
import { CATCH_UP_LIMITS } from '../src/sync/CATCH_UP_LIMITS.js';
import type { CatchUpBatch } from '../src/sync/CatchUpBatch.js';
import { connectorHarness } from './support/connectorHarness.js';

const ROUTE = '/api/connector/maintenance/season-catalog-refresh';

function job(answer: CatchUpBatch) {
  const limits: CatalogRefreshLimits[] = [];
  return {
    limits,
    runCatchUp: async (cap: CatalogRefreshLimits) => {
      limits.push(cap);
      return answer;
    },
  };
}

describe(`POST ${ROUTE}`, () => {
  it('runs one batch with its own caps and answers what it did', async () => {
    const batch = job({ processed: 4, more: true });
    const { createToken, call } = await connectorHarness({
      maintenance: { catalogRefresh: batch },
    });
    const { secret } = await createToken(1, 'connector');
    const response = await call('POST', ROUTE, secret);
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ processed: 4, more: true });
    expect(batch.limits).toEqual([{ series: 5, requests: 21 }]);
    expect(CATCH_UP_LIMITS.catalogRefresh).toEqual({ series: 5, requests: 21 });
  });

  it('refuses a browser session and the tokens that are not a connector token', async () => {
    const batch = job({ processed: 0, more: false });
    const { app, cookieFor, createToken, call } = await connectorHarness({
      maintenance: { catalogRefresh: batch },
    });
    const session = await app.inject({
      method: 'POST',
      url: ROUTE,
      headers: { cookie: await cookieFor(1) },
    });
    expect(session.statusCode).toBe(403);
    for (const scope of ['write', 'read'] as const) {
      const response = await call('POST', ROUTE, (await createToken(1, scope)).secret);
      expect(response.statusCode, scope).toBe(403);
    }
    expect(batch.limits).toEqual([]);
  });

  it('answers 501 without a TMDB key', async () => {
    const { createToken, call } = await connectorHarness({ maintenance: {} });
    const { secret } = await createToken(1, 'connector');
    expect((await call('POST', ROUTE, secret)).statusCode).toBe(501);
  });

  it('needs a token', async () => {
    const { app } = await connectorHarness({ maintenance: {} });
    expect((await app.inject({ method: 'POST', url: ROUTE })).statusCode).toBeGreaterThanOrEqual(
      401,
    );
  });
});
