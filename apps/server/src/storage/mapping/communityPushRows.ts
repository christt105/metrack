import type { ActivityRow, Language } from '@metrack/domain';
import { imageSrc } from '@metrack/site';
import type { EntryTitle } from '../repositories/EntryTitle.js';
import type { FeedbackItem } from '../repositories/FeedbackItem.js';
import { activityFromRow } from './communityRows.js';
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

export function pushActivityFromRow(row: Row): ActivityRow {
  return {
    ...activityFromRow(row),
    cover: imageSrc(text(row.cover), String(row.handle), 'cover'),
  };
}
