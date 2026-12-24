import type { Language } from '@metrack/domain';
import { imageSrc } from '@metrack/site';
import type { DueActivityRow } from '../repositories/DueActivityRow.js';
import type { EntryTitle } from '../repositories/EntryTitle.js';
import type { FeedbackItem } from '../repositories/FeedbackItem.js';
import type { Row } from './Row.js';
import { num, text } from './rowMapping.js';

export function pushLanguageFromRow(row: Row): Language {
  return row.language === 'en' ? 'en' : 'es';
}

export function feedbackFromRow(row: Row): FeedbackItem {
  return {
    kind: row.kind as FeedbackItem['kind'],
    commentId: num(row.comment_id),
    owner: {
      id: Number(row.owner_id),
      name: String(row.owner_name),
      handle: String(row.owner_handle),
    },
    collection: row.collection as FeedbackItem['collection'],
    itemId: Number(row.item_id),
    author: { id: Number(row.author_id), name: String(row.author_name) },
    body: text(row.body),
    emoji: text(row.emoji) as FeedbackItem['emoji'],
    createdAt: String(row.created_at),
  };
}

export function entryTitleFromRow(row: Row, handle: string): EntryTitle {
  return {
    title: String(row.title),
    season: num(row.season),
    cover: imageSrc(text(row.cover), handle, 'cover'),
  };
}

export function pushActivityFromRow(row: Row): DueActivityRow {
  return {
    kind: row.kind as DueActivityRow['kind'],
    collection: row.collection as DueActivityRow['collection'],
    itemId: Number(row.item_id),
    seriesId: num(row.series_id),
    seasonNumber: num(row.season_number),
    title: String(row.title),
    cover: imageSrc(text(row.cover), String(row.handle), 'cover'),
    episodeCount: Number(row.episode_count),
    episodes: JSON.parse(String(row.episodes)) as number[],
  };
}
