import type { ArtworkService } from '../artwork/ArtworkService.js';
import type { AvatarService } from '../avatars/AvatarService.js';
import type { MediaCatalog } from '../media/MediaCatalog.js';
import type { MediaEditor } from '../media/MediaEditor.js';
import type { FillerService } from '../filler/FillerService.js';
import type { NextEpisodesService } from '../seasons/NextEpisodesService.js';
import type { SeasonCacheChecker } from '../seasons/SeasonCacheChecker.js';
import type { SeasonEpisodesService } from '../seasons/SeasonEpisodesService.js';
import type { EpisodeGroupService } from '../seasons/EpisodeGroupService.js';
import type { SeriesRepository } from '../storage/repositories/SeriesRepository.js';
import type { UnlinkedTitleRepository } from '../storage/repositories/UnlinkedTitleRepository.js';
import type { TimeEntryService } from '../time-entries/TimeEntryService.js';
import type { LinkResolver } from '../titles/LinkResolver.js';
import type { TitleProviders } from '../titles/TitleProviders.js';
import type { TitleStarter } from '../titles/TitleStarter.js';
import type { UnlinkedResolver } from '../titles/UnlinkedResolver.js';

/** The objects the editing API routes are built on. */
export interface EditServices {
  editor: MediaEditor;
  catalog: MediaCatalog;
  artwork: ArtworkService;
  avatars: AvatarService;
  titleProviders: TitleProviders;
  linkResolver: LinkResolver;
  resolver: UnlinkedResolver;
  starter: TitleStarter;
  series: SeriesRepository;
  unlinked: UnlinkedTitleRepository;
  /** Present when a TMDB client is configured. */
  episodeGroups?: EpisodeGroupService;
  seasonEpisodes: SeasonEpisodesService;
  nextEpisodes: NextEpisodesService;
  seasonCache: SeasonCacheChecker;
  filler: FillerService;
  timeEntries: TimeEntryService;
}
