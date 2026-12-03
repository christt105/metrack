import type { Row } from './Row.js';
import { text } from './rowMapping.js';
import type { StoredPushSubscription } from '../repositories/StoredPushSubscription.js';

export function pushSubscriptionFromRow(row: Row): StoredPushSubscription {
  return {
    id: Number(row.id),
    endpoint: String(row.endpoint),
    p256dh: String(row.p256dh),
    auth: String(row.auth),
    userAgent: text(row.user_agent),
    createdAt: String(row.created_at),
    lastSuccessAt: text(row.last_success_at),
  };
}
