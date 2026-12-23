import { episodeKey } from '../episodeKey.js';
import type { EpisodeWatches } from '../EpisodeWatches.js';
import { hasAired } from '../hasAired.js';
import { isDone } from '../isDone.js';
import { isSeriesActive } from '../isSeriesActive.js';
import { buildNextEpisodeRow } from '../next/buildNextEpisodeRow.js';
import { toSeasonEpisodeItem } from '../toSeasonEpisodeItem.js';
import type { FriendProgressInput } from './FriendProgressInput.js';
import { needsEpisodeWatches } from './needsEpisodeWatches.js';
import type { SeriesProgress } from './SeriesProgress.js';
import type { SeriesProgressState } from './SeriesProgressState.js';

const NO_SERIES = { id: 0, title: '', cover: null, banner: null };

/** Episodes given to the next-episode list at a time, so a season of a thousand is not built whole. */
const WINDOW = 50;

function isWatched({ viewings, plan, catalogs }: FriendProgressInput, index: number): boolean {
  const own = viewings[index];
  const episode = catalogs.get(plan.season.id)?.episodes[index];
  if (!own || !episode) return false;
  const start = plan.pick?.rewatchStart ?? null;
  if (own.length === 0) return start === null;
  return isDone(toSeasonEpisodeItem(episode, plan.season.number, own, false, null), start);
}

/** The next episode as the next-episode list computes it, when it is out. */
function releasedEpisode(input: FriendProgressInput): number | null {
  const { plan, catalogs, today } = input;
  const { pick } = plan;
  if (!pick) return null;
  const { season, newSeason } = pick;
  const catalog = catalogs.get(season.id);
  const episodes = catalog?.episodes ?? [];
  const viewings = newSeason ? [] : input.viewings;
  const open = newSeason ? 0 : episodes.findIndex((_, index) => !isWatched(input, index));
  if (open < 0 && episodes.length > 0) return null;
  for (let from = Math.max(open, 0); from === 0 || from < episodes.length; from += WINDOW) {
    const shown = episodes.slice(from, from + WINDOW);
    const watches: EpisodeWatches = {};
    shown.forEach((episode, index) => {
      const own = viewings[from + index];
      if (own) watches[episodeKey(episode, season.number)] = [...own];
    });
    const row = buildNextEpisodeRow({
      series: NO_SERIES,
      pick,
      catalog: catalog && { ...catalog, episodes: shown },
      watches,
      skipped: input.skipped,
      filler: {},
      today,
      lastActivityAt: null,
      pinned: false,
      latestViewing: null,
      staleAfterDays: null,
    });
    if (row?.availability !== 'ready') continue;
    const airDate = row.episode.airDate ?? season.firstAirDate;
    return newSeason && (airDate === null || airDate > today) ? null : row.episode.number;
  }
  return null;
}

function lastWatched(input: FriendProgressInput, next: number | null): number | null {
  const { plan, today } = input;
  const { season } = plan;
  const episodes = input.catalogs.get(season.id)?.episodes ?? [];
  if (!needsEpisodeWatches(plan)) {
    if (episodes.length === 0) return season.episodeCount ?? (season.watchedCount || null);
    return episodes.findLast((episode) => hasAired(episode, today))?.number ?? null;
  }
  if (episodes.length === 0) return plan.pick?.rewatch ? null : season.watchedCount || null;
  const lastBefore = (end: number): number | undefined => {
    for (let index = end - 1; index >= 0; index -= 1) {
      if (isWatched(input, index)) return episodes[index]?.number;
    }
    return undefined;
  };
  const index = next === null ? 0 : episodes.findIndex((episode) => episode.number === next);
  return lastBefore(index) ?? lastBefore(episodes.length) ?? null;
}

/** Whether nothing more of the series is known to come, going by its stored seasons and air dates. */
function isOver({ plan, catalogs, nextAirDate, today }: FriendProgressInput): boolean {
  if (plan.pick || plan.announced) return false;
  let lastAirDate: string | null = null;
  for (const { airDate } of catalogs.get(plan.season.id)?.episodes ?? []) {
    if (airDate !== null && (lastAirDate === null || airDate > lastAirDate)) lastAirDate = airDate;
  }
  if (lastAirDate === null) return false;
  const nextEpisodeAirDate = nextAirDate !== null && nextAirDate >= today ? nextAirDate : null;
  return !isSeriesActive({ status: 'Ended', nextEpisodeAirDate, lastAirDate }, today);
}

function stateOf(input: FriendProgressInput, next: number | null): SeriesProgressState {
  const { season, pick, complete } = input.plan;
  if (!pick && (season.status === 'paused' || season.status === 'dropped')) return season.status;
  if (next !== null || pick?.rewatch || !complete) return 'watching';
  return isOver(input) ? 'finished' : 'caughtUp';
}

/**
 * How far someone is in a series: the next episode is the one the next-episode list gives, and the progress is the
 * last one watched before it. When an earlier season is not watched or is pending review, it only tells the
 * episode, never that everything is watched.
 */
export function friendProgress(input: FriendProgressInput): SeriesProgress {
  const { season, pick } = input.plan;
  const next = releasedEpisode(input);
  return {
    state: stateOf(input, next),
    season: season.number,
    episode: lastWatched(input, pick?.newSeason ? null : next),
    rewatch: pick?.rewatch ?? false,
  };
}
