import {
  activityFromEntry,
  activityFromWatches,
  communityDay,
  episodeKey,
  type Episode,
  type EpisodePlacement,
  type EpisodeWatches,
  type PlannedEpisodePosition,
} from '@metrack/domain';
import type { ActivityRecording } from './ActivityRecording.js';
import type { EpisodeActivityRecording } from './EpisodeActivityRecording.js';

export class ActivityRecorder {
  entry(
    before: Parameters<typeof activityFromEntry>[0],
    after: Parameters<typeof activityFromEntry>[1],
    now: Date,
    windowDays?: number,
  ): ActivityRecording {
    const updatedAt = now.toISOString();
    return {
      updatedAt,
      changes: activityFromEntry(before, after, communityDay(updatedAt), windowDays),
    };
  }

  watches(
    before: EpisodeWatches,
    after: EpisodeWatches,
    seasons: readonly { id: number; number: number; episodes: readonly Episode[] }[],
    now: Date,
    stored: Readonly<Record<string, EpisodePlacement>>,
    planned: readonly PlannedEpisodePosition[] = [],
    windowDays?: number,
  ): {
    activity: EpisodeActivityRecording[];
    positions?: Record<string, EpisodePlacement>;
  } {
    const placement = new Map<string, EpisodePlacement>();
    for (const season of seasons) {
      for (const episode of season.episodes) {
        const position = { seasonId: season.id, number: episode.number };
        placement.set(episodeKey(episode, season.number), position);
        placement.set(`s${season.number}e${episode.number}`, position);
      }
    }
    const byNumber = new Map(seasons.map((season) => [season.number, season.id]));
    const ids = new Set(byNumber.values());
    const fallback = new Map(Object.entries(stored));
    for (const { key, season, seasonId, number } of planned) {
      const id = seasonId === undefined ? byNumber.get(season) : seasonId;
      if (id !== undefined) fallback.set(key, { seasonId: id, number });
    }
    const positions: Record<string, EpisodePlacement> = {};
    for (const [key, position] of fallback) {
      if (placement.has(key) || !ids.has(position.seasonId)) continue;
      placement.set(key, position);
      if (Object.hasOwn(after, key)) positions[key] = position;
    }
    for (const key of [...Object.keys(before), ...Object.keys(after)]) {
      if (placement.has(key)) continue;
      const numbered = /^s(\d+)e(\d+)$/.exec(key);
      if (!numbered) continue;
      const seasonId = byNumber.get(Number(numbered[1]));
      if (seasonId !== undefined) placement.set(key, { seasonId, number: Number(numbered[2]) });
    }
    const updatedAt = now.toISOString();
    const changes = activityFromWatches(
      before,
      after,
      placement,
      communityDay(updatedAt),
      windowDays,
    );
    const activity = seasons.flatMap(({ id }) => {
      const entries = changes.filter((change) => change.itemId === id);
      return entries.length ? [{ seasonId: id, changes: entries, updatedAt }] : [];
    });
    return {
      activity,
      ...(JSON.stringify(positions) === JSON.stringify(stored) ? {} : { positions }),
    };
  }
}
