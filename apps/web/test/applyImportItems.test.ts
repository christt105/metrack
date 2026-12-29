import { describe, expect, it, vi } from 'vitest';
import type { ImportItem, ImportOutcome } from '@metrack/domain';
import { applyImportItems } from '../src/logic/import/applyImportItems';

const movie = (n: number): ImportItem => ({
  kind: 'movie',
  key: `m${n}`,
  tmdbId: n,
  watchedOn: '2024-01-01',
});
const series = (numbers: number[]): ImportItem => ({
  kind: 'series',
  key: 's',
  tmdbId: 9,
  seasons: numbers.map((number) => ({ number, episodes: [{ tmdbId: number, watchedOn: null }] })),
});
const outcome = (key: string, over: Partial<ImportOutcome> = {}): ImportOutcome => ({
  key,
  result: 'imported',
  added: 1,
  rejected: 0,
  ...over,
});
const answers = (...rounds: ImportOutcome[][]) => {
  const send = vi.fn<(batch: ImportItem[]) => Promise<{ outcomes: ImportOutcome[] }>>();
  for (const outcomes of rounds) send.mockResolvedValueOnce({ outcomes });
  return send;
};

describe('applyImportItems', () => {
  it('sends five titles at a time', async () => {
    const send = vi.fn(async (batch: ImportItem[]) => ({
      outcomes: batch.map((item) => outcome(item.key)),
    }));
    const tally = await applyImportItems([1, 2, 3, 4, 5, 6, 7].map(movie), send);
    expect(send.mock.calls.map(([batch]) => batch.length)).toEqual([5, 2]);
    expect(tally).toEqual({ titles: 7, added: 7, skipped: 0, rejected: 0, failed: [] });
  });

  it('sends again only the seasons left, and counts the title once', async () => {
    const send = answers(
      [outcome('s', { result: 'partial', added: 4, rejected: 1, pendingSeasons: [2, 3] })],
      [outcome('s', { result: 'partial', added: 5, pendingSeasons: [3] })],
      [outcome('s', { result: 'skipped', added: 0 })],
    );
    const progress: number[] = [];
    const tally = await applyImportItems([series([1, 2, 3])], send, (p) => progress.push(p.done));
    expect(
      send.mock.calls.map(
        ([[item]]) => item?.kind === 'series' && item.seasons.map((s) => s.number),
      ),
    ).toEqual([[1, 2, 3], [2, 3], [3]]);
    expect(tally).toEqual({ titles: 1, added: 9, skipped: 0, rejected: 1, failed: [] });
    expect(progress).toEqual([0, 1, 2, 3]);
  });

  it('remembers a season that failed while the rest went on', async () => {
    const send = answers(
      [outcome('s', { result: 'partial', error: 'TMDB', pendingSeasons: [2] }), outcome('m1')],
      [outcome('s')],
    );
    const tally = await applyImportItems([series([1, 2]), movie(1)], send);
    expect(tally).toEqual({ titles: 2, added: 3, skipped: 0, rejected: 0, failed: ['s'] });
  });

  it('stops when the server makes no progress', async () => {
    const deferred = vi.fn(async (batch: ImportItem[]) => ({
      outcomes: batch.map((item) => outcome(item.key, { result: 'deferred', added: 0 })),
    }));
    await expect(applyImportItems([movie(1)], deferred)).rejects.toThrow('no progress');
    const stuck = vi.fn(async () => ({
      outcomes: [outcome('s', { result: 'partial', added: 0, pendingSeasons: [1] })],
    }));
    await expect(applyImportItems([series([1])], stuck)).rejects.toThrow('no progress');
    expect(stuck.mock.calls.length).toBeLessThan(110);
  });

  it('counts a title that only got a status, date or rating, even over several requests', async () => {
    const send = answers(
      [outcome('s', { result: 'partial', added: 0, changed: true, pendingSeasons: [2] })],
      [outcome('s', { result: 'skipped', added: 0 })],
    );
    const tally = await applyImportItems([series([1, 2])], send);
    expect(tally).toEqual({ titles: 1, added: 0, skipped: 0, rejected: 0, failed: [] });
  });
});
