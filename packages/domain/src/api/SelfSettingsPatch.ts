import type { Language } from './Language.js';

/**
 * What a signed-in user changes about their own settings. `language` of `null` follows the browser. `steamId` is a
 * SteamID64, a profile address or a vanity name; `null` or an empty text unlinks the account. `reviewAlerts` turns the
 * notifications about titles left pending review on or off, `communityAlerts` the ones about the activity of the people they follow and `commentAlerts` the
 * ones about comments and reactions. `nextStaleAfterDays` is 30, 60, 90, 180 or `null` for never.
 */
export interface SelfSettingsPatch {
  language?: Language | null;
  steamId?: string | null;
  reviewAlerts?: boolean;
  communityAlerts?: boolean;
  commentAlerts?: boolean;
  nextStaleAfterDays?: number | null;
}
