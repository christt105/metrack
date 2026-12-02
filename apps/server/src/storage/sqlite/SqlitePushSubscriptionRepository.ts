import type { DatabaseSync } from 'node:sqlite';
import type { UserScope } from '../../users/UserScope.js';
import { pushSubscriptionFromRow } from '../mapping/pushSubscriptionFromRow.js';
import {
  DELETE_PUSH_SUBSCRIPTION,
  DELETE_PUSH_SUBSCRIPTION_BY_ENDPOINT,
  LIST_PUSH_SUBSCRIPTIONS,
  MARK_PUSH_SUCCESS,
  PUSH_USER_IDS,
  SAVE_PUSH_SUBSCRIPTION,
} from '../mapping/pushSubscriptionSql.js';
import type { NewPushSubscription } from '../repositories/NewPushSubscription.js';
import type { PushSubscriptionRepository } from '../repositories/PushSubscriptionRepository.js';
import type { StoredPushSubscription } from '../repositories/StoredPushSubscription.js';

export class SqlitePushSubscriptionRepository implements PushSubscriptionRepository {
  constructor(
    private readonly db: DatabaseSync,
    private readonly scope: UserScope,
  ) {}

  async save(subscription: NewPushSubscription): Promise<void> {
    this.db
      .prepare(SAVE_PUSH_SUBSCRIPTION)
      .run(
        this.scope.userId(),
        subscription.endpoint,
        subscription.p256dh,
        subscription.auth,
        subscription.userAgent,
        subscription.createdAt,
      );
  }

  async list(): Promise<StoredPushSubscription[]> {
    return this.db
      .prepare(LIST_PUSH_SUBSCRIPTIONS)
      .all(this.scope.userId())
      .map(pushSubscriptionFromRow);
  }

  async delete(id: number): Promise<boolean> {
    return (
      Number(this.db.prepare(DELETE_PUSH_SUBSCRIPTION).run(this.scope.userId(), id).changes) > 0
    );
  }

  async deleteByEndpoint(endpoint: string): Promise<boolean> {
    const result = this.db
      .prepare(DELETE_PUSH_SUBSCRIPTION_BY_ENDPOINT)
      .run(this.scope.userId(), endpoint);
    return Number(result.changes) > 0;
  }

  async markSuccess(id: number, at: string): Promise<void> {
    this.db.prepare(MARK_PUSH_SUCCESS).run(at, this.scope.userId(), id);
  }

  async userIds(): Promise<number[]> {
    return this.db
      .prepare(PUSH_USER_IDS)
      .all()
      .map((row) => Number(row.user_id));
  }
}
