import {
  readViewings,
  type Episode,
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
import type { ViewedSeason } from '../repositories/ViewedSeason.js';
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
  finishedAt: string | null,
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
      finishedAt,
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
      finishedAt,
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
    lastActivityAt: text(row.last_activity_at),
  };
}

type EpisodeLists = [numbers: number[], airDates: (string | null)[], tmdbIds: (number | null)[]];

function episodesFromLists([numbers, airDates, tmdbIds]: EpisodeLists): Episode[] {
  return numbers.map((number, index) => ({
    number,
    airDate: airDates[index] ?? null,
    tmdbId: tmdbIds[index] ?? null,
    title: null,
    runtime: null,
    overview: null,
    stillPath: null,
  }));
}

export function seasonCatalogFromRow(row: Row): SeasonCatalog {
  return {
    seasonId: Number(row.season_id),
    source: String(row.source) as EpisodeSource,
    episodes: episodesFromLists(JSON.parse(String(row.episodes)) as EpisodeLists),
  };
}

const UNDATED: Viewing[] = [];

function viewingsFromList(values: readonly unknown[]): (Viewing[] | null)[] {
  return values.map((value) => {
    if (value === 0) return null;
    return Array.isArray(value) ? readViewings(value) : UNDATED;
  });
}

export function seasonWatchesFromRow(row: Row): SeasonWatches {
  return {
    userId: Number(row.user_id),
    seriesId: Number(row.series_id),
    viewings: viewingsFromList(JSON.parse(text(row.watched) ?? '[]') as unknown[]),
    skipped: JSON.parse(String(row.skipped)) as string[],
  };
}

export function viewedSeasonFromRow(row: Row): ViewedSeason {
  const [viewedOn, episodes, viewings] = JSON.parse(String(row.season)) as (string | null)[];
  return {
    seriesId: Number(row.series_id),
    seasonId: Number(row.season_id),
    skipped: JSON.parse(text(row.skipped) ?? '[]') as string[],
    viewedOn: viewedOn ?? text(row.viewed_on),
    catalog: () =>
      row.source === null || !episodes
        ? null
        : {
            source: String(row.source) as EpisodeSource,
            episodes: episodesFromLists(JSON.parse(episodes) as EpisodeLists),
          },
    viewings: () => viewingsFromList(JSON.parse(viewings ?? '[]') as unknown[]),
  };
}
