import { SqliteActivityRepository } from './SqliteActivityRepository.js';
import { SqliteCommunityPushRepository } from './SqliteCommunityPushRepository.js';
import type { DatabaseSync } from 'node:sqlite';
import type { UserScope } from '../../users/UserScope.js';
import { SqliteAccountRepository } from './SqliteAccountRepository.js';
import { SqliteHandAddedCatalogRepository } from './SqliteHandAddedCatalogRepository.js';
import { SqliteApiTokenRepository } from './SqliteApiTokenRepository.js';
import { SqliteBookRepository } from './SqliteBookRepository.js';
import { SqliteImageRepository } from './SqliteImageRepository.js';
import { SqliteInviteRepository } from './SqliteInviteRepository.js';
import { SqliteMetadataStateRepository } from './SqliteMetadataStateRepository.js';
import { SqliteMovieRepository } from './SqliteMovieRepository.js';
import type { Repositories } from '../repositories/Repositories.js';
import { SqlitePushSubscriptionRepository } from './SqlitePushSubscriptionRepository.js';
import { SqliteReviewReminderRepository } from './SqliteReviewReminderRepository.js';
import { SqlitePublicProfileRepository } from './SqlitePublicProfileRepository.js';
import { SqliteMovieDateRepository } from './SqliteMovieDateRepository.js';
import { SqliteReleaseDateAlertRepository } from './SqliteReleaseDateAlertRepository.js';
import { SqliteReleaseAlertRepository } from './SqliteReleaseAlertRepository.js';
import { SqliteEntryThreadRepository } from './SqliteEntryThreadRepository.js';
import { SqliteFriendProgressRepository } from './SqliteFriendProgressRepository.js';
import { SqliteEpisodeWatchRepository } from './SqliteEpisodeWatchRepository.js';
import { SqliteSteamLibraryRepository } from './SqliteSteamLibraryRepository.js';
import { SqliteTimeEntryRepository } from './SqliteTimeEntryRepository.js';
import { SqliteGameArtworkRepository } from './SqliteGameArtworkRepository.js';
import { SqliteMovieRuntimeRepository } from './SqliteMovieRuntimeRepository.js';
import { SqliteSeasonCatalogBackfillRepository } from './SqliteSeasonCatalogBackfillRepository.js';
import { SqliteCatalogRefreshRepository } from './SqliteCatalogRefreshRepository.js';
import { SqliteSeasonEpisodesRepository } from './SqliteSeasonEpisodesRepository.js';
import { SqliteSeasonFillerRepository } from './SqliteSeasonFillerRepository.js';
import { SqliteSeasonRepository } from './SqliteSeasonRepository.js';
import { SqliteSessionRepository } from './SqliteSessionRepository.js';
import { SqliteSeriesRepository } from './SqliteSeriesRepository.js';
import { SqliteTransactionRunner } from './SqliteTransactionRunner.js';
import { SqliteUnlinkedTitleRepository } from './SqliteUnlinkedTitleRepository.js';
import { SqliteUserRepository } from './SqliteUserRepository.js';
import { SqliteUserSettingsRepository } from './SqliteUserSettingsRepository.js';
import { SqliteVideogameRepository } from './SqliteVideogameRepository.js';

/** Every repository over one SQLite connection. Personal data is read and written as the user in scope. */
export function createSqliteRepositories(db: DatabaseSync, scope: UserScope): Repositories {
  return {
    community: new SqliteActivityRepository(db),
    communityPush: new SqliteCommunityPushRepository(db),
    entryThreads: new SqliteEntryThreadRepository(db),
    friendProgress: new SqliteFriendProgressRepository(db),
    movies: new SqliteMovieRepository(db, scope),
    series: new SqliteSeriesRepository(db, scope),
    seasons: new SqliteSeasonRepository(db, scope),
    videogames: new SqliteVideogameRepository(db, scope),
    books: new SqliteBookRepository(db, scope),
    gameArtwork: new SqliteGameArtworkRepository(db),
    steamLibrary: new SqliteSteamLibraryRepository(db),
    timeEntries: new SqliteTimeEntryRepository(db, scope),
    movieRuntimes: new SqliteMovieRuntimeRepository(db),
    movieDates: new SqliteMovieDateRepository(db),
    releaseDateAlerts: new SqliteReleaseDateAlertRepository(db, scope),
    seasonEpisodes: new SqliteSeasonEpisodesRepository(db),
    seasonCatalogBackfill: new SqliteSeasonCatalogBackfillRepository(db),
    catalogRefresh: new SqliteCatalogRefreshRepository(db),
    seasonFiller: new SqliteSeasonFillerRepository(db),
    episodeWatches: new SqliteEpisodeWatchRepository(db, scope),
    unlinked: new SqliteUnlinkedTitleRepository(db, scope),
    releaseAlerts: new SqliteReleaseAlertRepository(db, scope),
    pushSubscriptions: new SqlitePushSubscriptionRepository(db, scope),
    reviewReminders: new SqliteReviewReminderRepository(db, scope),
    metadataStates: new SqliteMetadataStateRepository(db, scope),
    images: new SqliteImageRepository(db),
    users: new SqliteUserRepository(db),
    settings: new SqliteUserSettingsRepository(db),
    profiles: new SqlitePublicProfileRepository(db),
    sessions: new SqliteSessionRepository(db),
    apiTokens: new SqliteApiTokenRepository(db),
    accounts: new SqliteAccountRepository(db),
    invites: new SqliteInviteRepository(db),
    handAddedCatalog: new SqliteHandAddedCatalogRepository(db),
    transactions: new SqliteTransactionRunner(db),
  };
}
