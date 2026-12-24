import { communityDay } from '@metrack/domain';
import type { CommunityPushRepository } from '../storage/repositories/CommunityPushRepository.js';
import type { FeedbackItem } from '../storage/repositories/FeedbackItem.js';
import type { CommunityNews } from './CommunityNews.js';
import type { CommunityNewsClaim } from './CommunityNewsClaim.js';
import type { FeedbackNews } from './FeedbackNews.js';
import { isCommunityQuietTime } from './isCommunityQuietTime.js';

const MINUTE_MS = 60_000;

/** Nothing older than this is ever told. */
export const COMMUNITY_PUSH_MAX_AGE_MS = 48 * 60 * MINUTE_MS;
/** How long someone must have added nothing before their activity is told. */
export const COMMUNITY_PUSH_SETTLE_MS = 20 * MINUTE_MS;
/** The least time between two notifications to the same user about the activity of the same person. */
export const COMMUNITY_PUSH_PERSON_MS = 3 * 60 * MINUTE_MS;
/** The least time between two notifications to the same user about anyone's activity. */
export const COMMUNITY_PUSH_USER_MS = 30 * MINUTE_MS;

const NOTHING: CommunityNewsClaim = { claimed: null, more: false };
const LOST: CommunityNewsClaim = { claimed: null, more: true };

/**
 * Finds what to tell the next user about the community and marks it as told before handing it over: first the comments
 * and reactions they have not been told about, which never wait, then the activity of the people they follow, grouped.
 * Whoever claims has to send, once: a failure after the mark loses the notification, and nothing is ever told twice.
 * There is nothing to claim at night.
 */
export class CommunityNewsClaimer {
  constructor(private readonly repository: CommunityPushRepository) {}

  async claim(now: Date): Promise<CommunityNewsClaim> {
    if (isCommunityQuietTime(now)) return NOTHING;
    return (await this.claimFeedback(now)) ?? (await this.claimActivity(now)) ?? NOTHING;
  }

  private async claimFeedback(now: Date): Promise<CommunityNewsClaim | undefined> {
    const due = await this.repository.nextFeedback(before(now, COMMUNITY_PUSH_MAX_AGE_MS));
    if (!due) return undefined;
    const items = await this.repository.claimFeedback(due, now.toISOString());
    if (items.length === 0) return LOST;
    const count = (kind: FeedbackItem['kind']) => items.filter((item) => item.kind === kind).length;
    const [only] = items.length === 1 ? items : [];
    return won(due.userId, {
      kind: 'feedback',
      language: due.language,
      comments: count('comment'),
      reactions: count('reaction'),
      threads: count('thread'),
      entry: await this.sharedEntry(items),
      only: only
        ? {
            kind: only.kind,
            author: only.author,
            owner: only.owner,
            body: only.body,
            emoji: only.emoji,
          }
        : null,
    });
  }

  private async claimActivity(now: Date): Promise<CommunityNewsClaim | undefined> {
    const due = await this.repository.nextActivity({
      oldest: before(now, COMMUNITY_PUSH_MAX_AGE_MS),
      settled: before(now, COMMUNITY_PUSH_SETTLE_MS),
      personBefore: before(now, COMMUNITY_PUSH_PERSON_MS),
      userBefore: before(now, COMMUNITY_PUSH_USER_MS),
      today: communityDay(now.toISOString()),
    });
    if (!due) return undefined;
    if (!(await this.repository.claimActivity(due, now.toISOString()))) return LOST;
    return won(due.userId, {
      kind: 'activity',
      language: due.language,
      people: due.people,
      personCount: due.followeeIds.length,
      rows: due.rows,
      titleCount: due.titleCount,
    });
  }

  private async sharedEntry(items: readonly FeedbackItem[]): Promise<FeedbackNews['entry']> {
    const [first, ...rest] = items;
    if (
      !first ||
      rest.some(
        ({ owner, collection, itemId }) =>
          owner.id !== first.owner.id || collection !== first.collection || itemId !== first.itemId,
      )
    ) {
      return null;
    }
    const title = await this.repository.title(first);
    const { owner, collection, itemId } = first;
    return title ? { ...title, handle: owner.handle, collection, itemId } : null;
  }
}

function won(userId: number, news: CommunityNews): CommunityNewsClaim {
  return { claimed: { userId, news }, more: true };
}

function before(now: Date, ms: number): string {
  return new Date(now.getTime() - ms).toISOString();
}
