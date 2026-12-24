import { loadSyncConfig } from '../sync/loadSyncConfig.js';
import { DEFAULT_NEXT_STALE_AFTER_DAYS, type UserSettings } from '@metrack/domain';

/** The settings the owner's jobs used when they were configured only through the environment. */
export function ownerSettingsFromEnv(env: Record<string, string | undefined>): UserSettings {
  const syncConfigured = loadSyncConfig(env).config !== undefined;
  return {
    jellyfinUser: env.JELLYFIN_USER || (syncConfigured ? 'admin' : null),
    mirrorDir: env.VAULT_MIRROR_DIR || null,
    mirrorLinkPrefix: env.VAULT_MIRROR_LINK_PREFIX || null,
    language: null,
    steamId: null,
    reviewAlerts: true,
    communityAlerts: true,
    commentAlerts: true,
    nextStaleAfterDays: DEFAULT_NEXT_STALE_AFTER_DAYS,
  };
}
