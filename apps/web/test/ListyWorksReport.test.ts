import { describe, expect, it, vi } from 'vitest';
import type { ImportWorkMatch, ImportWorkMatchRequest, ListyExport } from '@metrack/domain';
import { ApiRequestError } from '../src/api/ApiRequestError';
import type { ImportApi } from '../src/api/areas/ImportApi';
import { ImportLookup } from '../src/logic/import/ImportLookup';
import { ListyReportBuilder } from '../src/logic/import/ListyReportBuilder';

const work = (title: string, over: Partial<ListyExport['games'][number]> = {}) => ({
  title,
  sourceId: null,
  year: 2019 as number | null,
  marked: true,
  doneOn: '2026-04-03' as string | null,
  updatedOn: null,
  ...over,
});

const found = (
  title: string,
  certainty: 'sure' | 'doubtful',
  library: { status: 'paused' | 'completed'; entryId: number } | null = null,
): ImportWorkMatch => ({
  result: 'found',
  pick: {
    certainty,
    candidate: {
      externalId: title.length.toString(),
      entryId: library?.entryId ?? null,
      titles: [title],
      year: 2019,
      authors: [],
      library: library && {
        status: library.status,
        startedAt: null,
        finishedAt: library.status === 'completed' ? '2020-01-01' : null,
        rating: null,
      },
    },
  },
});

const ANSWERS: Record<string, ImportWorkMatch> = {
  Sure: found('Sure', 'sure'),
  Unsure: found('Unsure one', 'doubtful'),
  Played: found('Played', 'sure', { status: 'paused', entryId: 4 }),
  Finished: found('Finished', 'sure', { status: 'completed', entryId: 5 }),
  Nothing: { result: 'not_found', pick: null },
};

async function build(games: ListyExport['games'], matchWork?: ImportApi['matchWork']) {
  const api = {
    matchWork:
      matchWork ??
      vi.fn(async ({ title }: ImportWorkMatchRequest) => ANSWERS[title] as ImportWorkMatch),
  } as unknown as ImportApi;
  const report = await new ListyReportBuilder(new ImportLookup(api)).build(
    { movies: [], series: [], games, books: [], unsupportedLists: 0 },
    '2026-06-01',
  );
  return { report, api };
}

describe('ListyReportBuilder with games and books', () => {
  it('keeps the doubtful ones apart and shows the status a library game would leave', async () => {
    const { report } = await build(
      ['Sure', 'Unsure', 'Played', 'Finished', 'Nothing'].map((title) => work(title)),
    );
    expect(report.rows.map((row) => [row.title, row.doubtful ?? false])).toEqual([
      ['Sure', false],
      ['Unsure one', true],
      ['Played', false],
    ]);
    expect(report.rows[2]).toMatchObject({
      previous: 'paused',
      state: { status: 'completed' },
      item: { kind: 'game', entryId: 4, completed: true, completedOn: '2026-04-03' },
    });
    expect(report.upToDate).toBe(1);
    expect(report.unmatched).toEqual([{ title: 'Nothing', reason: 'no_match' }]);
  });

  it('lists a game without a year without looking it up', async () => {
    const { report, api } = await build([work('Handmade', { year: null })]);
    expect(report.unmatched).toEqual([{ title: 'Handmade', reason: 'no_data' }]);
    expect(api.matchWork).not.toHaveBeenCalled();
  });

  it('says so when the server cannot look games up', async () => {
    const matchWork = vi.fn(async () => {
      throw new ApiRequestError('No IGDB', 501, 'provider_not_configured');
    });
    const { report } = await build([work('Sure')], matchWork);
    expect(report.unmatched).toEqual([{ title: 'Sure', reason: 'no_provider' }]);
  });

  const same = (certainty: 'sure' | 'doubtful', status?: 'completed') =>
    found('Shared', certainty, status ? { status, entryId: 9 } : null);

  const matching = (answers: Record<string, ImportWorkMatch>) =>
    vi.fn(async ({ title }: ImportWorkMatchRequest) => answers[title] as ImportWorkMatch);

  it('gives a match two doubtful titles share to the first and lists the other', async () => {
    const matches = matching({ One: same('doubtful'), Two: same('doubtful') });
    const { report } = await build([work('One'), work('Two')], matches);
    expect(report.rows).toMatchObject([{ doubtful: true, sources: ['One (2019)'] }]);
    expect(report.unmatched).toEqual([{ title: 'Two', reason: 'same_entry' }]);
  });

  it.each([
    ['after', ['Maybe', 'Certain']],
    ['before', ['Certain', 'Maybe']],
  ])('gives it to a sure title that comes %s a doubtful one', async (_, titles) => {
    const matches = matching({ Maybe: same('doubtful'), Certain: same('sure') });
    const { report } = await build(
      titles.map((title) => work(title)),
      matches,
    );
    expect(report.rows).toHaveLength(1);
    expect(report.rows[0]?.doubtful).toBeUndefined();
    expect(report.unmatched).toEqual([{ title: 'Maybe', reason: 'same_entry' }]);
  });

  it.each([
    ['sure', 1, []],
    ['doubtful', 0, [{ title: 'One', reason: 'unsure_tracked' }]],
  ] as const)(
    'lists the second title of a %s match the library is up to date with',
    async (certainty, upToDate, first) => {
      const answer = same(certainty, 'completed');
      const { report } = await build(
        [work('One'), work('Two')],
        matching({ One: answer, Two: answer }),
      );
      expect(report.rows).toEqual([]);
      expect(report.upToDate).toBe(upToDate);
      expect(report.unmatched).toEqual([...first, { title: 'Two', reason: 'same_entry' }]);
    },
  );
});
