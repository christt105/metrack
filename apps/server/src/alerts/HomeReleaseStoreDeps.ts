import type {
  MovieRepository,
  ReleaseAlertRepository,
  SeasonRepository,
  SeriesRepository,
} from '../storage/repositories/index.js';

export interface HomeReleaseStoreDeps {
  movies: Pick<MovieRepository, 'listFollowed'>;
  series: Pick<SeriesRepository, 'listFollowed' | 'setNextEpisode'>;
  seasons: Pick<
    SeasonRepository,
    'listByOrdering' | 'listOrderingsInUse' | 'create' | 'updateCatalog'
  >;
  alerts: Pick<ReleaseAlertRepository, 'keysFor' | 'record'>;
  now?: () => Date;
}
