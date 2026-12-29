import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiRequestError } from '../src/api/ApiRequestError';
import type { ImportApi } from '../src/api/areas/ImportApi';
import { ImportLookup } from '../src/logic/import/ImportLookup';

const wait = vi.fn(async () => {});
const lookupOver = (api: object) => new ImportLookup(api as ImportApi, wait);

beforeEach(() => wait.mockClear());

describe('ImportLookup', () => {
  it('matches five titles at a time and asks again only for the busy ones', async () => {
    const seen = new Set<string>();
    const matchTitles = vi.fn(async (refs: readonly string[]) => ({
      titles: refs.map((ref) => {
        const busy = ref === 'series:tvmaze:2' && !seen.has(ref);
        seen.add(ref);
        return { ref, result: busy ? 'busy' : 'found' };
      }),
    }));
    const refs = [1, 2, 3, 4, 5, 6, 6].map((n) => ({
      kind: 'series' as const,
      source: 'tvmaze' as const,
      id: String(n),
    }));
    const answered: number[] = [];
    const found = await lookupOver({ matchTitles }).titles(refs, (n) => answered.push(n));
    expect(matchTitles.mock.calls.map(([asked]) => asked.length)).toEqual([5, 1, 1]);
    expect([...found.values()].every(({ result }) => result === 'found')).toBe(true);
    expect(answered).toEqual([5, 1]);
    expect(wait).toHaveBeenCalledTimes(1);
  });

  it('reads the seasons of a long series a few at a time', async () => {
    const episodes = vi.fn(async (_id: number, seasons: readonly number[]) => ({
      episodes: [],
      unread: [...seasons],
      large: [],
    }));
    const numbers = Array.from({ length: 10 }, (_, i) => i + 1);
    expect((await lookupOver({ episodes }).episodes(500, numbers)).unread).toEqual(numbers);
    expect(episodes.mock.calls.map(([, seasons]) => seasons.length)).toEqual([4, 4, 2]);
  });

  it('reads a season too large for one answer a few episodes at a time', async () => {
    const one = (n: number) => ({
      tmdbId: n,
      seasonNumber: 2,
      number: n,
      airDate: null,
      title: null,
    });
    const episodes = vi.fn(async () => ({ episodes: [], unread: [1, 2, 3], large: [2, 3] }));
    const seasonPart = vi.fn(async (_id: number, season: number, from: number) => {
      if (season === 3) throw new ApiRequestError('none', 404, 'not_found');
      return from === 1 ? { episodes: [one(1)], next: 2 } : { episodes: [one(2)], next: null };
    });
    const read = await lookupOver({ episodes, seasonPart }).episodes(500, [1, 2, 3]);
    expect(read.episodes.map(({ tmdbId }) => tmdbId)).toEqual([1, 2]);
    expect(read.unread).toEqual([1, 3]);
    expect(seasonPart.mock.calls.map(([, season, from]) => [season, from])).toEqual([
      [2, 1],
      [2, 2],
      [3, 1],
    ]);
  });

  it('reads an episode group once', async () => {
    const whole = [1, 2, 3, 4, 5, 6].map((n) => ({
      tmdbId: n,
      seasonNumber: n,
      number: 1,
      airDate: null,
      title: null,
    }));
    const episodes = vi.fn(async () => ({ episodes: whole, unread: [], large: [] }));
    const read = await lookupOver({ episodes }).episodes(500, [1, 2, 3, 4, 5, 6]);
    expect(read.episodes).toHaveLength(6);
    expect(episodes).toHaveBeenCalledTimes(1);
  });

  it('gives up on a service that stays busy, and at once on any other failure', async () => {
    const busy = vi.fn().mockRejectedValue(new ApiRequestError('slow', 503, 'source_busy'));
    await expect(lookupOver({ tvmazeEpisodes: busy }).tvmazeEpisodes(1)).rejects.toThrow('slow');
    expect(busy).toHaveBeenCalledTimes(7);
    const down = vi.fn().mockRejectedValue(new ApiRequestError('down', 502, 'source_unavailable'));
    await expect(lookupOver({ series: down }).series(1)).rejects.toThrow('down');
    expect(down).toHaveBeenCalledTimes(1);
  });
});
