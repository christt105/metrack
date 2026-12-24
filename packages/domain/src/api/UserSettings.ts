import type { Language } from './Language.js';

/** What a user's background jobs act on. A job runs only for users who set what it needs. */
export interface UserSettings {
  /** Jellyfin account whose viewings are synced. */
  jellyfinUser: string | null;
  /** Folder the read-only notes are mirrored into. */
  mirrorDir: string | null;
  /** That folder's path inside the vault, for `[[...]]` links. Defaults to "Media Tracker". */
  mirrorLinkPrefix: string | null;
  /** Interface language the user chose, `null` to follow the browser. */
  language: Language | null;
  /** SteamID64 of the Steam account whose library is imported, `null` when none is linked. */
  steamId: string | null;
  /** Whether a push notification says when a title is left pending review. */
  reviewAlerts: boolean;
  /** Whether push notifications tell about the activity of the people they follow. */
  communityAlerts: boolean;
  /** Whether push notifications tell about comments and reactions on their entries and on those they commented on. */
  commentAlerts: boolean;
  /** Days without activity after which a series ready to watch goes to the stale group of the next-episode list: 30, 60, 90 or 180; `null` never. */
  nextStaleAfterDays: number | null;
}
