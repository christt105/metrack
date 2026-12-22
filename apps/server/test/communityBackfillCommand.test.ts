import { describe, expect, it } from 'vitest';
import { runCommunityBackfillCommand } from '../src/connector/runCommunityBackfillCommand.js';
import type { CommunityBackfillBatch } from '../src/community/CommunityBackfillBatch.js';
import type { CommunityBackfillRequest } from '../src/community/CommunityBackfillRequest.js';
import type { FetchFn } from '../src/http/FetchFn.js';
import { CATCH_UP_LIMITS } from '../src/sync/CATCH_UP_LIMITS.js';
import { connectorHarness } from './support/connectorHarness.js';

const DONE: CommunityBackfillBatch = {
  processed: 1,
  more: false,
  user: { id: 2, name: 'Ana' },
  activities: 2,
  next: null,
};
const URL_PATH = '/api/connector/maintenance/community-activity';

function cloud(batches: CommunityBackfillBatch[]) {
  const bodies: CommunityBackfillRequest[] = [];
  const fetchFn: FetchFn = async (input, init) => {
    if (input.toString().endsWith('/users')) {
      return Response.json([{ id: 2, name: 'Ana', jellyfinUser: 'ana-jf' }]);
    }
    bodies.push(JSON.parse(String(init?.body)) as CommunityBackfillRequest);
    const batch = batches.shift();
    return batch ? Response.json(batch) : new Response('{}', { status: 500 });
  };
  const run = (options: { user?: string; apply: boolean }) =>
    runCommunityBackfillCommand({ cloudUrl: 'https://cloud', token: 't' }, options, fetchFn, 0);
  return { bodies, run };
}

describe('connector community-backfill', () => {
  it('follows the cursor and only counts without --apply', async () => {
    const next = { userId: 2, source: 'series', after: 7 } as const;
    const { bodies, run } = cloud([{ ...DONE, more: true, next }, DONE]);
    expect(await run({ apply: false })).toBe(
      '2 Ana: 4\n4 activities are missing, counted in 2 requests (nothing was written, use --apply to create them)',
    );
    expect(bodies).toEqual([{ dryRun: true }, { dryRun: true, cursor: next }]);
  });

  it('takes a user by id, name or Jellyfin account and refuses an unknown one', async () => {
    const { bodies, run } = cloud([DONE, DONE, DONE]);
    for (const user of ['9', 'ana', 'ANA-JF']) await run({ user, apply: true });
    expect(bodies).toEqual([9, 2, 2].map((userId) => ({ dryRun: false, userId })));
    await expect(run({ user: 'nobody', apply: true })).rejects.toThrow('nobody');
  });

  it('stops with the error of a failed request', async () => {
    await expect(cloud([]).run({ apply: true })).rejects.toThrow('answered 500');
  });
});

describe(`POST ${URL_PATH}`, () => {
  it('passes the request on with its caps, for a connector token only', async () => {
    const calls: unknown[][] = [];
    const { createToken, call } = await connectorHarness({
      maintenance: {
        communityActivity: {
          runCatchUp: async (...args) => {
            calls.push(args);
            return DONE;
          },
        },
      },
    });
    const { secret } = await createToken(1, 'connector');
    const response = await call('POST', URL_PATH, secret, { dryRun: true, userId: 2 });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual(DONE);
    expect(calls).toEqual([[{ dryRun: true, userId: 2 }, CATCH_UP_LIMITS.communityActivity]]);
    expect((await call('POST', URL_PATH, secret, {})).statusCode).toBe(400);
    const cursor = { userId: 2, source: 'nope', after: 0 };
    expect((await call('POST', URL_PATH, secret, { dryRun: true, cursor })).statusCode).toBe(400);
    const personal = await createToken(1, 'write');
    expect((await call('POST', URL_PATH, personal.secret, { dryRun: true })).statusCode).toBe(403);
    expect(calls).toHaveLength(1);
  });

  it('answers 501 when the server has no backfill', async () => {
    const { createToken, call } = await connectorHarness({ maintenance: {} });
    const { secret } = await createToken(1, 'connector');
    expect((await call('POST', URL_PATH, secret, { dryRun: true })).statusCode).toBe(501);
  });
});
