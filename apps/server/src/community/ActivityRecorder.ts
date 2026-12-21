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
  ): ActivityRecording {
    const updatedAt = now.toISOString();
    return { updatedAt, changes: activityFromEntry(before, after, communityDay(updatedAt)) };
  }

  watches(
    before: EpisodeWatches,
    after: EpisodeWatches,
    seasons: readonly { id: number; number: number; episodes: readonly Episode[] }[],
    now: Date,
    positions: readonly PlannedEpisodePosition[] = [],
  ): EpisodeActivityRecording[] {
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
    for (const { key, season, seasonId, number } of positions) {
      const id = seasonId === undefined ? byNumber.get(season) : seasonId;
      if (id !== undefined && ids.has(id)) placement.set(key, { seasonId: id, number });
    }
    for (const key of [...Object.keys(before), ...Object.keys(after)]) {
      if (placement.has(key)) continue;
      const numbered = /^s(\d+)e(\d+)$/.exec(key);
      if (!numbered) continue;
      const seasonId = byNumber.get(Number(numbered[1]));
      if (seasonId !== undefined) placement.set(key, { seasonId, number: Number(numbered[2]) });
    }
    const updatedAt = now.toISOString();
    const changes = activityFromWatches(before, after, placement, communityDay(updatedAt));
    return seasons.flatMap(({ id }) => {
      const entries = changes.filter((change) => change.itemId === id);
      return entries.length ? [{ seasonId: id, changes: entries, updatedAt }] : [];
    });
  }
}
