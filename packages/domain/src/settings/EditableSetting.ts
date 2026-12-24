import type { UserSettings } from '../api/UserSettings.js';

/** The settings the owner changes for other users: every one but the language, the Steam account and the notifications and the stale delay of the next-episode list, which each user sets for themselves. */
export type EditableSetting = Exclude<
  keyof UserSettings,
  | 'language'
  | 'steamId'
  | 'reviewAlerts'
  | 'communityAlerts'
  | 'commentAlerts'
  | 'nextStaleAfterDays'
>;
