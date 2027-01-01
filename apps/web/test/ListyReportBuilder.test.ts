import { describe, expect, it } from 'vitest';
import type { ListyExport, ListySeason, ListySeries } from '@metrack/domain';
import { ImportLookup } from '../src/logic/import/ImportLookup';
import { ListyReportBuilder } from '../src/logic/import/ListyReportBuilder';
import { fakeListyApi } from './listyFixtures';

const TODAY = '2026-06-01';

const season = (position: number, flags: string | null): ListySeason => ({
  position,
  title: null,
  watched: flags === null ? null : [...flags].map((flag) => flag === '1'),
  completedOn: null,
});

const show = (over: Partial<ListySeries>): ListySeries => ({
  title: 'Harbour Lights',
  tmdbId: 700,
  marked: false,
  doneOn: null,
  updatedOn: '2026-03-01',
  seasons: [],
  ...over,
});

const movie = (over: Partial<ListyExport['movies'][number]>) => ({
  title: 'Paper Lantern',
  tmdbId: 900 as number | null,
  marked: true,
  doneOn: '2026-04-03' as string | null,
  updatedOn: null,
  ...over,
});

const build = (file: Partial<ListyExport>) =>
  new ListyReportBuilder(new ImportLookup(fakeListyApi())).build(
    { movies: [], series: [], games: [], books: [], unsupportedLists: 0, ...file },
    TODAY,
  );

describe('ListyReportBuilder', () => {
  it('completes a marked movie on its day and plans an unmarked one', async () => {
    const report = await build({
      movies: [
        movie({}),
        movie({ tmdbId: 901, marked: false, doneOn: null }),
        movie({ tmdbId: null, title: 'Handmade' }),
        movie({ tmdbId: 999, title: 'Gone' }),
      ],
    });
    expect(report.rows.map((row) => [row.key, row.added, row.state?.status])).toEqual([
      ['movie-900', 1, 'completed'],
      ['movie-901', 0, 'planned'],
    ]);
    expect(report.rows[0]?.item).toEqual({
      kind: 'movie',
      key: 'movie-900',
      tmdbId: 900,
      watchedOn: '2026-04-03',
    });
    expect(report.unmatched).toEqual([
      { title: 'Handmade', reason: 'no_id' },
      { title: 'Gone', reason: 'not_found' },
    ]);
  });

  it('deduces the episodes of a series marked whole, up to its day', async () => {
    const report = await build({ series: [show({ marked: true, doneOn: '2026-01-09' })] });
    expect(report.rows[0]).toMatchObject({ added: 4, deducedUpTo: '2026-01-09' });
    expect(report.rows[0]?.item).toMatchObject({
      seasons: [
        { number: 1, episodes: [{ watchedOn: '2026-01-09' }, { watchedOn: '2026-01-09' }] },
        { number: 2, episodes: [{ tmdbId: 2000 }, { tmdbId: 2001 }] },
      ],
    });
  });

  it('deduces them without a day up to the last change when it was never dated', async () => {
    const report = await build({ series: [show({ marked: true, updatedOn: '2026-01-02' })] });
    expect(report.rows[0]).toMatchObject({ added: 2, deducedUpTo: '2026-01-02', from: null });
  });

  it('leaves out a marked series with nothing aired or no date', async () => {
    const report = await build({
      series: [
        show({ marked: true, doneOn: '2025-01-01' }),
        show({ marked: true, updatedOn: null, title: 'Undated' }),
      ],
    });
    expect(report.rows).toEqual([]);
    expect(report.leftOut?.map((entry) => entry.reason)).toEqual(['not_aired', 'no_day']);
  });

  it('places the ticked episodes and lists the season of another length', async () => {
    const report = await build({
      series: [show({ seasons: [season(1, '101'), season(2, '111')] })],
    });
    expect(report.rows[0]).toMatchObject({ added: 2 });
    expect(report.rows[0]?.deducedUpTo).toBeUndefined();
    expect(report.unplaced[0]?.episodes).toEqual(
      [1, 2, 3].map((number) => ({ season: 2, number, title: null, reason: 'other_length' })),
    );
  });

  it.each([
    ['no episode strings', []],
    ['only zeros', [season(1, '000'), season(2, '00')]],
  ])('takes a marked series with %s as marked whole', async (_, seasons) => {
    const report = await build({
      series: [show({ marked: true, doneOn: '2026-01-09', seasons })],
    });
    expect(report.rows[0]).toMatchObject({ added: 4, deducedUpTo: '2026-01-09' });
  });

  it('plans the first season of an unmarked series with nothing watched', async () => {
    const report = await build({
      series: [show({ seasons: [season(1, '000')] })],
      unsupportedLists: 2,
    });
    expect(report.rows).toMatchObject([
      { added: 0, from: null, to: null, seasons: [{ number: 1, status: 'planned' }] },
    ]);
    expect(report.rows[0]?.item).toEqual({
      kind: 'series',
      key: 'series-700',
      tmdbId: 700,
      seasons: [
        {
          number: 1,
          episodes: [],
          tracking: { status: 'planned', startedOn: null, finishedOn: null, rating: null },
        },
      ],
    });
    expect(report.unsupportedLists).toBe(2);
  });

  it('leaves a planned series the library already has as it is', async () => {
    const api = fakeListyApi();
    const series = api.series.bind(api);
    api.series = async (tmdbId) => ({
      ...(await series(tmdbId)),
      library: { seasons: [], recorded: [], skipped: [] },
    });
    const report = await new ListyReportBuilder(new ImportLookup(api)).build(
      { movies: [], series: [show({})], games: [], books: [], unsupportedLists: 0 },
      TODAY,
    );
    expect(report.rows).toEqual([]);
    expect(report.upToDate).toBe(1);
  });

  it('lists a series TMDB does not have', async () => {
    const report = await build({ series: [show({ tmdbId: 1, marked: true })] });
    expect(report.unmatched).toEqual([{ title: 'Harbour Lights', reason: 'not_found' }]);
  });
});
