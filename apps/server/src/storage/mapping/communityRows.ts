import { readViewings, type ActivityRow, type CommunityPerson } from '@metrack/domain';
import { imageSrc } from '@metrack/site';
import type { DatedEntry } from '../repositories/DatedEntry.js';
import type { StoredActivity } from '../repositories/StoredActivity.js';
import type { ExportedFollow } from '../repositories/ExportedFollow.js';
import type { Row } from './Row.js';
import { num, text } from './rowMapping.js';

export function personFromRow(row: Row): CommunityPerson {
  const handle = String(row.handle);
  return {
    id: Number(row.id),
    name: String(row.name),
    handle,
    avatar: imageSrc(text(row.avatar), handle, 'thumb'),
    following: Boolean(row.following),
    followsYou: Boolean(row.follows_you),
    notify: Boolean(row.notify),
  };
}

export function datedEntryFromRow(row: Row): DatedEntry {
  return {
    id: Number(row.id),
    version: row.version as DatedEntry['version'],
    finishedAt: text(row.finished_at),
    rewatches: readViewings(JSON.parse(String(row.rewatches)) as unknown[]),
  };
}

export function followFromRow(row: Row): ExportedFollow {
  return {
    userId: Number(row.followee_id),
    createdAt: String(row.created_at),
    notify: Boolean(row.notify),
  };
}

export function storedActivityFromRow(row: Row): StoredActivity {
  return {
    kind: row.kind as StoredActivity['kind'],
    collection: row.collection as StoredActivity['collection'],
    itemId: Number(row.item_id),
    day: String(row.day),
    episodeCount: Number(row.episode_count),
    episodes: JSON.parse(String(row.episodes)) as number[],
    updatedAt: String(row.updated_at),
  };
}

export function activityFromRow(row: Row): ActivityRow {
  const { id, name, handle, avatar } = personFromRow({ ...row, id: row.user_id });
  const { kind, collection, itemId, day, episodeCount, episodes } = storedActivityFromRow(row);
  return {
    person: { id, name, handle, avatar },
    kind,
    collection,
    itemId,
    day,
    episodeCount,
    episodes,
    title: String(row.title),
    cover: imageSrc(text(row.cover), handle, 'thumb'),
    seriesId: num(row.series_id),
    seasonNumber: num(row.season_number),
  };
}
