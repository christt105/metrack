import type { EntryComment, ReactionCounts } from '@metrack/domain';
import { imageSrc } from '@metrack/site';
import type { EntryThread } from '../repositories/EntryThread.js';
import type { ExportedComment } from '../repositories/ExportedComment.js';
import type { ExportedReaction } from '../repositories/ExportedReaction.js';
import type { StoredComment } from '../repositories/StoredComment.js';
import type { Row } from './Row.js';
import { text } from './rowMapping.js';

export function commentFromRow(row: Row, viewer: number | null): EntryComment {
  const handle = text(row.author_handle);
  const own = Number(row.author_id) === viewer;
  return {
    id: Number(row.id),
    author: {
      name: String(row.author_name),
      handle,
      avatar: handle === null ? null : imageSrc(text(row.author_avatar), handle, 'thumb'),
    },
    body: String(row.body),
    createdAt: String(row.created_at),
    editedAt: text(row.edited_at),
    own,
    removable: own || Number(row.owner_id) === viewer,
  };
}

export function threadFromRows(
  rows: readonly Row[],
  viewer: number | null,
): EntryThread | undefined {
  const [first] = rows;
  if (!first) return undefined;
  const handle = String(first.owner_handle);
  return {
    owner: {
      id: Number(first.owner_id),
      name: String(first.owner_name),
      handle,
      avatar: imageSrc(text(first.owner_avatar), handle, 'thumb'),
    },
    language: first.language === 'en' ? 'en' : 'es',
    comments: rows
      .filter((row) => row.id !== null && (!Number(row.author_leaving) || row.author_id === viewer))
      .map((row) => commentFromRow(row, viewer)),
    reactions: JSON.parse(String(first.reactions)) as ReactionCounts,
    myReaction: text(first.my_reaction) as EntryThread['myReaction'],
  };
}

export function storedCommentFromRow(row: Row, viewer: number): StoredComment {
  return {
    authorId: Number(row.author_id),
    ownerId: Number(row.owner_id),
    collection: row.collection as StoredComment['collection'],
    itemId: Number(row.item_id),
    comment: commentFromRow(row, viewer),
  };
}

export function exportedCommentFromRow(row: Row): ExportedComment {
  return {
    id: Number(row.id),
    ownerId: Number(row.owner_id),
    collection: row.collection as ExportedComment['collection'],
    itemId: Number(row.item_id),
    body: String(row.body),
    createdAt: String(row.created_at),
    editedAt: text(row.edited_at),
  };
}

export function exportedReactionFromRow(row: Row): ExportedReaction {
  return {
    ownerId: Number(row.owner_id),
    collection: row.collection as ExportedReaction['collection'],
    itemId: Number(row.item_id),
    emoji: row.emoji as ExportedReaction['emoji'],
    createdAt: String(row.created_at),
  };
}
