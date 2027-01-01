import type { AvatarProvider } from '../avatars/AvatarProvider.js';
import type { ImageProvider } from '../artwork/ImageProvider.js';
import type { FetchFn } from '../http/FetchFn.js';
import type { ImageStore } from '../images/ImageStore.js';
import type { MediaKindSources } from '../media/MediaKindSources.js';
import type { TmdbClient } from '../providers/tmdb/TmdbClient.js';
import type { MetadataCache } from '../metadata/MetadataCache.js';
import type { EpisodeWatchRepository } from '../storage/repositories/EpisodeWatchRepository.js';
import type { SeasonCatalogBackfillRepository } from '../storage/repositories/SeasonCatalogBackfillRepository.js';
import type { SeasonEpisodesRepository } from '../storage/repositories/SeasonEpisodesRepository.js';
import type { SeasonFillerRepository } from '../storage/repositories/SeasonFillerRepository.js';
import type { SteamLibraryRepository } from '../storage/repositories/SteamLibraryRepository.js';
import type { MetadataStateRepository } from '../storage/repositories/MetadataStateRepository.js';
import type { TransactionRunner } from '../storage/repositories/TransactionRunner.js';
import type { UserSettingsRepository } from '../storage/repositories/UserSettingsRepository.js';
import type { UserScope } from '../users/UserScope.js';
import type { UnlinkedTitleRepository } from '../storage/repositories/UnlinkedTitleRepository.js';
import type { LinkResolver } from '../titles/LinkResolver.js';
import type { TitleProviders } from '../titles/TitleProviders.js';

export interface EditServicesDeps {
  sources: MediaKindSources;
  unlinked: UnlinkedTitleRepository;
  states: MetadataStateRepository;
  images: ImageStore;
  cache: MetadataCache;
  tmdb?: TmdbClient;
  seasonEpisodes: SeasonEpisodesRepository;
  /** Stores fetched season catalogs together with the watches that move to their ids; shared, not scoped. */
  seasonCatalogStore: SeasonCatalogBackfillRepository;
  seasonFiller: SeasonFillerRepository;
  episodeWatches: EpisodeWatchRepository;
  transactions?: TransactionRunner;
  settings: UserSettingsRepository;
  scope: UserScope;
  /** The Steam playtime snapshots that decide how much time entries may place on a game. */
  steamLibrary: SteamLibraryRepository;
  titleProviders: TitleProviders;
  linkResolver: LinkResolver;
  imageProviders: readonly ImageProvider[];
  avatarProviders?: readonly AvatarProvider[];
  /** Used to read AnimeFillerList for the filler preview. */
  fetchFn: FetchFn;
  now?: () => Date;
}
