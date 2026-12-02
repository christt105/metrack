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
import type { D1Database } from './D1Database.js';
import { execute, queryAll } from './d1Query.js';

export class D1PushSubscriptionRepository implements PushSubscriptionRepository {
  constructor(
    private readonly db: D1Database,
    private readonly scope: UserScope,
  ) {}

  async save(subscription: NewPushSubscription): Promise<void> {
    await execute(
      this.db,
      SAVE_PUSH_SUBSCRIPTION,
      this.scope.userId(),
      subscription.endpoint,
      subscription.p256dh,
      subscription.auth,
      subscription.userAgent,
      subscription.createdAt,
    );
  }

  async list(): Promise<StoredPushSubscription[]> {
    const rows = await queryAll(this.db, LIST_PUSH_SUBSCRIPTIONS, this.scope.userId());
    return rows.map(pushSubscriptionFromRow);
  }

  async delete(id: number): Promise<boolean> {
    const meta = await execute(this.db, DELETE_PUSH_SUBSCRIPTION, this.scope.userId(), id);
    return meta.changes > 0;
  }

  async deleteByEndpoint(endpoint: string): Promise<boolean> {
    const meta = await execute(
      this.db,
      DELETE_PUSH_SUBSCRIPTION_BY_ENDPOINT,
      this.scope.userId(),
      endpoint,
    );
    return meta.changes > 0;
  }

  async markSuccess(id: number, at: string): Promise<void> {
    await execute(this.db, MARK_PUSH_SUCCESS, at, this.scope.userId(), id);
  }

  async userIds(): Promise<number[]> {
    const rows = await queryAll(this.db, PUSH_USER_IDS);
    return rows.map((row) => Number(row.user_id));
  }
}
