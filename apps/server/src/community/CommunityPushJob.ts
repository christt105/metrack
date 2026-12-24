import { communityDay } from '@metrack/domain';
import type { PushNotifier } from '../push/PushNotifier.js';
import type { CommunityPushRepository } from '../storage/repositories/CommunityPushRepository.js';
import type { DueFeedback } from '../storage/repositories/DueFeedback.js';
import type { CatchUpBatch } from '../sync/CatchUpBatch.js';
import { buildActivityPush } from './buildActivityPush.js';
import { buildFeedbackPush } from './buildFeedbackPush.js';
import type { CommunityPush } from './CommunityPush.js';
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

/**
 * Tells users what happened in the community, one notification per user and turn: first the comments and reactions they
 * have not been told about, which never wait, then the activity of the people they follow, grouped. What a
 * notification covers is marked once it was sent, even when no device took it, so nothing is tried again; if the
 * invocation dies before that, the next one sends it. Nothing goes out at night.
 */
export class CommunityPushJob {
  constructor(
    private readonly repository: CommunityPushRepository,
    private readonly notifierFor: (userId: number) => Pick<PushNotifier, 'deliver'>,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /** Sends at most `limit` notifications as of now. */
  runCatchUp(limit: number): Promise<CatchUpBatch> {
    return this.run(this.now(), limit);
  }

  /** Sends at most `maxRecipients` notifications; `more` says that it stopped there, so others may be waiting. */
  async run(now: Date, maxRecipients: number): Promise<CatchUpBatch> {
    if (isCommunityQuietTime(now)) return { processed: 0, more: false };
    for (let processed = 0; processed < maxRecipients; processed += 1) {
      if (!((await this.sendFeedback(now)) || (await this.sendActivity(now)))) {
        return { processed, more: false };
      }
    }
    return { processed: maxRecipients, more: true };
  }

  private async sendFeedback(now: Date): Promise<boolean> {
    const due = await this.repository.nextFeedback(before(now, COMMUNITY_PUSH_MAX_AGE_MS));
    if (!due) return false;
    const entry = await this.onlyEntry(due);
    await this.send(due.userId, buildFeedbackPush(due, entry));
    await this.repository.markFeedback(due.userId, due.items, now.toISOString());
    return true;
  }

  private async sendActivity(now: Date): Promise<boolean> {
    const due = await this.repository.nextActivity({
      oldest: before(now, COMMUNITY_PUSH_MAX_AGE_MS),
      settled: before(now, COMMUNITY_PUSH_SETTLE_MS),
      personBefore: before(now, COMMUNITY_PUSH_PERSON_MS),
      userBefore: before(now, COMMUNITY_PUSH_USER_MS),
      today: communityDay(now.toISOString()),
    });
    if (!due) return false;
    await this.send(due.userId, buildActivityPush(due));
    const people = [...new Set(due.rows.map(({ person }) => person.id))];
    await this.repository.markActivity(due.userId, people, now.toISOString());
    return true;
  }

  private async onlyEntry({ items }: DueFeedback) {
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
    return (await this.repository.title(first)) ?? null;
  }

  private async send(userId: number, push: CommunityPush): Promise<void> {
    await this.notifierFor(userId).deliver(push.title, push.body, {
      url: push.url,
      tag: push.tag,
      ...(push.image === null ? {} : { imageUrl: push.image }),
    });
  }
}

function before(now: Date, ms: number): string {
  return new Date(now.getTime() - ms).toISOString();
}
