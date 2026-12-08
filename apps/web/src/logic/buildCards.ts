import type { MediaSortField, MediaSummary } from '@metrack/domain';

const SEASON_ANCHORED_SORTS: readonly MediaSortField[] = [
  'recent',
  'rating',
  'startedAt',
  'finishedAt',
  'releaseDate',
];

export type CardTypeFilter = '' | 'movie' | 'series' | 'season' | 'videogame' | 'book';

/**
 * One tile of the library. A series with a single season is one card carrying that season's tracking;
 * a season of a multi-season series is a card of its own, titled with the series and numbered.
 */
export interface LibraryCard {
  key: string;
  type: MediaSummary['type'];
  id: number;
  title: string;
  subtitle: string | null;
  cover: string | null;
  banner: string | null;
  status: MediaSummary['status'];
  rating: number | null;
  seasonCount: number | null;
  seasonNumber: number | null;
  pendingReview: boolean;
  watching: boolean;
  allAchievements: boolean;
}

export function toCard(item: MediaSummary): LibraryCard {
  return {
    key: `${item.type}-${item.id}`,
    type: item.type,
    id: item.id,
    title: item.title,
    subtitle: item.subtitle,
    cover: item.cover,
    banner: item.banner,
    status: item.status,
    rating: item.rating,
    seasonCount: item.seasonCount,
    seasonNumber: null,
    pendingReview: item.pendingReview,
    watching: item.watching,
    allAchievements: item.allAchievements,
  };
}

function singleSeasonCard(item: MediaSummary): LibraryCard {
  return {
    ...toCard(item),
    key: `series-${item.seriesId}`,
    type: 'series',
    id: item.seriesId as number,
    title: item.seriesTitle ?? item.title,
    subtitle: null,
    seasonCount: 1,
  };
}

/** A season of a multi-season series as a card: the series title, the season's number and its own tracking and poster. */
export function seasonCard(item: MediaSummary): LibraryCard {
  if (item.seasonNumber === null || item.seriesTitle === null) return toCard(item);
  return {
    ...toCard(item),
    title: item.seriesTitle,
    subtitle: null,
    seasonNumber: item.seasonNumber,
  };
}

/**
 * Turns the combined list into library cards. The unfiltered view shows each season of a multi-season
 * series as its own card, a single-season series as one card with its season's tracking, and a series
 * whose season rows are not in the list as the series card. The `series` filter shows one card per
 * series (a single-season one carrying its season's tracking) and the `season` filter every season
 * under its own title. Tracking sorts (recent, rating, dates, release) place a season card where its
 * own row sorts; the other sorts (title, id) group a series' seasons, in season order, where the
 * series row sorts.
 */
export function buildCards(
  items: MediaSummary[],
  filter: CardTypeFilter,
  sort: MediaSortField = 'recent',
): LibraryCard[] {
  if (filter === 'season') return items.filter((item) => item.type === 'season').map(toCard);

  const seasonCount = new Map<number, number>();
  for (const item of items) {
    if (item.type !== 'series') continue;
    seasonCount.set(item.id, item.seasonCount ?? 0);
  }
  const seasonsOf = new Map<number, MediaSummary[]>();
  for (const item of items) {
    if (item.type !== 'season' || item.seriesId === null) continue;
    const list = seasonsOf.get(item.seriesId) ?? [];
    list.push(item);
    seasonsOf.set(item.seriesId, list);
  }
  const isSingle = (seriesId: number | null): boolean =>
    seriesId !== null && seasonCount.get(seriesId) === 1 && seasonsOf.has(seriesId);
  const isMulti = (seriesId: number | null): boolean =>
    seriesId !== null && (seasonCount.get(seriesId) ?? 0) > 1 && seasonsOf.has(seriesId);
  const splitSeasons = filter === '';
  const anchorOnSeason = SEASON_ANCHORED_SORTS.includes(sort);

  const cards: LibraryCard[] = [];
  for (const item of items) {
    if (item.type === 'season') {
      if (isSingle(item.seriesId)) {
        if (anchorOnSeason) cards.push(singleSeasonCard(item));
      } else if (splitSeasons && isMulti(item.seriesId) && anchorOnSeason) {
        cards.push(seasonCard(item));
      }
      continue;
    }
    if (item.type === 'series') {
      if (isSingle(item.id)) {
        const season = seasonsOf.get(item.id)?.[0];
        if (!anchorOnSeason && season) cards.push(singleSeasonCard(season));
      } else if (splitSeasons && isMulti(item.id)) {
        if (!anchorOnSeason) {
          const seasons = [...(seasonsOf.get(item.id) ?? [])].sort(
            (a, b) => (a.seasonNumber ?? 0) - (b.seasonNumber ?? 0),
          );
          cards.push(...seasons.map(seasonCard));
        }
      } else {
        cards.push(toCard(item));
      }
      continue;
    }
    cards.push(toCard(item));
  }
  return filter === '' ? cards : cards.filter((card) => card.type === filter);
}
