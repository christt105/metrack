import { describe, expect, it } from 'vitest';
import {
  mergeEpisodeWatches,
  planSync,
  type EpisodeWatches,
  type LibraryEpisode,
  type LibraryMovie,
  type PlayRecord,
  type Season,
  type Series,
  type SeriesIndex,
  type SyncPlan,
  type Viewing,
} from '../src/index.js';

const TODAY = '2026-11-17';
const NOW = '2026-11-17T12:00:00Z';
const view = (day: string): Viewing => ({ startedAt: day, finishedAt: day });
const undated: Viewing = { startedAt: null, finishedAt: null };

const series: Series = {
  id: 1,
  tmdbId: 10,
  tvdbId: null,
  tmdbEpisodeGroup: null,
  jellyfinId: 'js',
  title: 'Show',
  originalTitle: null,
  originalLanguage: null,
  animeOverride: null,
  firstAirDate: null,
  overview: null,
  genres: [],
  cast: [],
  follow: false,
  note: null,
  slug: null,
  tags: [],
  review: null,
  nextEpisode: null,
  nextEpisodeCheckedAt: null,
  episodeRuntime: null,
  cover: null,
  banner: null,
};

const index: SeriesIndex = {
  tmdbId: 10,
  name: 'Show',
  foreignEpisodes: {},
  episodeIds: {},
  seasons: [{ number: 1, title: null, firstAirDate: null }],
  episodes: [1, 2, 3].map((number) => ({
    tmdbId: 100 + number,
    seasonNumber: 1,
    number,
    airDate: null,
  })),
};

const RUNTIME = 1500;

function episode(number: number, over: Partial<LibraryEpisode> = {}): LibraryEpisode {
  return {
    jellyfinId: `e${number}`,
    number,
    name: `Episode ${number}`,
    airDate: null,
    runtimeSeconds: RUNTIME,
    available: true,
    tvdbId: null,
    tmdbId: 100 + number,
    ...over,
  };
}

function marked(playedAt: string): Partial<LibraryEpisode> {
  return { played: true, playedAt };
}

function companion(itemId: string, playedAt: string, seconds = RUNTIME): PlayRecord {
  return { itemId, playedAt, watchedSeconds: seconds, title: 'Show' };
}

interface Run {
  episodes: LibraryEpisode[];
  plays?: PlayRecord[];
  companionPlays?: PlayRecord[];
  watches?: EpisodeWatches;
  seasons?: Season[];
  now?: string;
}

function run(input: Run): SyncPlan {
  return planSync({
    movies: [],
    series: [
      {
        jellyfinId: 'js',
        title: 'Show',
        year: 2025,
        tmdbId: 10,
        tvdbId: null,
        seasons: [{ jellyfinId: 'js1', number: 1, title: null, episodes: input.episodes }],
      },
    ],
    plays: input.plays ?? [],
    ...(input.companionPlays ? { companionPlays: input.companionPlays } : {}),
    state: {
      movies: [],
      series: [series],
      seasons: input.seasons ?? [],
      unlinked: [],
      watches: input.watches ? [{ seriesId: 1, watched: input.watches, skipped: [] }] : [],
    },
    indexes: new Map([['js', index]]),
    today: TODAY,
    now: input.now ?? NOW,
    timeZone: 'UTC',
  });
}

const MARK = '2026-05-10T20:00:00Z';

function datedBy(playedAt: string, seconds = RUNTIME): Run {
  return {
    episodes: [episode(1, marked(MARK))],
    companionPlays: [companion('e1', playedAt, seconds)],
  };
}

describe('episodes marked as played with no playback of the account', () => {
  it('gets the day of a complete companion playback in the 7 days before the mark', () => {
    const plan = run(datedBy('2026-05-06T21:00:00Z'));
    expect(plan.series[0]?.watches).toEqual({ '101': [view('2026-05-06')] });
    expect(plan.handMarked).toEqual({ dated: 1, undated: 0 });
  });

  it('accepts the day of the mark and exactly 7 days before it', () => {
    expect(run(datedBy('2026-05-10T10:00:00Z')).series[0]?.watches).toEqual({
      '101': [view('2026-05-10')],
    });
    expect(run(datedBy('2026-05-03T10:00:00Z')).series[0]?.watches).toEqual({
      '101': [view('2026-05-03')],
    });
  });

  it('takes the latest qualifying day', () => {
    const plan = run({
      episodes: [episode(1, marked(MARK))],
      companionPlays: [
        companion('e1', '2026-05-05T10:00:00Z'),
        companion('e1', '2026-05-08T10:00:00Z'),
      ],
    });
    expect(plan.series[0]?.watches).toEqual({ '101': [view('2026-05-08')] });
  });

  it('stays undated when the companion played it 8 days before the mark', () => {
    const plan = run(datedBy('2026-05-02T10:00:00Z'));
    expect(plan.series[0]?.watches).toEqual({ '101': [] });
    expect(plan.handMarked).toEqual({ dated: 0, undated: 1 });
  });

  it('stays undated when the companion played it after the mark', () => {
    const plan = run(datedBy('2026-05-11T10:00:00Z'));
    expect(plan.series[0]?.watches).toEqual({ '101': [] });
    expect(plan.handMarked).toEqual({ dated: 0, undated: 1 });
  });

  it('stays undated when the companion played less than 90 %', () => {
    const plan = run(datedBy('2026-05-08T10:00:00Z', RUNTIME * 0.89));
    expect(plan.series[0]?.watches).toEqual({ '101': [] });
  });

  it('adds up a companion playback split across sessions of one day', () => {
    const plan = run({
      episodes: [episode(1, marked(MARK))],
      companionPlays: [
        companion('e1', '2026-05-08T10:00:00Z', 800),
        companion('e1', '2026-05-08T18:00:00Z', 700),
      ],
    });
    expect(plan.series[0]?.watches).toEqual({ '101': [view('2026-05-08')] });
  });

  it('stays undated with no companion playback or no mark date', () => {
    expect(
      run({ episodes: [episode(1, marked(MARK))], companionPlays: [] }).series[0]?.watches,
    ).toEqual({
      '101': [],
    });
    const plan = run({
      episodes: [episode(1, { played: true })],
      companionPlays: [companion('e1', '2026-05-08T10:00:00Z')],
    });
    expect(plan.series[0]?.watches).toEqual({ '101': [] });
  });

  it('is ignored when there is no companion list, as before', () => {
    const plan = run({ episodes: [episode(1, marked(MARK))] });
    expect(plan.series).toEqual([]);
    expect(plan.handMarked).toBeUndefined();
  });

  it('is ignored when the episode is not marked as played', () => {
    const plan = run({
      episodes: [episode(1)],
      companionPlays: [companion('e1', '2026-05-08T10:00:00Z')],
    });
    expect(plan.series).toEqual([]);
    expect(plan.handMarked).toEqual({ dated: 0, undated: 0 });
  });

  it('keeps today behaviour when the account has its own playback', () => {
    const own = [companion('e1', '2026-04-01T10:00:00Z')];
    const base = { episodes: [episode(1, marked(MARK))], plays: own };
    const without = run(base);
    const withCompanion = run({
      ...base,
      companionPlays: [companion('e1', '2026-05-08T10:00:00Z')],
    });
    expect(without.series[0]?.watches).toEqual({ '101': [view('2026-04-01')] });
    expect(withCompanion.series).toEqual(without.series);
    expect(withCompanion.handMarked).toEqual({ dated: 0, undated: 0 });
  });

  it('keeps today behaviour when the own playback is partial', () => {
    const plan = run({
      episodes: [episode(1, marked(MARK))],
      plays: [companion('e1', '2026-04-01T10:00:00Z', 300)],
      companionPlays: [companion('e1', '2026-05-08T10:00:00Z')],
    });
    expect(plan.series[0]?.watches).toEqual({ '101': [view('2026-04-01')] });
  });

  it('records the viewing by the library numbering without an index', () => {
    const plan = planSync({
      movies: [],
      series: [
        {
          jellyfinId: 'js',
          title: 'Show',
          year: 2025,
          tmdbId: 10,
          tvdbId: null,
          seasons: [
            { jellyfinId: 'js1', number: 1, title: null, episodes: [episode(2, marked(MARK))] },
          ],
        },
      ],
      plays: [],
      companionPlays: [companion('e2', '2026-05-09T10:00:00Z')],
      state: { movies: [], series: [series], seasons: [], unlinked: [], watches: [] },
      today: TODAY,
      now: NOW,
      timeZone: 'UTC',
    });
    expect(plan.series[0]?.watches).toEqual({ s1e2: [view('2026-05-09')] });
  });
});

function apply(plan: SyncPlan, stored: EpisodeWatches): EpisodeWatches {
  return mergeEpisodeWatches(stored, plan.series[0]?.watches ?? {});
}

describe('repeated passes over hand-marked episodes', () => {
  it('does nothing on the second pass after a dated viewing', () => {
    const input = datedBy('2026-05-06T21:00:00Z');
    const stored = apply(run(input), {});
    expect(stored).toEqual({ '101': [view('2026-05-06')] });
    const second = run({ ...input, watches: stored });
    expect(second.series[0]?.watches).toBeUndefined();
    expect(apply(second, stored)).toEqual(stored);
  });

  it('does nothing on the second pass after an undated viewing, and adds no rewatch', () => {
    const input = datedBy('2026-05-02T10:00:00Z');
    const first = run(input);
    const stored = apply(first, {});
    expect(stored).toEqual({ '101': [] });
    const second = run({ ...input, watches: stored });
    expect(apply(second, stored)).toEqual(stored);
    const third = run({ ...input, watches: apply(second, stored) });
    expect(apply(third, stored)).toEqual(stored);
  });

  it('never duplicates a viewing the user already has, dated or not', () => {
    const input = datedBy('2026-05-06T21:00:00Z');
    expect(apply(run(input), { '101': [view('2026-05-06')] })).toEqual({
      '101': [view('2026-05-06')],
    });
    expect(apply(run(datedBy('2026-05-02T10:00:00Z')), { '101': [view('2026-01-01')] })).toEqual({
      '101': [view('2026-01-01')],
    });
    expect(apply(run(datedBy('2026-05-02T10:00:00Z')), { '101': [undated] })).toEqual({
      '101': [undated],
    });
  });

  it('never overwrites a stored dated viewing with a companion date', () => {
    const stored = apply(run(datedBy('2026-05-06T21:00:00Z')), { '101': [view('2025-03-01')] });
    expect(stored['101']).toContainEqual(view('2025-03-01'));
  });
});

describe('movies marked as played with no playback of the account', () => {
  function movie(over: Partial<LibraryMovie>): LibraryMovie {
    return {
      jellyfinId: 'm1',
      title: 'Film',
      year: 2020,
      tmdbId: 50,
      runtimeSeconds: 6000,
      played: true,
      playedAt: MARK,
      ...over,
    };
  }

  const plan = (
    movies: LibraryMovie[],
    companionPlays: PlayRecord[] | undefined,
    now: string = NOW,
  ) =>
    planSync({
      movies,
      series: [],
      plays: [],
      ...(companionPlays ? { companionPlays } : {}),
      state: { movies: [], series: [], seasons: [], unlinked: [], watches: [] },
      today: TODAY,
      now,
      timeZone: 'UTC',
    });

  it('creates the movie on the day of a complete companion playback', () => {
    const result = plan([movie({})], [companion('m1', '2026-05-08T20:00:00Z', 6000)]);
    expect(result.movies).toHaveLength(1);
    expect(result.movies[0]).toMatchObject({ action: 'create', finishedAt: '2026-05-08' });
  });

  it('leaves the movie alone when no companion qualifies', () => {
    expect(plan([movie({})], [companion('m1', '2026-05-01T20:00:00Z', 6000)]).movies).toEqual([]);
    expect(plan([movie({})], undefined).movies).toEqual([]);
  });

  it('waits for the playback of a movie marked as played less than 6 hours ago', () => {
    const companionPlays = [companion('m1', '2026-05-10T18:00:00Z', 6000)];
    const waiting = plan([movie({})], companionPlays, '2026-05-10T21:00:00Z');
    expect(waiting.movies).toEqual([]);
    expect(waiting.handMarked).toEqual({ dated: 0, undated: 0 });
    const later = plan([movie({})], companionPlays, '2026-05-11T02:00:00Z');
    expect(later.movies[0]).toMatchObject({ action: 'create', finishedAt: '2026-05-10' });
  });

  it('dates a movie marked moments ago from its own playback once the history has it', () => {
    const result = planSync({
      movies: [movie({ playedAt: '2026-05-10T20:00:00Z' })],
      series: [],
      plays: [companion('m1', '2026-05-10T19:58:00Z', 6000)],
      companionPlays: [],
      state: { movies: [], series: [], seasons: [], unlinked: [], watches: [] },
      today: TODAY,
      now: '2026-05-10T20:02:00Z',
      timeZone: 'UTC',
    });
    expect(result.movies[0]).toMatchObject({ action: 'create', finishedAt: '2026-05-10' });
  });
});

describe('episodes marked as played moments ago with no playback of the account', () => {
  const at = (hours: number, minutes = 0): string =>
    new Date(Date.parse(MARK) + hours * 3_600_000 + minutes * 60_000).toISOString();

  it('leaves out an episode marked less than 6 hours before the sync', () => {
    for (const now of [MARK, at(0, 2), at(5, 59)]) {
      const plan = run({ episodes: [episode(1, marked(MARK))], companionPlays: [], now });
      expect(plan.series).toEqual([]);
      expect(plan.handMarked).toEqual({ dated: 0, undated: 0 });
    }
  });

  it('leaves out an episode marked after the time of the sync', () => {
    const plan = run({ episodes: [episode(1, marked(MARK))], companionPlays: [], now: at(-1) });
    expect(plan.series).toEqual([]);
  });

  it('leaves it undated, as before, once 6 hours have passed with no playback', () => {
    for (const now of [at(6), at(30)]) {
      const plan = run({ episodes: [episode(1, marked(MARK))], companionPlays: [], now });
      expect(plan.series[0]?.watches).toEqual({ '101': [] });
      expect(plan.handMarked).toEqual({ dated: 0, undated: 1 });
    }
  });

  it('dates it from a companion, as before, once 6 hours have passed', () => {
    const input = datedBy('2026-05-10T18:00:00Z');
    expect(run({ ...input, now: at(1) }).series).toEqual([]);
    expect(run({ ...input, now: at(6) }).series[0]?.watches).toEqual({
      '101': [view('2026-05-10')],
    });
  });

  it('leaves an episode with no mark date undated right away, as before', () => {
    const plan = run({ episodes: [episode(1, { played: true })], companionPlays: [], now: MARK });
    expect(plan.series[0]?.watches).toEqual({ '101': [] });
  });

  it('dates an episode marked moments ago from its own playback', () => {
    const plan = run({
      episodes: [episode(1, marked(MARK))],
      plays: [companion('e1', '2026-05-10T19:59:00Z')],
      companionPlays: [],
      now: at(0, 1),
    });
    expect(plan.series[0]?.watches).toEqual({ '101': [view('2026-05-10')] });
  });

  it('leaves the season as it was while the last episode waits for its playback', () => {
    const episodes = [
      episode(1, marked('2026-05-03T20:00:00Z')),
      episode(2, marked('2026-05-03T21:00:00Z')),
      episode(3, marked(MARK)),
    ];
    const plays = [
      companion('e1', '2026-05-03T19:35:00Z'),
      companion('e2', '2026-05-03T20:35:00Z'),
    ];
    const first = run({
      episodes: [episodes[0]!, episodes[1]!, episode(3)],
      plays,
      companionPlays: [],
      now: '2026-05-03T22:00:00Z',
    });
    const watches = apply(first, {});
    expect(watches).toEqual({ '101': [view('2026-05-03')], '102': [view('2026-05-03')] });
    const seasons = first.series[0]?.seasons ?? [];
    expect(seasons.map((season) => [season.status, season.finishedAt])).toEqual([
      ['in_progress', null],
    ]);
    const stored: Season[] = [
      {
        id: 11,
        seriesId: 1,
        number: 1,
        tmdbSeasonNumber: 1,
        jellyfinId: 'js1',
        title: null,
        overview: null,
        firstAirDate: null,
        episodeCount: 3,
        watchedCount: 2,
        skippedCount: 0,
        wantsRewatch: false,
        slug: null,
        tags: [],
        cover: null,
        banner: null,
        status: 'in_progress',
        startedAt: '2026-05-03',
        finishedAt: null,
        rating: null,
        review: null,
        rewatches: [],
        pendingReview: false,
      },
    ];
    const waiting = run({
      episodes,
      plays,
      companionPlays: [],
      watches,
      seasons: stored,
      now: at(0, 2),
    });
    expect(waiting.series).toEqual([]);
    const done = run({
      episodes,
      plays: [...plays, companion('e3', '2026-05-10T19:58:00Z')],
      companionPlays: [],
      watches,
      seasons: stored,
      now: at(0, 4),
    });
    expect(apply(done, watches)['103']).toEqual([view('2026-05-10')]);
    expect(done.series[0]?.seasons).toMatchObject([
      { status: 'completed', finishedAt: '2026-05-10', completes: true },
    ]);
    expect(done.series[0]?.seasons[0]?.rewatches ?? []).toEqual([]);
  });
});
