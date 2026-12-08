import type { NotifyAction } from './NotifyAction.js';

/** Presentation hints for a notification. Everything is optional. */
export interface NotifyOptions {
  priority?: 'low' | 'default' | 'high' | 'urgent';
  /** Public URL of an image shown with the notification. */
  imageUrl?: string;
  /** Where a click on the notification goes: a path of the app or an absolute address. */
  url?: string;
  /** Replaces an earlier notification with the same tag instead of stacking a new one. */
  tag?: string;
  /** Buttons shown with the notification, where the platform supports them. */
  actions?: readonly NotifyAction[];
}
