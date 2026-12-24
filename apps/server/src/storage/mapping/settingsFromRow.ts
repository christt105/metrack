import { DEFAULT_NEXT_STALE_AFTER_DAYS, type Language, type UserSettings } from '@metrack/domain';
import type { Row } from './Row.js';
import { text } from './rowMapping.js';

function language(value: unknown): Language | null {
  return value === 'es' || value === 'en' ? value : null;
}

export function settingsFromRow(row: Row): UserSettings {
  return {
    jellyfinUser: text(row.jellyfin_user),
    mirrorDir: text(row.mirror_dir),
    mirrorLinkPrefix: text(row.mirror_link_prefix),
    language: language(row.language),
    steamId: text(row.steam_id),
    reviewAlerts: row.review_alerts === undefined || Number(row.review_alerts) !== 0,
    communityAlerts: row.community_alerts === undefined || Number(row.community_alerts) !== 0,
    commentAlerts: row.comment_alerts === undefined || Number(row.comment_alerts) !== 0,
    nextStaleAfterDays:
      row.next_stale_after_days === undefined || row.next_stale_after_days === null
        ? DEFAULT_NEXT_STALE_AFTER_DAYS
        : Number(row.next_stale_after_days) === 0
          ? null
          : Number(row.next_stale_after_days),
  };
}
