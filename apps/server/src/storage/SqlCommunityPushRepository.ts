import {
  entryTitleFromRow,
  feedbackFromRow,
  pushActivityFromRow,
  pushLanguageFromRow,
} from './mapping/communityPushRows.js';
import {
  CLAIM_ACTIVITY_SQL,
  CLAIM_COMMENTS_SQL,
  CLAIM_FOLLOWS_SQL,
  CLAIM_REACTIONS_SQL,
  CLAIM_THREADS_SQL,
  entryTitleSql,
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
  /** Runs the statements in one transaction and returns the rows of each. */
  protected abstract transact(
    statements: readonly (readonly [sql: string, ...params: SqlValue[]])[],
  ): Promise<Row[][]>;

  async nextFeedback(oldest: string): Promise<DueFeedback | undefined> {
    const rows = await this.read(NEXT_FEEDBACK_SQL, oldest);
    const [first] = rows;
    return (
      first && {
        userId: Number(first.user_id),
        language: pushLanguageFromRow(first),
        threadMark: String(first.thread_mark),
        items: rows.map(feedbackFromRow),
      }
    );
  }

  async title({ owner, collection, itemId }: FeedbackItem): Promise<EntryTitle | undefined> {
    const [row] = await this.read(entryTitleSql(collection), owner.id, itemId);
    return row && entryTitleFromRow(row, owner.handle);
  }

  async claimFeedback(
    { userId, threadMark, items }: DueFeedback,
    at: string,
  ): Promise<FeedbackItem[]> {
    const comments = items.flatMap((item) => (item.kind === 'comment' ? [item.commentId] : []));
    const reactions = items.flatMap(({ kind, collection, itemId, author }) =>
      kind === 'reaction' ? [[collection, itemId, author.id]] : [],
    );
    const lastInThreads = items.findLast(({ kind }) => kind === 'thread')?.createdAt;
    const [claimedComments, claimedReactions, claimedThreads] = await this.transact([
      [CLAIM_COMMENTS_SQL, at, JSON.stringify(comments)],
      [CLAIM_REACTIONS_SQL, at, userId, JSON.stringify(reactions)],
      ...(lastInThreads === undefined
        ? []
        : [[CLAIM_THREADS_SQL, userId, lastInThreads, threadMark] as const]),
    ]);
    const commentIds = new Set(claimedComments?.map((row) => Number(row.comment_id)));
    const reactionKeys = new Set(
      claimedReactions?.map((row) =>
        reactionKey(String(row.collection), Number(row.item_id), Number(row.author_id)),
      ),
    );
    return items.filter(({ kind, commentId, collection, itemId, author }) => {
      if (kind === 'comment') return commentIds.has(Number(commentId));
      if (kind === 'reaction') return reactionKeys.has(reactionKey(collection, itemId, author.id));
      return claimedThreads?.length === 1;
    });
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
    if (!first) return undefined;
    const alone = Number(first.person_count) === 1;
    return {
      userId: Number(first.follower_id),
      language: pushLanguageFromRow(first),
      mark: String(first.user_mark),
      followeeIds: JSON.parse(String(first.followee_ids)) as number[],
      people: (alone ? [first] : rows).map((row) => ({
        id: Number(row.user_id),
        name: String(row.name),
        handle: String(row.handle),
      })),
      rows: alone ? rows.map(pushActivityFromRow) : [],
      titleCount: Number(first.title_count),
    };
  }

  async claimActivity({ userId, mark, followeeIds }: DueActivity, at: string): Promise<boolean> {
    const [, claimed] = await this.transact([
      [CLAIM_FOLLOWS_SQL, userId, at, mark, JSON.stringify(followeeIds)],
      [CLAIM_ACTIVITY_SQL, userId, at, mark],
    ]);
    return claimed?.length === 1;
  }
}

function reactionKey(collection: string, itemId: number, authorId: number): string {
  return `${collection}-${itemId}-${authorId}`;
}
