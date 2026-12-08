import { describe, expect, it } from 'vitest';
import type { MediaSummary } from '@metrack/domain';
import { buildCards } from '../src/logic/buildCards';

function summary(
  partial: Partial<MediaSummary> & Pick<MediaSummary, 'type' | 'id' | 'title'>,
): MediaSummary {
  return {
    subtitle: null,
    releaseDate: null,
    cover: null,
    banner: null,
    status: null,
    rating: null,
    startedAt: null,
    finishedAt: null,
    seriesId: null,
    seriesTitle: null,
    seasonCount: null,
    seasonNumber: null,
    pendingReview: false,
    watching: false,
    allAchievements: false,
    ...partial,
  };
}

const items: MediaSummary[] = [
  summary({ type: 'movie', id: 1, title: 'Heat', status: 'completed', rating: 9 }),
  summary({ type: 'series', id: 2, title: 'Dan Da Dan', seasonCount: 1 }),
  summary({
    type: 'season',
    id: 20,
    title: 'Season 1',
    seriesId: 2,
    seriesTitle: 'Dan Da Dan',
    status: 'in_progress',
    rating: 8,
  }),
  summary({ type: 'series', id: 3, title: 'Frieren', seasonCount: 2 }),
  summary({
    type: 'season',
    id: 30,
    title: 'Season 1',
    seriesId: 3,
    seriesTitle: 'Frieren',
    seasonNumber: 1,
    status: 'completed',
  }),
  summary({
    type: 'season',
    id: 31,
    title: 'Season 2',
    seriesId: 3,
    seriesTitle: 'Frieren',
    seasonNumber: 2,
    status: 'planned',
  }),
];

describe('buildCards', () => {
  it('shows a single-season series as one card with the season tracking', () => {
    const cards = buildCards(items, '');
    const card = cards.find((c) => c.title === 'Dan Da Dan');
    expect(card).toMatchObject({
      type: 'series',
      id: 2,
      status: 'in_progress',
      rating: 8,
      seasonCount: 1,
    });
    expect(cards.filter((c) => c.title === 'Dan Da Dan')).toHaveLength(1);
  });

  it('carries a pending season review onto its single-season series card', () => {
    const pending = items.map((item) =>
      item.type === 'season' && item.id === 20 ? { ...item, pendingReview: true } : item,
    );
    const card = buildCards(pending, '').find((c) => c.title === 'Dan Da Dan');
    expect(card?.pendingReview).toBe(true);
  });

  it('places the single-season card by series position, or by season position for rating sorts', () => {
    const rows = [items[1]!, items[2]!, items[0]!];
    expect(buildCards(rows, '', 'title').map((c) => c.key)).toEqual(['series-2', 'movie-1']);
    expect(buildCards(rows, '', 'rating').map((c) => c.key)).toEqual(['series-2', 'movie-1']);
    const reordered = [items[0]!, items[2]!, items[1]!];
    expect(buildCards(reordered, '', 'rating').map((c) => c.key)).toEqual(['movie-1', 'series-2']);
    expect(buildCards([items[0]!, items[1]!, items[2]!], '', 'title').map((c) => c.key)).toEqual([
      'movie-1',
      'series-2',
    ]);
  });

  it('shows each season of a multi-season series as its own numbered card', () => {
    const cards = buildCards(items, '');
    expect(cards.map((c) => c.key)).toEqual(['movie-1', 'series-2', 'season-30', 'season-31']);
    expect(cards[2]).toMatchObject({
      type: 'season',
      id: 30,
      title: 'Frieren',
      seasonNumber: 1,
      status: 'completed',
    });
    expect(cards[3]).toMatchObject({ title: 'Frieren', seasonNumber: 2, status: 'planned' });
  });

  it('keeps the series card when its season rows are not in the list', () => {
    const noSeasons = items.filter((item) => item.id !== 30 && item.id !== 31);
    expect(buildCards(noSeasons, '').map((c) => c.key)).toContain('series-3');
  });

  it('keeps a series without seasons as a series card', () => {
    const bare = [summary({ type: 'series', id: 9, title: 'Empty', seasonCount: 0 })];
    expect(buildCards(bare, '').map((c) => c.key)).toEqual(['series-9']);
  });

  it('places season cards by their own row for the recent sort, so an old season keeps its own place', () => {
    const rows = [items[3]!, items[5]!, items[0]!, items[4]!];
    expect(buildCards(rows, '', 'recent').map((c) => c.key)).toEqual([
      'season-31',
      'movie-1',
      'season-30',
    ]);
  });

  it('groups the seasons of a series in season order at the series row for the title sort', () => {
    const rows = [items[0]!, items[5]!, items[3]!, items[4]!];
    expect(buildCards(rows, '', 'title').map((c) => c.key)).toEqual([
      'movie-1',
      'season-30',
      'season-31',
    ]);
  });

  it('carries the pending review of one season only onto that season card', () => {
    const pending = items.map((item) => (item.id === 31 ? { ...item, pendingReview: true } : item));
    const cards = buildCards(pending, '');
    expect(cards.find((c) => c.id === 31)?.pendingReview).toBe(true);
    expect(cards.find((c) => c.id === 30)?.pendingReview).toBe(false);
  });

  it('lists every season on its own for the season filter', () => {
    expect(buildCards(items, 'season').map((c) => c.id)).toEqual([20, 30, 31]);
  });

  it('keeps only series cards for the series filter', () => {
    expect(buildCards(items, 'series').map((c) => c.key)).toEqual(['series-2', 'series-3']);
    expect(buildCards(items, 'series').find((c) => c.id === 3)?.seasonNumber).toBeNull();
  });

  it('keeps a single-season series visible when its season row is missing', () => {
    const lone = items.filter((item) => item.id !== 20);
    expect(buildCards(lone, '').map((c) => c.key)).toContain('series-2');
  });

  it('filters by a plain type', () => {
    expect(buildCards(items, 'movie').map((c) => c.id)).toEqual([1]);
  });
});
