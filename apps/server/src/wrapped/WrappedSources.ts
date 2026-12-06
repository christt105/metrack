import type { PublicSiteSources } from '../site/PublicSiteSources.js';
import type { SteamLibraryRepository } from '../storage/repositories/SteamLibraryRepository.js';

/** The repositories a yearly summary is computed from: the library ones answer for the user in scope, `steamLibrary` takes the user explicitly. */
export interface WrappedSources extends PublicSiteSources {
  steamLibrary: SteamLibraryRepository;
}
