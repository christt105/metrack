import type { PushAction } from './PushAction.js';

/** What the service worker receives with a push, as JSON. */
export interface PushMessage {
  title: string;
  body: string;
  image?: string;
  tag?: string;
  url?: string;
  actions?: PushAction[];
}
