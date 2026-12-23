import {
  readViewings,
  type EpisodeSource,
  type MediaStatus,
  type Season,
  type TitleFriend,
  type Viewing,
} from '@metrack/domain';
import { imageSrc } from '@metrack/site';
import { emptySeason } from '../../media/emptyEntities.js';
import type { CurrentSeries } from '../repositories/CurrentSeries.js';
import type { FriendSeries } from '../repositories/FriendSeries.js';
import type { SeasonCatalog } from '../repositories/SeasonCatalog.js';
import type { SeasonWatches } from '../repositories/SeasonWatches.js';
import type { SeriesTracking } from '../repositories/SeriesTracking.js';
import type { Row } from './Row.js';
import { num, parseViewings, text } from './rowMapping.js';

type SeasonValues = [
  id: number,
  number: number,
  firstAirDate: string | null,
  episodeCount: number | null,
  status: MediaStatus,
  pendingReview: number,
  watchedCount: number,
  skippedCount: number,
  rewatches: string | null,
];

function seasonsFromJson(value: unknown, seriesId: number): Season[] {
  return (JSON.parse(String(value)) as SeasonValues[]).map(
    ([
      id,
      number,
      firstAirDate,
      episodeCount,
      status,
      pending,
      watchedCount,
      skippedCount,
      rewatches,
    ]) => ({
      ...emptySeason(),
      id,
      seriesId,
      number,
      firstAirDate,
      episodeCount,
      status,
      pendingReview: pending === 1,
      watchedCount,
      skippedCount,
      rewatches: rewatches === null ? [] : parseViewings(rewatches),
    }),
  );
}

function trackingFromRow(row: Row, userId: number): SeriesTracking {
  const seriesId = Number(row.series_id);
  return {
    userId,
    seriesId,
    seasons: () => seasonsFromJson(row.seasons, seriesId),
    nextAirDate: text(row.next_episode_air_date),
  };
}

function friendFromRow(row: Row): TitleFriend['person'] {
  const handle = String(row.handle);
  return {
    id: Number(row.id),
    name: String(row.name),
    handle,
    avatar: imageSrc(text(row.avatar), handle, 'thumb'),
  };
}

export function friendEntryFromRow(row: Row): TitleFriend {
  return {
    person: friendFromRow(row),
    progress: null,
    status: String(row.status) as MediaStatus,
    rating: num(row.rating),
  };
}

export function friendSeriesFromRow(row: Row): FriendSeries {
  return { ...trackingFromRow(row, Number(row.id)), person: friendFromRow(row) };
}

export function currentSeriesFromRow(row: Row): CurrentSeries {
  return {
    ...trackingFromRow(row, Number(row.user_id)),
    title: String(row.title),
    cover: imageSrc(text(row.cover), String(row.handle), 'thumb'),
  };
}

export function seasonCatalogFromRow(row: Row): SeasonCatalog {
  const [numbers, airDates, tmdbIds] = JSON.parse(String(row.episodes)) as [
    number[],
    (string | null)[],
    (number | null)[],
  ];
  return {
    seasonId: Number(row.season_id),
    source: String(row.source) as EpisodeSource,
    episodes: numbers.map((number, index) => ({
      number,
      airDate: airDates[index] ?? null,
      tmdbId: tmdbIds[index] ?? null,
      title: null,
      runtime: null,
      overview: null,
      stillPath: null,
    })),
  };
}

const UNDATED: Viewing[] = [];

export function seasonWatchesFromRow(row: Row): SeasonWatches {
  const values = JSON.parse(text(row.watched) ?? '[]') as unknown[];
  return {
    userId: Number(row.user_id),
    seriesId: Number(row.series_id),
    viewings: values.map((value) => {
      if (value === 0) return null;
      return Array.isArray(value) ? readViewings(value) : UNDATED;
    }),
    skipped: JSON.parse(String(row.skipped)) as string[],
  };
}
