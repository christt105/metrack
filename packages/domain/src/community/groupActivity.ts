import type { ActivityGroup } from './ActivityGroup.js';
import type { ActivityRow } from './ActivityRow.js';

const actionOrder = { episodes: 0, finished: 1, reviewed: 2 };

export function groupActivity(rows: readonly ActivityRow[]): ActivityGroup[] {
  const groups = new Map<string, ActivityGroup>();
  for (const row of rows) {
    const collection = row.seriesId === null ? row.collection : 'series';
    const itemId = row.seriesId ?? row.itemId;
    const key = `${row.person.id}:${row.day}:${collection}:${itemId}`;
    const group = groups.get(key) ?? {
      person: row.person,
      collection,
      itemId,
      title: row.title,
      cover: row.cover,
      day: row.day,
      actions: [],
    };
    const start = row.episodes[0];
    const end = row.episodes.at(-1);
    const range =
      start !== undefined &&
      end !== undefined &&
      row.episodes.length === row.episodeCount &&
      end - start + 1 === row.episodeCount;
    group.actions.push({
      kind: row.kind,
      season: row.seasonNumber,
      episodeCount: row.episodeCount,
      range: range ? [start, end] : null,
    });
    groups.set(key, group);
  }
  return [...groups.values()].map((group) => ({
    ...group,
    actions: group.actions.sort(
      (a, b) => actionOrder[a.kind] - actionOrder[b.kind] || (a.season ?? 0) - (b.season ?? 0),
    ),
  }));
}
