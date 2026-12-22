import type { EpisodeWatches } from '../EpisodeWatches.js';
import type { ActivityChange } from './ActivityChange.js';
import type { EpisodePlacement } from './EpisodePlacement.js';
import { ACTIVITY_RETENTION_DAYS, ACTIVITY_WINDOW_DAYS, shiftDay } from './communityDays.js';

function watchesByDay(
  watches: EpisodeWatches,
  placement: ReadonlyMap<string, EpisodePlacement>,
  firstDay: string,
  lastDay: string,
) {
  const result = new Map<
    string,
    { day: string; seasonId: number; episodes: Map<string, number | null>; abandoned: boolean }
  >();
  for (const [key, viewings] of Object.entries(watches)) {
    const episode = placement.get(key);
    if (!episode) continue;
    for (const { finishedAt: day, abandonedAt } of viewings) {
      if (!day || day < firstDay || day > lastDay) continue;
      const group = `${episode.seasonId}:${day}`;
      const row = result.get(group) ?? {
        day,
        seasonId: episode.seasonId,
        episodes: new Map<string, number | null>(),
        abandoned: false,
      };
      if (abandonedAt) row.abandoned = true;
      else
        row.episodes.set(
          episode.number === null ? `key:${key}` : String(episode.number),
          episode.number,
        );
      result.set(group, row);
    }
  }
  return result;
}

export function activityFromWatches(
  before: EpisodeWatches,
  after: EpisodeWatches,
  placement: ReadonlyMap<string, EpisodePlacement>,
  today: string,
  windowDays = ACTIVITY_WINDOW_DAYS,
): (ActivityChange & { itemId: number })[] {
  const firstDay = shiftDay(today, 1 - windowDays);
  const oldest = shiftDay(today, -ACTIVITY_RETENTION_DAYS);
  const lastDay = shiftDay(today, 1);
  const previous = watchesByDay(before, placement, oldest, lastDay);
  const current = watchesByDay(after, placement, oldest, lastDay);
  const changes: (ActivityChange & { itemId: number })[] = [];
  for (const [group, { day, seasonId, episodes }] of current) {
    const previousDay = previous.get(group);
    const old = previousDay?.episodes;
    if (episodes.size === 0 || (day < firstDay && previousDay === undefined)) continue;
    if (old?.size === episodes.size && [...episodes.keys()].every((key) => old.has(key))) continue;
    changes.push({
      itemId: seasonId,
      kind: 'episodes',
      day,
      ...(day < firstDay ? { updateOnly: true } : {}),
      value: {
        episodeCount: episodes.size,
        episodes: [...episodes.values()].filter((number) => number !== null).sort((a, b) => a - b),
      },
    });
  }
  for (const [group, { day, seasonId, episodes }] of previous) {
    const next = current.get(group);
    if (episodes.size > 0 && !next?.episodes.size)
      changes.push({
        itemId: seasonId,
        kind: 'episodes',
        day,
        value: null,
        ...(next?.abandoned ? { keepForUndo: true } : {}),
      });
  }
  return changes;
}
