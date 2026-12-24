import { describe, expect, it } from 'vitest';
import type { CommunityPushHandover } from '../src/community/CommunityPushHandover.js';
import type { CommunityPushRequest } from '../src/community/CommunityPushRequest.js';
import { CloudClient } from '../src/connector/CloudClient.js';
import {
  COMMUNITY_PUSH_MAX_CLAIMS,
  CommunityPushLoop,
} from '../src/connector/CommunityPushLoop.js';
import type { PushOutcome } from '../src/push/PushOutcome.js';

const DAY = new Date('2026-12-21T12:00:00Z');
const NIGHT = new Date('2026-12-21T22:30:00Z');

const SENT: CommunityPushHandover = {
  notification: {
    userId: 7,
    news: {
      kind: 'activity',
      language: 'es',
      people: [{ id: 2, name: 'Ana', handle: 'ana' }],
      personCount: 1,
      rows: [],
      titleCount: 3,
    },
    devices: [1, 2, 3].map((id) => ({
      id,
      endpoint: `https://push.example/${id}`,
      p256dh: 'k',
      auth: 'a',
    })),
  },
  more: true,
};
const NOTHING: CommunityPushHandover = { notification: null, more: false };
const LOST: CommunityPushHandover = { notification: null, more: true };
const OUTCOMES = {
  userId: 7,
  devices: [
    { id: 1, outcome: 'accepted' },
    { id: 2, outcome: 'gone' },
  ],
};

function setup(answers: (number | CommunityPushHandover)[], now = DAY) {
  const calls: CommunityPushRequest[] = [];
  const errors: string[] = [];
  const pauses: number[] = [];
  const sent: string[] = [];
  const clock = { now, canSign: true };
  const fetchFn = (async (input: string | URL | Request, init?: RequestInit) => {
    expect(`${init?.method} ${new URL(input.toString()).pathname}`).toBe(
      'POST /api/connector/maintenance/community-push',
    );
    calls.push(JSON.parse(String(init?.body)) as CommunityPushRequest);
    const answer = answers.shift() ?? NOTHING;
    return typeof answer === 'number'
      ? Response.json({ error: 'nope', code: 'x' }, { status: answer })
      : Response.json(answer);
  }) as typeof fetch;
  const loop = new CommunityPushLoop(
    new CloudClient('https://cloud', 't', fetchFn),
    {
      publicKey: 'public',
      canSign: async () => clock.canSign,
      send: async ({ endpoint }) => {
        sent.push(endpoint);
        const outcomes: PushOutcome[] = ['accepted', 'gone', 'failed'];
        return outcomes[Number(endpoint.at(-1)) - 1]!;
      },
    },
    { info: () => {}, error: (message) => errors.push(message) },
    () => clock.now,
    1000,
    async (ms) => void pauses.push(ms),
  );
  return { loop, calls, errors, pauses, sent, clock };
}

const claim = { claim: true, vapidPublicKey: 'public' };

describe('CommunityPushLoop', () => {
  it('sends one at a time, a second apart, and reports each one in the next request', async () => {
    const { loop, calls, pauses, sent } = setup([SENT, SENT, NOTHING]);
    await loop.tick();
    expect(calls).toEqual([
      claim,
      { ...claim, outcomes: OUTCOMES },
      { ...claim, outcomes: OUTCOMES },
    ]);
    expect(pauses).toEqual([1000, 1000]);
    expect(sent).toHaveLength(6);
  });

  it('makes one request when nothing is due', async () => {
    const { loop, calls, sent } = setup([NOTHING]);
    await loop.tick();
    expect(calls).toEqual([claim]);
    expect(sent).toEqual([]);
  });

  it('reports the last one it may send in a tick without claiming another', async () => {
    const { loop, calls, sent } = setup([
      ...Array.from({ length: COMMUNITY_PUSH_MAX_CLAIMS }, () => SENT),
      NOTHING,
    ]);
    await loop.tick();
    expect(calls.filter((call) => call.claim)).toHaveLength(COMMUNITY_PUSH_MAX_CLAIMS);
    expect(calls).toHaveLength(COMMUNITY_PUSH_MAX_CLAIMS + 1);
    expect(calls.at(-1)).toEqual({ ...claim, claim: false, outcomes: OUTCOMES });
    expect(sent).toHaveLength(COMMUNITY_PUSH_MAX_CLAIMS * 3);
  });

  it('asks again when another call won the notification, up to the same limit', async () => {
    const { loop, calls, sent } = setup([LOST, SENT, NOTHING]);
    await loop.tick();
    expect(calls).toEqual([claim, claim, { ...claim, outcomes: OUTCOMES }]);
    expect(sent).toHaveLength(3);

    const losing = setup(Array.from({ length: 50 }, () => LOST));
    await losing.loop.tick();
    expect(losing.calls).toHaveLength(COMMUNITY_PUSH_MAX_CLAIMS);
  });

  it('asks nothing at night, and only reports when the night starts halfway', async () => {
    const night = setup([SENT], NIGHT);
    await night.loop.tick();
    expect(night.calls).toEqual([]);

    const { loop, calls, clock, pauses } = setup([SENT, NOTHING]);
    pauses.push = () => {
      clock.now = NIGHT;
      return 1;
    };
    await loop.tick();
    expect(calls).toEqual([claim, { ...claim, claim: false, outcomes: OUTCOMES }]);
  });

  it('claims nothing with keys that cannot sign, and says so once', async () => {
    const { loop, calls, errors, clock } = setup([]);
    clock.canSign = false;
    await loop.tick();
    await loop.tick();
    expect(calls).toEqual([]);
    expect(errors).toEqual(['community notifications stopped: the VAPID keys are not a pair']);
    clock.canSign = true;
    await loop.tick();
    expect(calls).toEqual([claim]);
  });

  it.each([404, 409, 501])('logs a cloud that answers %i once and keeps asking', async (status) => {
    const { loop, calls, errors } = setup([status, status, NOTHING, status]);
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
});
