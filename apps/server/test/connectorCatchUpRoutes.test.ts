import { describe, expect, it } from 'vitest';
import type { CatchUpBatch } from '../src/sync/CatchUpBatch.js';
import { connectorHarness } from './support/connectorHarness.js';

function job(answer: CatchUpBatch) {
  const limits: number[] = [];
  return {
    limits,
    runCatchUp: async (...args: number[]) => {
      limits.push(...args);
      return answer;
    },
  };
}

const ROUTES = [
  ['season-catalogs', 'seasonCatalogs', 2],
  ['steam-library', 'steamLibrary', undefined],
  ['steam-achievements', 'steamAchievements', 4],
  ['community-push', 'communityPush', 1],
] as const;

describe.each(ROUTES)('POST /api/connector/maintenance/%s', (path, key, cap) => {
  const url = `/api/connector/maintenance/${path}`;

  it('runs one capped batch and answers what it did', async () => {
    const batch = job({ processed: cap ?? 1, more: true });
    const { createToken, call } = await connectorHarness({ maintenance: { [key]: batch } });
    const { secret } = await createToken(1, 'connector');
    const response = await call('POST', url, secret);
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ processed: cap ?? 1, more: true });
    expect(batch.limits).toEqual(cap === undefined ? [] : [cap]);
  });

  it('refuses a browser session and the tokens that are not a connector token', async () => {
    const batch = job({ processed: 0, more: false });
    const { app, cookieFor, createToken, call } = await connectorHarness({
      maintenance: { [key]: batch },
    });
    const session = await app.inject({
      method: 'POST',
      url,
      headers: { cookie: await cookieFor(1) },
    });
    expect(session.statusCode).toBe(403);
    for (const scope of ['write', 'read'] as const) {
      const response = await call('POST', url, (await createToken(1, scope)).secret);
      expect(response.statusCode, scope).toBe(403);
    }
    expect(batch.limits).toEqual([]);
  });

  it('answers 501 when the server lacks the provider key', async () => {
    const { createToken, call } = await connectorHarness({ maintenance: {} });
    const { secret } = await createToken(1, 'connector');
    expect((await call('POST', url, secret)).statusCode).toBe(501);
  });

  it('needs a token', async () => {
    const { app } = await connectorHarness({ maintenance: {} });
    expect((await app.inject({ method: 'POST', url })).statusCode).toBeGreaterThanOrEqual(401);
  });
});
