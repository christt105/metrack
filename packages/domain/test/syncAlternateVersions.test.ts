import { describe, expect, it } from 'vitest';
import { collectSyncWatchDays, type LibraryEpisode, type LibraryMovie } from '../src/index.js';

const RUNTIME = 8861.9;
const NOW = '2026-12-06T12:00:00Z';

function movie(over: Partial<LibraryMovie> = {}): LibraryMovie {
  return {
    jellyfinId: 'primary',
    title: 'Movie',
    year: 2013,
    tmdbId: 1,
    runtimeSeconds: RUNTIME,
    alternateIds: ['alt'],
    ...over,
  };
}

function episode(over: Partial<LibraryEpisode> = {}): LibraryEpisode {
  return {
    jellyfinId: 'e1',
    number: 1,
    airDate: null,
    runtimeSeconds: 1500,
    available: true,
    alternateIds: ['e1-4k'],
    ...over,
  };
}

function withEpisode(over: Partial<LibraryEpisode> = {}) {
  return [
    {
      jellyfinId: 's',
      title: 'Show',
      year: null,
      tmdbId: null,
      tvdbId: null,
      seasons: [{ jellyfinId: 'sn', number: 1, title: null, episodes: [episode(over)] }],
    },
  ];
}

describe('playback of alternate versions', () => {
  it('counts the account playing an alternate version of a movie', () => {
    const { days, playCount, ignored } = collectSyncWatchDays({
      movies: [movie()],
      series: [],
      plays: [{ itemId: 'alt', playedAt: '2026-12-04T20:00:00Z', watchedSeconds: 8219 }],
      now: NOW,
      timeZone: 'UTC',
    });
    expect(days.get('primary')).toEqual(['2026-12-04']);
    expect(playCount.get('primary')).toBe(1);
    expect(ignored).toBe(0);
  });

  it('counts the account playing an alternate version of an episode', () => {
    const { days, unmatched } = collectSyncWatchDays({
      movies: [],
      series: withEpisode(),
      plays: [{ itemId: 'e1-4k', playedAt: '2026-12-04T20:00:00Z', watchedSeconds: 1450 }],
      now: NOW,
      timeZone: 'UTC',
    });
    expect(days.get('e1')).toEqual(['2026-12-04']);
    expect(unmatched.size).toBe(0);
  });

  it('adds up playback of the primary and an alternate version on the same day', () => {
    const { days } = collectSyncWatchDays({
      movies: [movie()],
      series: [],
      plays: [
        { itemId: 'primary', playedAt: '2026-12-04T10:00:00Z', watchedSeconds: 4500 },
        { itemId: 'alt', playedAt: '2026-12-04T20:00:00Z', watchedSeconds: 4500 },
      ],
      now: NOW,
      timeZone: 'UTC',
    });
    expect(days.get('primary')).toEqual(['2026-12-04']);
  });

  it('dates a hand-marked movie from a companion playing an alternate version', () => {
    const { days, handMarked } = collectSyncWatchDays({
      movies: [movie({ played: true, playedAt: '2026-12-04T22:00:00Z' })],
      series: [],
      plays: [],
      companionPlays: [{ itemId: 'alt', playedAt: '2026-12-04T20:00:00Z', watchedSeconds: 8219 }],
      now: NOW,
      timeZone: 'UTC',
    });
    expect(days.get('primary')).toEqual(['2026-12-04']);
    expect(handMarked).toMatchObject({ dated: 1 });
  });

  it('still ignores playback of ids the library does not know', () => {
    const { ignored, unmatched } = collectSyncWatchDays({
      movies: [movie()],
      series: [],
      plays: [
        { itemId: 'other', title: 'Gone', playedAt: '2026-12-04T20:00:00Z', watchedSeconds: 9000 },
      ],
      now: NOW,
      timeZone: 'UTC',
    });
    expect(ignored).toBe(1);
    expect(unmatched.get('Gone')).toBe(1);
  });
});
