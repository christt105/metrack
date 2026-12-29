import { describe, expect, it, vi } from 'vitest';
import { parseCornPopExport } from '@metrack/domain';
import { ApiRequestError } from '../src/api/ApiRequestError';
import type { ImportApi } from '../src/api/areas/ImportApi';
import { CornPopReportBuilder } from '../src/logic/import/CornPopReportBuilder';
import { ImportLookup } from '../src/logic/import/ImportLookup';
import { CORNPOP_FILE, fakeImportApi, IMPORT_MATCHES } from './importFixtures';

const TODAY = '2026-06-01';
const file = parseCornPopExport(JSON.stringify(CORNPOP_FILE), TODAY);
const wait = vi.fn(async () => {});

function build(api: object, progress?: (done: number, total: number) => void) {
  const lookup = new ImportLookup(api as ImportApi, wait);
  return new CornPopReportBuilder(lookup).build(file, TODAY, (p) => progress?.(p.done, p.total));
}

describe('CornPopReportBuilder', () => {
  it('works out the rows, and says what is left out and why', async () => {
    const steps: string[] = [];
    const report = await build(fakeImportApi(), (done, total) => steps.push(`${done}/${total}`));
    expect(report).toMatchObject({ upToDate: 0, unwatched: 1, favorites: 1 });
    expect(report.rows.map(({ title, added, from, to }) => ({ title, added, from, to }))).toEqual([
      { title: 'The Quiet Tide', added: 1, from: '2023-05-06', to: '2023-05-06' },
      { title: 'Lighthouse Diaries', added: 3, from: '2024-01-01', to: '2024-02-03' },
      { title: 'Paper Boats', added: 1, from: '2024-03-01', to: '2024-03-01' },
    ]);
    expect(report.rows[1]?.seasons).toEqual([
      { number: 1, status: 'completed', added: 2 },
      { number: 2, status: 'completed', added: 1 },
    ]);
    expect(report.rows[1]?.item).toMatchObject({
      kind: 'series',
      tmdbId: 500,
      seasons: [
        {
          number: 1,
          episodes: [
            { tmdbId: 501, watchedOn: '2024-01-01' },
            { tmdbId: 502, watchedOn: '2024-01-02' },
          ],
        },
        { number: 2, episodes: [{ tmdbId: 503, watchedOn: '2024-02-03' }] },
      ],
    });
    expect(report.unmatched).toEqual([{ title: 'Nobody Knows', reason: 'not_found' }]);
    expect(report.unplaced).toEqual([
      {
        title: 'Lighthouse Diaries',
        episodes: [{ season: 2002, number: 2, title: 'The Lost Reel', reason: 'no_match' }],
      },
    ]);
    expect(steps[0]).toBe('0/7');
    expect(steps.at(-1)).toBe('7/7');
  });

  it('proposes nothing the library has', async () => {
    const api = fakeImportApi({
      500: {
        seasons: [
          {
            number: 1,
            ownNumber: 1,
            status: 'completed',
            startedAt: null,
            finishedAt: null,
            rating: null,
          },
        ],
        recorded: ['501', '502'],
        skipped: ['503'],
      },
    });
    const tracked = { ...IMPORT_MATCHES['movie:imdb:tt9000201']!, tracked: true };
    api.matchTitles.mockImplementation(async (refs) => ({
      titles: refs.map((ref) => (ref === tracked.ref ? tracked : IMPORT_MATCHES[ref]!)),
    }));
    const report = await build(api);
    expect(report.upToDate).toBe(2);
    expect(report.rows.map((row) => row.title)).toEqual(['Paper Boats']);
  });

  it('asks again while a service is busy, and gives up on the title in the end', async () => {
    const api = fakeImportApi();
    const busy = { ...IMPORT_MATCHES['movie:imdb:tt9000201']!, result: 'busy', tmdbId: null };
    api.matchTitles.mockImplementationOnce(async (refs) => ({
      titles: refs.map((ref) => (ref === busy.ref ? (busy as never) : IMPORT_MATCHES[ref]!)),
    }));
    api.tvmazeEpisodes.mockRejectedValue(new ApiRequestError('slow down', 503, 'source_busy'));
    const report = await build(api);
    expect(api.matchTitles.mock.calls[1]).toEqual([['movie:imdb:tt9000201']]);
    expect(report.rows.map((row) => row.title)).toEqual(['The Quiet Tide', 'Paper Boats']);
    expect(report.unmatched).toContainEqual({ title: 'Lighthouse Diaries', reason: 'unavailable' });
    expect(wait).toHaveBeenCalled();
  });

  it('stops when metrack itself cannot be reached', async () => {
    const api = fakeImportApi();
    api.series.mockRejectedValue(new ApiRequestError('offline', 0, 'network_error'));
    await expect(build(api)).rejects.toThrow('offline');
  });
});
