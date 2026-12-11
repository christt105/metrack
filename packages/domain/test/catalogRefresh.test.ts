import { describe, expect, it } from 'vitest';
import {
  catalogRefreshDueAt,
  isSeriesActive,
  needsCatalogRefresh,
  type Episode,
  type SeasonRefreshCheck,
  type SeriesActivity,
} from '../src/index.js';

const NOW = new Date('2026-12-11T10:00:00Z');
const TODAY = '2026-12-11';

function episode(number: number, airDate: string | null): Episode {
  return {
    number,
    title: null,
    airDate,
    runtime: null,
    tmdbId: number,
    overview: null,
    stillPath: null,
  };
}

const ended: SeriesActivity = {
  status: 'Ended',
  nextEpisodeAirDate: null,
  lastAirDate: '2020-05-01',
};

describe('isSeriesActive', () => {
  it('counts a series that has not ended or been canceled as active', () => {
    for (const status of ['Returning Series', 'In Production', 'Planned', null]) {
      expect(isSeriesActive({ ...ended, status }, TODAY), String(status)).toBe(true);
    }
  });

  it('counts an ended or canceled series as inactive unless something recent or announced says otherwise', () => {
    expect(isSeriesActive(ended, TODAY)).toBe(false);
    expect(isSeriesActive({ ...ended, status: 'Canceled' }, TODAY)).toBe(false);
    expect(isSeriesActive({ ...ended, lastAirDate: null }, TODAY)).toBe(false);
    expect(isSeriesActive({ ...ended, nextEpisodeAirDate: '2027-01-09' }, TODAY)).toBe(true);
  });

  it('keeps a finished series active for 60 days after its last episode', () => {
    expect(isSeriesActive({ ...ended, lastAirDate: '2026-10-12' }, TODAY)).toBe(true);
    expect(isSeriesActive({ ...ended, lastAirDate: '2026-10-11' }, TODAY)).toBe(false);
  });
});

describe('catalogRefreshDueAt', () => {
  it('checks an active series again after a day and any other after 30 days', () => {
    expect(catalogRefreshDueAt({ ...ended, status: 'Returning Series' }, NOW)).toBe(
      '2026-12-12T10:00:00.000Z',
    );
    expect(catalogRefreshDueAt(ended, NOW)).toBe('2027-01-10T10:00:00.000Z');
  });
});

describe('needsCatalogRefresh', () => {
  const aired: SeasonRefreshCheck = {
    episodes: [episode(1, '2025-10-05'), episode(2, '2025-12-28')],
    fetchedAt: '2026-12-01T00:00:00.000Z',
    providerEpisodeCount: 2,
    holdsNextEpisode: false,
  };

  it('leaves a fully aired season whose count did not change alone', () => {
    expect(needsCatalogRefresh(aired, NOW)).toBe(false);
    expect(needsCatalogRefresh({ ...aired, providerEpisodeCount: null }, NOW)).toBe(false);
    expect(needsCatalogRefresh({ ...aired, providerEpisodeCount: 0 }, NOW)).toBe(false);
  });

  it('fetches again when the provider lists another number of episodes', () => {
    expect(needsCatalogRefresh({ ...aired, providerEpisodeCount: 3 }, NOW)).toBe(true);
    expect(needsCatalogRefresh({ ...aired, providerEpisodeCount: 1 }, NOW)).toBe(true);
  });

  it('fetches again when the next episode belongs to the season', () => {
    expect(needsCatalogRefresh({ ...aired, holdsNextEpisode: true }, NOW)).toBe(true);
  });

  it('fetches again while an episode has no date or had not aired when the catalog was fetched', () => {
    const withThird = (airDate: string | null, fetchedAt = aired.fetchedAt) => ({
      ...aired,
      fetchedAt,
      episodes: [...aired.episodes, episode(3, airDate)],
      providerEpisodeCount: 3,
    });
    expect(needsCatalogRefresh(withThird(null), NOW)).toBe(true);
    expect(needsCatalogRefresh(withThird('2027-01-09'), NOW)).toBe(true);
    expect(needsCatalogRefresh(withThird('2026-12-05'), NOW)).toBe(true);
    expect(needsCatalogRefresh(withThird('2026-12-01'), NOW)).toBe(false);
    expect(needsCatalogRefresh(withThird('2026-12-05', '2026-12-06T08:00:00.000Z'), NOW)).toBe(
      false,
    );
  });

  it('never fetches a catalog fetched in the last 12 hours', () => {
    const recent = { ...aired, providerEpisodeCount: 3, holdsNextEpisode: true };
    expect(needsCatalogRefresh({ ...recent, fetchedAt: '2026-12-10T22:00:01.000Z' }, NOW)).toBe(
      false,
    );
    expect(needsCatalogRefresh({ ...recent, fetchedAt: '2026-12-10T22:00:00.000Z' }, NOW)).toBe(
      true,
    );
  });
});
