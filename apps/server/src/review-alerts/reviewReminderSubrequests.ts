import { REVIEW_SUMMARY_THRESHOLD } from './PendingReviewNotifier.js';

/**
 * The most subrequests (D1 statements and push requests) `ReviewReminderJob` spends on one user with `devices` push
 * subscriptions, whatever the number of due reminders: reading the first due rows with their count, clearing them and
 * reading the settings (3), then up to `REVIEW_SUMMARY_THRESHOLD` titles, each read with at most 2 statements (a
 * season and its series) and sent with one device list plus one push and one write per device. A summary reads no
 * title and sends once, so it costs less. 18 with one device, 24 with two (measured: 16 for a movie, a season and a game
 * on one device, 6 for a summary of 70).
 */
export function reviewReminderSubrequests(devices: number): number {
  const notification = 1 + 2 * devices;
  return 3 + REVIEW_SUMMARY_THRESHOLD * (2 + notification);
}
