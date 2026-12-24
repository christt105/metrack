import { D1ActivityRepository } from './D1ActivityRepository.js';
import { D1CommunityPushRepository } from './D1CommunityPushRepository.js';
import type { UserScope } from '../../users/UserScope.js';
import type { Repositories } from '../repositories/Repositories.js';
import type { D1Database } from './D1Database.js';
import { D1AccountRepository } from './D1AccountRepository.js';
import { D1ApiTokenRepository } from './D1ApiTokenRepository.js';
import { D1BookRepository } from './D1BookRepository.js';
import { D1HandAddedCatalogRepository } from './D1HandAddedCatalogRepository.js';
import { D1ImageRepository } from './D1ImageRepository.js';
import { D1InviteRepository } from './D1InviteRepository.js';
import { D1MetadataStateRepository } from './D1MetadataStateRepository.js';
import { D1MovieRepository } from './D1MovieRepository.js';
import { D1SteamLibraryRepository } from './D1SteamLibraryRepository.js';
import { D1TimeEntryRepository } from './D1TimeEntryRepository.js';
import { D1GameArtworkRepository } from './D1GameArtworkRepository.js';
import { D1MovieRuntimeRepository } from './D1MovieRuntimeRepository.js';
import { D1PublicProfileRepository } from './D1PublicProfileRepository.js';
import { D1PushSubscriptionRepository } from './D1PushSubscriptionRepository.js';
import { D1ReviewReminderRepository } from './D1ReviewReminderRepository.js';
import { D1MovieDateRepository } from './D1MovieDateRepository.js';
import { D1ReleaseDateAlertRepository } from './D1ReleaseDateAlertRepository.js';
import { D1ReleaseAlertRepository } from './D1ReleaseAlertRepository.js';
import { D1EntryThreadRepository } from './D1EntryThreadRepository.js';
import { D1FriendProgressRepository } from './D1FriendProgressRepository.js';
import { D1EpisodeWatchRepository } from './D1EpisodeWatchRepository.js';
import { D1SeasonCatalogBackfillRepository } from './D1SeasonCatalogBackfillRepository.js';
import { D1CatalogRefreshRepository } from './D1CatalogRefreshRepository.js';
import { D1SeasonEpisodesRepository } from './D1SeasonEpisodesRepository.js';
import { D1SeasonFillerRepository } from './D1SeasonFillerRepository.js';
import { D1SeasonRepository } from './D1SeasonRepository.js';
import { D1SeriesRepository } from './D1SeriesRepository.js';
import { D1SessionRepository } from './D1SessionRepository.js';
import { D1TransactionRunner } from './D1TransactionRunner.js';
import { D1UnlinkedTitleRepository } from './D1UnlinkedTitleRepository.js';
import { D1UserRepository } from './D1UserRepository.js';
import { D1UserSettingsRepository } from './D1UserSettingsRepository.js';
import { D1VideogameRepository } from './D1VideogameRepository.js';

/** Every repository over one D1 database. Personal data is read and written as the user in scope. */
export function createD1Repositories(db: D1Database, scope: UserScope): Repositories {
  return {
    community: new D1ActivityRepository(db),
    communityPush: new D1CommunityPushRepository(db),
    entryThreads: new D1EntryThreadRepository(db),
    friendProgress: new D1FriendProgressRepository(db),
    movies: new D1MovieRepository(db, scope),
    series: new D1SeriesRepository(db, scope),
    seasons: new D1SeasonRepository(db, scope),
    videogames: new D1VideogameRepository(db, scope),
    books: new D1BookRepository(db, scope),
    gameArtwork: new D1GameArtworkRepository(db),
    steamLibrary: new D1SteamLibraryRepository(db),
    timeEntries: new D1TimeEntryRepository(db, scope),
    movieRuntimes: new D1MovieRuntimeRepository(db),
    movieDates: new D1MovieDateRepository(db),
    releaseDateAlerts: new D1ReleaseDateAlertRepository(db, scope),
    seasonEpisodes: new D1SeasonEpisodesRepository(db),
    seasonCatalogBackfill: new D1SeasonCatalogBackfillRepository(db),
    catalogRefresh: new D1CatalogRefreshRepository(db),
    seasonFiller: new D1SeasonFillerRepository(db),
    episodeWatches: new D1EpisodeWatchRepository(db, scope),
    unlinked: new D1UnlinkedTitleRepository(db, scope),
    releaseAlerts: new D1ReleaseAlertRepository(db, scope),
    pushSubscriptions: new D1PushSubscriptionRepository(db, scope),
    reviewReminders: new D1ReviewReminderRepository(db, scope),
    metadataStates: new D1MetadataStateRepository(db, scope),
    images: new D1ImageRepository(db),
    users: new D1UserRepository(db),
    settings: new D1UserSettingsRepository(db),
    profiles: new D1PublicProfileRepository(db),
    sessions: new D1SessionRepository(db),
    apiTokens: new D1ApiTokenRepository(db),
    accounts: new D1AccountRepository(db),
    invites: new D1InviteRepository(db),
    handAddedCatalog: new D1HandAddedCatalogRepository(db),
    transactions: new D1TransactionRunner(),
  };
}
