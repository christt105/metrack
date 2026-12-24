import { DEFAULT_NEXT_STALE_AFTER_DAYS, type UserSettings } from '@metrack/domain';

/** A user who set nothing: no background job runs for them. */
export const NO_SETTINGS: UserSettings = {
  jellyfinUser: null,
  mirrorDir: null,
  mirrorLinkPrefix: null,
  language: null,
  steamId: null,
  reviewAlerts: true,
  communityAlerts: true,
  commentAlerts: true,
  nextStaleAfterDays: DEFAULT_NEXT_STALE_AFTER_DAYS,
};
