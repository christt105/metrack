import type { EpisodeWatches } from '../EpisodeWatches.js';
import type { ActivityChange } from './ActivityChange.js';
import type { EpisodePlacement } from './EpisodePlacement.js';
import { ACTIVITY_RETENTION_DAYS, ACTIVITY_WINDOW_DAYS, shiftDay } from './communityDays.js';

function watchesByDay(
  watches: EpisodeWatches,
  placement: ReadonlyMap<string, EpisodePlacement>,
  firstDay: string,
  today: string,
) {
  const result = new Map<
    string,
    { day: string; seasonId: number; episodes: Map<string, number | null> }
  >();
  for (const [key, viewings] of Object.entries(watches)) {
    const episode = placement.get(key);
    if (!episode) continue;
    for (const { finishedAt: day, abandonedAt } of viewings) {
      if (!day || abandonedAt || day < firstDay || day > today) continue;
      const group = `${episode.seasonId}:${day}`;
      const row = result.get(group) ?? {
        day,
        seasonId: episode.seasonId,
        episodes: new Map<string, number | null>(),
      };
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
): (ActivityChange & { itemId: number })[] {
  const firstDay = shiftDay(today, 1 - ACTIVITY_WINDOW_DAYS);
  const oldest = shiftDay(today, -ACTIVITY_RETENTION_DAYS);
  const previous = watchesByDay(before, placement, oldest, today);
  const current = watchesByDay(after, placement, oldest, today);
  const changes: (ActivityChange & { itemId: number })[] = [];
  for (const [group, { day, seasonId, episodes }] of current) {
    const old = previous.get(group)?.episodes;
    if (day < firstDay && !old) continue;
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
  for (const [group, { day, seasonId }] of previous) {
    if (!current.has(group)) changes.push({ itemId: seasonId, kind: 'episodes', day, value: null });
  }
  return changes;
}
