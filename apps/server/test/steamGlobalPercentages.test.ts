import { describe, expect, it } from 'vitest';
import type { FetchFn } from '../src/http/FetchFn.js';
import { SteamClient } from '../src/providers/steam/SteamClient.js';

const answering = (status: number, body: unknown): { fetch: FetchFn; urls: URL[] } => {
  const urls: URL[] = [];
  const fetch = (async (input: string | URL | Request) => {
    urls.push(new URL(input instanceof Request ? input.url : input.toString()));
    return Response.json(body, { status });
  }) as FetchFn;
  return { fetch, urls };
};

describe('SteamClient.globalAchievementPercentages', () => {
  it('reads the percentage by API name, accepting numbers and strings, without sending the key', async () => {
    const net = answering(200, {
      achievementpercentages: {
        achievements: [
          { name: 'A', percent: 63.25 },
          { name: 'B', percent: '4.5' },
          { name: 'C', percent: 'x' },
          { percent: 1 },
        ],
      },
    });
    const percentages = await new SteamClient(net.fetch, 'secret').globalAchievementPercentages(
      '440',
    );
    expect([...percentages]).toEqual([
      ['A', 63.25],
      ['B', 4.5],
    ]);
    expect(net.urls[0]?.pathname).toBe(
      '/ISteamUserStats/GetGlobalAchievementPercentagesForApp/v2/',
    );
    expect(net.urls[0]?.searchParams.get('gameid')).toBe('440');
    expect(net.urls[0]?.searchParams.has('key')).toBe(false);
  });

  it('answers nothing for a game without achievements', async () => {
    const net = answering(200, { achievementpercentages: { achievements: [] } });
    expect((await new SteamClient(net.fetch, 'k').globalAchievementPercentages('1')).size).toBe(0);
  });

  it('fails when Steam does, for the caller to leave the percentages out', async () => {
    const net = answering(500, {});
    await expect(
      new SteamClient(net.fetch, 'k').globalAchievementPercentages('1'),
    ).rejects.toThrow();
  });
});
