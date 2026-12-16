import type { EpisodeWatchRepository } from '../storage/repositories/EpisodeWatchRepository.js';
import type { SeasonEpisodesRepository } from '../storage/repositories/SeasonEpisodesRepository.js';
import type { SeasonFillerRepository } from '../storage/repositories/SeasonFillerRepository.js';
import type { SeasonRepository } from '../storage/repositories/SeasonRepository.js';
import type { SeriesRepository } from '../storage/repositories/SeriesRepository.js';
import type { UserSettingsRepository } from '../storage/repositories/UserSettingsRepository.js';
import type { UserScope } from '../users/UserScope.js';

export interface NextEpisodesDeps {
  seasons: SeasonRepository;
  series: SeriesRepository;
  catalog: SeasonEpisodesRepository;
  watches: EpisodeWatchRepository;
  filler: SeasonFillerRepository;
  settings: UserSettingsRepository;
  scope: UserScope;
  now?: () => Date;
}
