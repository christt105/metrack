import type {
  EpisodeWatchRepository,
  MovieRepository,
  SeasonRepository,
  SeasonEpisodesRepository,
  SeriesRepository,
  UnlinkedTitleRepository,
} from '../storage/repositories/index.js';

export interface SyncTargets {
  movies: MovieRepository;
  series: SeriesRepository;
  seasons: SeasonRepository;
  unlinked: UnlinkedTitleRepository;
  episodeWatches: EpisodeWatchRepository;
  seasonEpisodes?: SeasonEpisodesRepository;
}
