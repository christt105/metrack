import { describe, expect, it } from 'vitest';
import { CloudClient } from '../src/connector/CloudClient.js';
import { COMMUNITY_PUSH_MAX_CALLS, CommunityPushLoop } from '../src/connector/CommunityPushLoop.js';

const DAY = new Date('2026-12-21T12:00:00Z');

function setup(answers: (number | boolean)[], now = DAY) {
  const calls: string[] = [];
  const errors: string[] = [];
  const pauses: number[] = [];
  const fetchFn = (async (input: string | URL | Request, init?: RequestInit) => {
    calls.push(`${init?.method} ${new URL(input.toString()).pathname}`);
    const answer = answers.shift() ?? false;
    return typeof answer === 'number'
      ? Response.json({ error: 'nope', code: 'x' }, { status: answer })
      : Response.json({ processed: 1, more: answer });
  }) as typeof fetch;
  const loop = new CommunityPushLoop(
    new CloudClient('https://cloud', 't', fetchFn),
    { info: () => {}, error: (message) => errors.push(message) },
    () => now,
    1000,
    async (ms) => void pauses.push(ms),
  );
  return { loop, calls, errors, pauses };
}

describe('CommunityPushLoop', () => {
  it('asks until nobody is left, a second apart', async () => {
    const { loop, calls, pauses } = setup([true, true, false]);
    await loop.tick();
    expect(calls).toEqual(
      Array.from({ length: 3 }, () => 'POST /api/connector/maintenance/community-push'),
    );
    expect(pauses).toEqual([1000, 1000]);
  });

  it('stops after the most requests of one tick', async () => {
    const { loop, calls } = setup(Array.from({ length: 50 }, () => true));
    await loop.tick();
    expect(calls).toHaveLength(COMMUNITY_PUSH_MAX_CALLS);
  });

  it.each([404, 501])('logs a cloud that answers %i once and keeps asking', async (status) => {
    const { loop, calls, errors } = setup([status, status, false, status]);
    for (let tick = 1; tick <= 4; tick += 1) {
      await loop.tick();
      expect(calls).toHaveLength(tick);
      expect(errors).toHaveLength(tick < 4 ? 1 : 2);
    }
    expect(errors[0]).toContain(String(status));
  });

  it('logs every other failure without rejecting', async () => {
    const { loop, errors } = setup([500, 500]);
    await loop.tick();
    await loop.tick();
    expect(errors).toHaveLength(2);
  });

  it('asks nothing at night', async () => {
    const { loop, calls } = setup([true], new Date('2026-12-21T22:30:00Z'));
    await loop.tick();
    expect(calls).toEqual([]);
  });
});
