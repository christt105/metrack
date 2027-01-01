import { ArtworkService } from '../artwork/ArtworkService.js';
import { AvatarService } from '../avatars/AvatarService.js';
import { buildMediaKinds } from '../media/buildMediaKinds.js';
import { FillerListClient } from '../filler/FillerListClient.js';
import { FillerService } from '../filler/FillerService.js';
import { MediaCatalog } from '../media/MediaCatalog.js';
import { MediaEditor } from '../media/MediaEditor.js';
import { EpisodeGroupService } from '../seasons/EpisodeGroupService.js';
import { NextEpisodesService } from '../seasons/NextEpisodesService.js';
import { SeasonCacheChecker } from '../seasons/SeasonCacheChecker.js';
import { SeriesWatchTracker } from '../seasons/SeriesWatchTracker.js';
import { SeasonRefresher } from '../seasons/SeasonRefresher.js';
import { SeasonEpisodesService } from '../seasons/SeasonEpisodesService.js';
import { TimeEntryService } from '../time-entries/TimeEntryService.js';
import { TitleStarter } from '../titles/TitleStarter.js';
import { UnlinkedResolver } from '../titles/UnlinkedResolver.js';
import type { EditServices } from './EditServices.js';
import type { EditServicesDeps } from './EditServicesDeps.js';

export function createEditServices(deps: EditServicesDeps): EditServices {
  const { sources } = deps;
  const kinds = buildMediaKinds(sources, deps.seasonEpisodes);
  const editor = new MediaEditor(kinds, deps.states, deps.now);
  const seasonEpisodes = new SeasonEpisodesService({
    seasons: sources.seasons,
    series: sources.series,
    catalog: deps.seasonEpisodes,
    catalogStore: deps.seasonCatalogStore,
    filler: deps.seasonFiller,
    watches: deps.episodeWatches,
    ...(deps.transactions ? { transactions: deps.transactions } : {}),
    ...(deps.tmdb ? { tmdb: deps.tmdb } : {}),
    ...(deps.now ? { now: deps.now } : {}),
  });
  return {
    editor,
    catalog: new MediaCatalog(kinds),
    artwork: new ArtworkService(editor, sources.series, deps.imageProviders, deps.images),
    avatars: new AvatarService(deps.avatarProviders ?? []),
    titleProviders: deps.titleProviders,
    linkResolver: deps.linkResolver,
    starter: new TitleStarter(editor, sources.seasons),
    resolver: new UnlinkedResolver(deps.unlinked, editor, deps.titleProviders, deps.cache),
    series: sources.series,
    unlinked: deps.unlinked,
    seasonEpisodes,
    seasonCache: new SeasonCacheChecker(
      sources.seasons,
      new SeriesWatchTracker({
        seasons: sources.seasons,
        catalog: deps.seasonEpisodes,
        watches: deps.episodeWatches,
        ...(deps.now ? { now: deps.now } : {}),
      }),
    ),
    nextEpisodes: new NextEpisodesService({
      seasons: sources.seasons,
      series: sources.series,
      catalog: deps.seasonEpisodes,
      filler: deps.seasonFiller,
      watches: deps.episodeWatches,
      settings: deps.settings,
      scope: deps.scope,
      ...(deps.now ? { now: deps.now } : {}),
    }),
    filler: new FillerService({
      series: sources.series,
      seasons: sources.seasons,
      episodes: seasonEpisodes,
      stored: deps.seasonFiller,
      list: new FillerListClient(deps.fetchFn),
    }),
    timeEntries: new TimeEntryService({
      entries: sources.timeEntries,
      videogames: sources.videogames,
      books: sources.books,
      steamLibrary: deps.steamLibrary,
      ...(deps.now ? { now: deps.now } : {}),
    }),
    ...(deps.tmdb
      ? {
          episodeGroups: new EpisodeGroupService(
            deps.tmdb,
            sources.series,
            sources.seasons,
            new SeasonRefresher(deps.tmdb, sources.seasons, deps.images),
            seasonEpisodes,
          ),
        }
      : {}),
  };
}
