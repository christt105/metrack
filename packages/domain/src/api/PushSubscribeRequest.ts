/** A browser push subscription, as `PushSubscription.toJSON()` gives it. */
export interface PushSubscribeRequest {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}
