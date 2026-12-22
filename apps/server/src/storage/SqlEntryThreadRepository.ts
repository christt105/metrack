import type { ReactionEmoji } from '@metrack/domain';
import {
  exportedCommentFromRow,
  exportedReactionFromRow,
  storedCommentFromRow,
  threadFromRows,
} from './mapping/entryThreadRows.js';
import {
  addCommentSql,
  clearReactionSql,
  COMMENT_EXPORT_SQL,
  COMMENT_SQL,
  deleteCommentSql,
  editCommentSql,
  REACTION_EXPORT_SQL,
  setReactionSql,
  threadSql,
} from './mapping/entryThreadSql.js';
import { visibleOwnerSql } from './mapping/entryVisibilitySql.js';
import type { Row } from './mapping/Row.js';
import type { SqlValue } from './mapping/SqlValue.js';
import type { EntryAddress } from './repositories/EntryAddress.js';
import type { EntryThread } from './repositories/EntryThread.js';
import type { EntryThreadRepository } from './repositories/EntryThreadRepository.js';
import type { ExportedComment } from './repositories/ExportedComment.js';
import type { ExportedReaction } from './repositories/ExportedReaction.js';
import type { StoredComment } from './repositories/StoredComment.js';

export abstract class SqlEntryThreadRepository implements EntryThreadRepository {
  /** Runs one statement and answers the rows it selects or returns. */
  protected abstract run(sql: string, ...params: SqlValue[]): Promise<Row[]>;

  async thread(
    viewer: number | null,
    { handle, collection, itemId }: EntryAddress,
  ): Promise<EntryThread | undefined> {
    const rows = await this.run(
      threadSql(collection),
      itemId,
      viewer,
      itemId,
      viewer,
      handle,
      itemId,
      itemId,
    );
    return threadFromRows(rows, viewer);
  }

  async isVisible({ handle, collection, itemId }: EntryAddress): Promise<boolean> {
    return (await this.run(visibleOwnerSql(collection, 'handle'), handle, itemId)).length > 0;
  }

  async addComment(
    author: number,
    { handle, collection, itemId }: EntryAddress,
    body: string,
    createdAt: string,
    hourStart: string,
  ): Promise<number | undefined> {
    const [row] = await this.run(
      addCommentSql(collection),
      itemId,
      author,
      body,
      createdAt,
      handle,
      itemId,
      author,
      hourStart,
    );
    return row && Number(row.id);
  }

  async comment(viewer: number, id: number): Promise<StoredComment | undefined> {
    const [row] = await this.run(COMMENT_SQL, id);
    if (!row) return undefined;
    const stored = storedCommentFromRow(row, viewer);
    const owner = await this.run(
      visibleOwnerSql(stored.collection, 'id'),
      stored.ownerId,
      stored.itemId,
    );
    return owner.length > 0 ? stored : undefined;
  }

  async editComment(stored: StoredComment, body: string, editedAt: string): Promise<boolean> {
    const { collection, comment, authorId, ownerId, itemId } = stored;
    const sql = editCommentSql(collection);
    return (await this.run(sql, body, editedAt, comment.id, authorId, ownerId, itemId)).length > 0;
  }

  async deleteComment(viewer: number, stored: StoredComment): Promise<boolean> {
    const { collection, comment, ownerId, itemId } = stored;
    const sql = deleteCommentSql(collection);
    return (await this.run(sql, comment.id, viewer, viewer, ownerId, itemId)).length > 0;
  }

  async setReaction(
    author: number,
    { handle, collection, itemId }: EntryAddress,
    emoji: ReactionEmoji,
    createdAt: string,
  ): Promise<boolean> {
    const sql = setReactionSql(collection);
    return (await this.run(sql, itemId, author, emoji, createdAt, handle, itemId)).length > 0;
  }

  async clearReaction(author: number, entry: EntryAddress): Promise<void> {
    const { handle, collection, itemId } = entry;
    await this.run(clearReactionSql(collection), itemId, author, handle, itemId);
  }

  async commentsBy(author: number): Promise<ExportedComment[]> {
    return (await this.run(COMMENT_EXPORT_SQL, author)).map(exportedCommentFromRow);
  }

  async reactionsBy(author: number): Promise<ExportedReaction[]> {
    return (await this.run(REACTION_EXPORT_SQL, author)).map(exportedReactionFromRow);
  }
}
