import type {
  MovieDateRepository,
  MovieRepository,
  ReleaseAlertRepository,
  ReleaseDateAlertRepository,
  SeasonRepository,
  SeriesRepository,
} from '../storage/repositories/index.js';

export interface HomeReleaseStoreDeps {
  movies: MovieRepository;
  series: SeriesRepository;
  seasons: SeasonRepository;
  alerts: ReleaseAlertRepository;
  movieDates: MovieDateRepository;
  dateAlerts: ReleaseDateAlertRepository;
  now?: () => Date;
}
