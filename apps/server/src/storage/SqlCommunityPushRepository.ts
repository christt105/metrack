import {
  entryTitleFromRow,
  feedbackFromRow,
  pushActivityFromRow,
  pushLanguageFromRow,
} from './mapping/communityPushRows.js';
import {
  entryTitleSql,
  MARK_ACTIVITY_SQL,
  MARK_COMMENTS_SQL,
  MARK_FOLLOWS_SQL,
  MARK_REACTIONS_SQL,
  MARK_THREADS_SQL,
  NEXT_ACTIVITY_SQL,
  NEXT_FEEDBACK_SQL,
} from './mapping/communityPushSql.js';
import type { Row } from './mapping/Row.js';
import type { SqlValue } from './mapping/SqlValue.js';
import type { CommunityPushRepository } from './repositories/CommunityPushRepository.js';
import type { DueActivity } from './repositories/DueActivity.js';
import type { DueActivityLimits } from './repositories/DueActivityLimits.js';
import type { DueFeedback } from './repositories/DueFeedback.js';
import type { EntryTitle } from './repositories/EntryTitle.js';
import type { FeedbackItem } from './repositories/FeedbackItem.js';

export abstract class SqlCommunityPushRepository implements CommunityPushRepository {
  protected abstract read(sql: string, ...params: SqlValue[]): Promise<Row[]>;
  protected abstract write(sql: string, ...params: SqlValue[]): Promise<void>;

  async nextFeedback(oldest: string): Promise<DueFeedback | undefined> {
    const rows = await this.read(NEXT_FEEDBACK_SQL, oldest);
    const [first] = rows;
    return (
      first && {
        userId: Number(first.user_id),
        language: pushLanguageFromRow(first),
        items: rows.map(feedbackFromRow),
      }
    );
  }

  async title({ owner, collection, itemId }: FeedbackItem): Promise<EntryTitle | undefined> {
    const [row] = await this.read(entryTitleSql(collection), owner.id, itemId);
    return row && entryTitleFromRow(row, owner.handle);
  }

  async markFeedback(userId: number, items: readonly FeedbackItem[], at: string): Promise<void> {
    const comments = items.flatMap((item) => (item.kind === 'comment' ? [item.commentId] : []));
    const reactions = items.flatMap(({ kind, collection, itemId, author }) =>
      kind === 'reaction' ? [[collection, itemId, author.id]] : [],
    );
    const lastInThreads = items.findLast(({ kind }) => kind === 'thread')?.createdAt;
    if (comments.length > 0) await this.write(MARK_COMMENTS_SQL, at, JSON.stringify(comments));
    if (reactions.length > 0) {
      await this.write(MARK_REACTIONS_SQL, at, userId, JSON.stringify(reactions));
    }
    if (lastInThreads !== undefined) await this.write(MARK_THREADS_SQL, userId, lastInThreads);
  }

  async nextActivity(limits: DueActivityLimits): Promise<DueActivity | undefined> {
    const { oldest, settled, personBefore, userBefore, today } = limits;
    const rows = await this.read(
      NEXT_ACTIVITY_SQL,
      oldest,
      settled,
      personBefore,
      userBefore,
      today,
    );
    const [first] = rows;
    return (
      first && {
        userId: Number(first.follower_id),
        language: pushLanguageFromRow(first),
        rows: rows.map(pushActivityFromRow),
      }
    );
  }

  async markActivity(userId: number, followeeIds: readonly number[], at: string): Promise<void> {
    await this.write(MARK_FOLLOWS_SQL, at, userId, JSON.stringify(followeeIds));
    await this.write(MARK_ACTIVITY_SQL, userId, at);
  }
}
