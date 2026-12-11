const LEGACY_ICON =
  /^https:\/\/[^/]+\/steamcommunity\/public\/images\/apps\/(\d+)\/([0-9a-f]+\.(?:jpg|png))$/i;

/**
 * The address of an achievement icon on Steam's current image host. `GetSchemaForGame` still answers the legacy
 * `steamcommunity/public/images/apps` path, which Steam no longer fills for achievements added recently, while
 * `community_assets/images/apps` serves both old and new icons. Any other address is kept as it is.
 */
export function steamAchievementIcon(url: string): string {
  const match = LEGACY_ICON.exec(url);
  return match === null
    ? url
    : `https://shared.fastly.steamstatic.com/community_assets/images/apps/${match[1]}/${match[2]}`;
}
