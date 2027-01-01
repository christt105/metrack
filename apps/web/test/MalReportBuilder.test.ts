import { describe, expect, it, vi } from 'vitest';
import {
  shiftDay,
  type AnimeTable,
  type ImportEpisode,
  type ImportSeriesLibrary,
  type MalExport,
} from '@metrack/domain';
import { ApiRequestError } from '../src/api/ApiRequestError';
import type { ImportApi } from '../src/api/areas/ImportApi';
import { ImportLookup } from '../src/logic/import/ImportLookup';
import { MalReportBuilder } from '../src/logic/import/MalReportBuilder';
import { parseMalExport } from '../src/logic/import/parseMalExport';
import { ANIME_TABLE, animeXml, fakeMalApi, MAL_EPISODES, MAL_XML, malXml } from './malFixtures';

const TODAY = '2026-06-01';
const read = (xml: string): MalExport => parseMalExport(xml, TODAY);

function build(
  api: object,
  file: MalExport = read(MAL_XML),
  table: Partial<AnimeTable> = {},
  onProgress?: (done: number, total: number) => void,
) {
  const lookup = new ImportLookup(
    api as ImportApi,
    vi.fn(async () => {}),
  );
  return new MalReportBuilder(lookup, { ...ANIME_TABLE, ...table }, TODAY).build(file, (p) =>
    onProgress?.(p.done, p.total),
  );
}
const season = (over: Partial<ImportSeriesLibrary['seasons'][number]>) => ({
  number: 1,
  ownNumber: 1,
  status: 'planned' as const,
  startedAt: null,
  finishedAt: null,
  rating: null,
  ...over,
});

describe('MalReportBuilder', () => {
  it('joins, spreads and leaves out, and says why', async () => {
    const steps: string[] = [];
    const report = await build(fakeMalApi(), undefined, {}, (d, t) => steps.push(`${d}/${t}`));
    expect(report.rows.map(({ title, added, doubtful }) => ({ title, added, doubtful }))).toEqual([
      { title: 'Paper Moon Harbour', added: 1, doubtful: undefined },
      { title: 'Clockwork Orchard', added: 4, doubtful: undefined },
      { title: 'The Endless Voyage', added: 4, doubtful: undefined },
      { title: 'Tin Garden', added: 2, doubtful: true },
    ]);
    const [film, joined, spread, doubtful] = report.rows;
    expect(film).toMatchObject({
      state: { status: 'completed', rating: 6 },
      item: { kind: 'movie', tmdbId: 700, tracking: { finishedOn: '2022-03-04' } },
    });
    expect(joined).toMatchObject({
      sources: ['Clockwork Orchard', 'Clockwork Orchard Part 2'],
      seasons: [{ number: 1, status: 'completed', added: 4, rating: 6 }],
      from: '2020-01-01',
      to: '2021-02-01',
    });
    expect(spread?.seasons).toEqual([
      { number: 1, status: 'completed', added: 3 },
      { number: 2, status: 'paused', added: 1 },
    ]);
    expect(doubtful?.seasons).toEqual([{ number: 2, status: 'completed', added: 2 }]);
    expect(report.leftOut).toEqual([
      { title: 'Clockwork Orchard: Picnic', episodes: 1, reason: 'special' },
    ]);
    expect(report.unmatched).toEqual([{ title: 'Nobody Knows', reason: 'not_found' }]);
    expect(report.extras).toEqual({ dates: 1, rewatched: 1, comments: 0, tags: 0 });
    expect([steps[0], steps.at(-1)]).toEqual(['0/5', '5/5']);
  });

  it('never sends a day for an episode', async () => {
    const { rows } = await build(fakeMalApi());
    const days = rows.flatMap(({ item }) =>
      item.kind !== 'series'
        ? []
        : item.seasons.flatMap(({ episodes }) => episodes.map(({ watchedOn }) => watchedOn)),
    );
    expect(new Set(days)).toEqual(new Set([null]));
  });

  it('proposes nothing the library has', async () => {
    const completed = {
      status: 'completed' as const,
      startedAt: '2020-01-01',
      finishedAt: '2021-02-01',
    };
    const api = fakeMalApi({
      500: {
        seasons: [season({ ...completed, rating: 2 })],
        recorded: MAL_EPISODES[500]!.map(({ tmdbId }) => String(tmdbId)),
        skipped: [],
      },
    });
    const report = await build(api);
    expect(report.upToDate).toBe(1);
    expect(report.rows.map(({ title }) => title)).not.toContain('Clockwork Orchard');
  });

  it('leaves out an entry that claims the season of another', async () => {
    const twice = [98, 99].map((id) =>
      animeXml({
        series_animedb_id: id,
        series_title: 'Tin Garden 2nd Season',
        series_episodes: 2,
        my_watched_episodes: 2,
      }),
    );
    const report = await build(fakeMalApi(), read(malXml(...twice)));
    expect(report.rows).toHaveLength(1);
    expect(report.leftOut).toEqual([
      { title: 'Tin Garden 2nd Season', episodes: 2, reason: 'overlap' },
    ]);
  });

  it('uses where the other entries of the table start, even when the user lacks them', async () => {
    const first = animeXml({
      series_animedb_id: 11,
      series_title: 'Clockwork Orchard',
      series_episodes: 2,
      my_watched_episodes: 2,
    });
    const reasons = async (series: AnimeTable['series']) =>
      (await build(fakeMalApi(), read(malXml(first)), { series })).leftOut?.map((e) => e.reason);
    expect(await reasons({ 11: [500, 1], 12: [500, 1, 2] })).toEqual([]);
    expect(await reasons({ 11: [500, 1] })).toEqual(['unverified']);
  });

  it('leaves out a title found by name when the counts differ or its place is taken', async () => {
    const byName = (fields: Record<string, string | number>) =>
      build(fakeMalApi(), read(malXml(animeXml({ series_animedb_id: 99, ...fields }))));
    const reasons = async (fields: Record<string, string | number>) =>
      (await byName({ series_title: 'Tin Garden', ...fields })).leftOut?.map((e) => e.reason);
    expect(await reasons({ series_episodes: 4 })).toEqual(['unverified']);
    expect(await reasons({ series_title: 'Tin Garden Part 2' })).toEqual(['unverified']);
    expect(await reasons({ series_title: 'Tin Garden Season 2', series_episodes: 3 })).toEqual([
      'unverified',
    ]);
    const taken = await build(fakeMalApi(), undefined, {
      series: { ...ANIME_TABLE.series, 17: [800, 2] },
    });
    expect(taken.leftOut).toContainEqual({
      title: 'Tin Garden 2nd Season',
      episodes: 2,
      reason: 'unverified',
    });
  });

  describe('with seasons TMDB merged', () => {
    /** Weekly episodes of one series, each season given as the lengths of its parts, half a year apart. */
    const weekly = (...seasons: number[][]): ImportEpisode[] => {
      let day = '2015-01-01';
      return seasons.flatMap((parts, i) => {
        let number = 0;
        return parts.flatMap((length) => {
          day = shiftDay(day, 180);
          return Array.from({ length }, () => {
            day = shiftDay(day, 7);
            number += 1;
            return {
              tmdbId: (i + 1) * 100 + number,
              seasonNumber: i + 1,
              number,
              airDate: day,
              title: null,
            };
          });
        });
      });
    };
    const list = (...totals: number[]) =>
      read(
        malXml(
          ...totals.map((total, i) =>
            animeXml({
              series_animedb_id: 21 + i,
              series_title: `Glass Meadow ${i + 1}`,
              series_episodes: total,
              my_watched_episodes: total,
            }),
          ),
        ),
      );
    const series = { 21: [900, 1], 22: [900, 2], 23: [900, 3] } satisfies AnimeTable['series'];
    const over = (all: ImportEpisode[]) => {
      const api = fakeMalApi();
      api.series.mockImplementation(async (tmdbId) => ({
        tmdbId,
        title: 'Glass Meadow',
        year: 2015,
        grouped: false,
        seasons: [...new Set(all.map((e) => e.seasonNumber))],
        library: null,
      }));
      api.episodes.mockImplementation(async (_id, asked) => ({
        episodes: all.filter((e) => asked.includes(e.seasonNumber)),
        unread: [],
        large: [],
      }));
      return api;
    };

    it('joins them in the season that has both, reading it once', async () => {
      const api = over(weekly([12], [11, 13]));
      const report = await build(api, list(12, 11, 13), { series });
      expect(report.leftOut).toEqual([]);
      expect(report.rows[0]).toMatchObject({ added: 36 });
      expect(report.rows[0]?.seasons.map((s) => [s.number, s.status, s.added])).toEqual([
        [1, 'completed', 12],
        [2, 'completed', 24],
      ]);
      expect(api.episodes.mock.calls.flatMap(([, asked]) => asked).sort()).toEqual([1, 2]);
    });

    it('leaves both out when the counts do not agree', async () => {
      const report = await build(over(weekly([12], [11, 13])), list(12, 12, 13), { series });
      expect(report.rows[0]).toMatchObject({ added: 12 });
      expect(report.leftOut?.map(({ reason }) => reason)).toEqual(['unverified', 'missing']);
    });

    it('leaves out what follows two early seasons that may be merged', async () => {
      const merged = await build(over(weekly([12, 12], [12])), list(12, 12, 12), { series });
      expect(merged.rows).toEqual([]);
      expect(merged.leftOut).toHaveLength(3);
    });

    it('places a normal season with a break when one more is announced', async () => {
      const report = await build(over(weekly([12, 12], [12])), list(24, 12), { series });
      expect(report.rows[0]).toMatchObject({ added: 36 });
      expect(report.leftOut).toEqual([]);
    });

    it('says so when a season it has to check cannot be read', async () => {
      const api = over(weekly([12], [12]));
      const all = weekly([12], [12]);
      api.episodes.mockImplementation(async (_id, asked) => ({
        episodes: all.filter((e) => asked.includes(e.seasonNumber) && e.seasonNumber > 1),
        unread: asked.filter((n) => n === 1),
        large: [],
      }));
      const report = await build(api, list(12, 12), { series });
      expect(report.rows).toEqual([]);
      expect(report.leftOut?.map(({ reason }) => reason)).toEqual(['unread', 'unread']);
    });
  });

  it('adds a planned title without asking for its episodes', async () => {
    const api = fakeMalApi();
    const planned = animeXml({
      series_animedb_id: 13,
      my_watched_episodes: 0,
      my_status: 'Plan to Watch',
    });
    const report = await build(api, read(malXml(planned)));
    expect(api.episodes).not.toHaveBeenCalled();
    expect(report.rows[0]).toMatchObject({
      added: 0,
      seasons: [{ number: 1, status: 'planned', added: 0 }],
    });
  });

  it('places episodes by id for a user who follows an episode group', async () => {
    const api = fakeMalApi();
    const library = {
      seasons: [season({}), season({ number: 2, ownNumber: 2 })],
      recorded: [],
      skipped: [],
    };
    api.series.mockImplementation(async (tmdbId, regular) => ({
      tmdbId,
      title: 'Clockwork Orchard',
      year: 2010,
      grouped: true,
      seasons: regular ? [1] : [1, 2],
      library,
    }));
    const regrouped = MAL_EPISODES[500]!.map((e, i) => ({
      ...e,
      seasonNumber: i < 2 ? 1 : 2,
      number: (i % 2) + 1,
    }));
    api.episodes.mockImplementation(async (_id, _seasons, regular) => ({
      episodes: regular ? MAL_EPISODES[500]! : regrouped,
      unread: [],
      large: [],
    }));
    const file = read(MAL_XML);
    const report = await build(api, { ...file, entries: file.entries.slice(0, 2) });
    expect(report.rows[0]?.seasons).toEqual([
      { number: 1, status: 'completed', added: 2, rating: 7 },
      { number: 2, status: 'completed', added: 2, rating: 5 },
    ]);
  });

  it('says so when part of the episode list cannot be read', async () => {
    const api = fakeMalApi();
    api.episodes.mockImplementation(async (tmdbId, seasons) => ({
      episodes: MAL_EPISODES[tmdbId]!.filter((e) => e.seasonNumber === 1),
      unread: seasons.filter((number) => number > 1),
      large: [],
    }));
    const report = await build(api);
    expect(report.leftOut).toContainEqual({
      title: 'Endless Voyage',
      episodes: 4,
      reason: 'unread',
    });
    expect(report.rows.map(({ title }) => title)).toContain('Clockwork Orchard');
  });

  it('goes on without a series that cannot be read, and stops when metrack is down', async () => {
    const api = fakeMalApi();
    api.series.mockRejectedValueOnce(new ApiRequestError('no', 502, 'source_unavailable'));
    const report = await build(api);
    expect(report.unmatched).toContainEqual({ title: 'Clockwork Orchard', reason: 'unavailable' });
    expect(report.rows).toHaveLength(3);
    api.series.mockRejectedValue(new ApiRequestError('offline', 0, 'network_error'));
    await expect(build(api)).rejects.toThrow('offline');
  });
});
