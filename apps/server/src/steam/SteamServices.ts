import type { SteamAchievementsService } from './SteamAchievementsService.js';
import type { SteamIdResolver } from './SteamIdResolver.js';
import type { SteamLibraryRefresh } from './SteamLibraryRefresh.js';
import type { SteamImportService } from './SteamImportService.js';

/** What the API needs for Steam: the id resolver always, the importer only when Steam and IGDB are configured. */
export interface SteamServices {
  ids: SteamIdResolver;
  importer?: SteamImportService;
  /** Needs only the Steam API key. */
  achievements?: SteamAchievementsService;
  /** The daily refresh of every user's library; needs only the Steam API key. */
  refresh?: SteamLibraryRefresh;
}
