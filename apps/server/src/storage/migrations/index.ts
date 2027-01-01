import type { Migration } from '../Migration.js';
import { initialMigration } from './0001-initial.js';
import { dataModelMigration } from './0002-data-model.js';
import { imagesMigration } from './0003-images.js';
import { exportFieldsMigration } from './0004-export-fields.js';
import { movieFollowMigration } from './0005-movie-follow.js';
import { releaseAlertMigration } from './0006-release-alert.js';
import { imageSourceMigration } from './0007-image-source.js';
import { pendingReviewMigration } from './0008-pending-review.js';
import { catalogEntriesMigration } from './0009-catalog-entries.js';
import { usersMigration } from './0010-users.js';
import { dataOwnersMigration } from './0011-data-owners.js';
import { userSettingsMigration } from './0012-user-settings.js';
import { apiTokensMigration } from './0013-api-tokens.js';
import { userRolesMigration } from './0014-user-roles.js';
import { imageOwnersMigration } from './0015-image-owners.js';
import { publicPagesMigration } from './0016-public-pages.js';
import { publicPageProfileMigration } from './0017-public-page-profile.js';
import { accountDeletionMigration } from './0018-account-deletion.js';
import { queryIndexesMigration } from './0019-query-indexes.js';
import { connectorTokenScopeMigration } from './0020-connector-token-scope.js';
import { googleLoginMigration } from './0021-google-login.js';
import { invitesMigration } from './0022-invites.js';
import { episodeGroupMigration } from './0023-episode-group.js';
import { nextEpisodeMigration } from './0024-next-episode.js';
import { rewatchViewingsMigration } from './0025-rewatch-viewings.js';
import { seasonEpisodesMigration } from './0026-season-episodes.js';
import { seasonEpisodesRefillMigration } from './0027-season-episodes-refill.js';
import { dropSeasonOverrideMigration } from './0028-drop-season-override.js';
import { unmatchedEpisodesMigration } from './0029-unmatched-episodes.js';
import { dropPublishSettingsMigration } from './0030-drop-publish-settings.js';
import { userLanguageMigration } from './0031-user-language.js';
import { timeSpentMigration } from './0032-time-spent.js';
import { steamIdMigration } from './0033-steam-id.js';
import { artworkPendingMigration } from './0034-artwork-pending.js';
import { seasonFillerMigration } from './0035-season-filler.js';
import { steamAchievementsMigration } from './0036-steam-achievements.js';
import { nextHiddenMigration } from './0038-next-hidden.js';
import { rewatchIntentMigration } from './0039-rewatch-intent.js';
import { manualTrackingMigration } from './0040-manual-tracking.js';
import { lastActivityMigration } from './0037-last-activity.js';
import { episodeOrderingMigration } from './0041-episode-ordering.js';
import { pushSubscriptionMigration } from './0042-push-subscription.js';
import { connectorSilenceMigration } from './0043-connector-silence.js';
import { steamDatesMigration } from './0044-steam-dates.js';
import { seasonCatalogAttemptMigration } from './0045-season-catalog-attempt.js';
import { catalogVersionMigration } from './0046-catalog-version.js';
import { movieReleaseDatesMigration } from './0047-movie-release-dates.js';
import { reviewAlertsMigration } from './0048-review-alerts.js';
import { gameDlcMigration } from './0049-game-dlc.js';
import { catalogRefreshMigration } from './0050-catalog-refresh.js';
import { timeEntryMigration } from './0051-time-entry.js';
import { playtimeDayMigration } from './0053-playtime-day.js';
import { sharedGameParentMigration } from './0052-shared-game-parent.js';
import { nextPinnedMigration } from './0054-next-pinned.js';
import { communityMigration } from './0055-community.js';
import { activityRetentionMigration } from './0056-activity-retention.js';
import { episodeWatchStateMigration } from './0057-episode-watch-state.js';
import { commentsMigration } from './0058-comments.js';
import { communityPushMigration } from './0059-community-push.js';
import { dropNtfyTopicMigration } from './0060-drop-ntfy-topic.js';
import { animeDetectionMigration } from './0061-anime-detection.js';

export const migrations: readonly Migration[] = [
  initialMigration,
  dataModelMigration,
  imagesMigration,
  exportFieldsMigration,
  movieFollowMigration,
  releaseAlertMigration,
  imageSourceMigration,
  pendingReviewMigration,
  catalogEntriesMigration,
  usersMigration,
  dataOwnersMigration,
  userSettingsMigration,
  apiTokensMigration,
  userRolesMigration,
  imageOwnersMigration,
  publicPagesMigration,
  publicPageProfileMigration,
  accountDeletionMigration,
  queryIndexesMigration,
  connectorTokenScopeMigration,
  googleLoginMigration,
  invitesMigration,
  episodeGroupMigration,
  nextEpisodeMigration,
  rewatchViewingsMigration,
  seasonEpisodesMigration,
  seasonEpisodesRefillMigration,
  dropSeasonOverrideMigration,
  unmatchedEpisodesMigration,
  dropPublishSettingsMigration,
  userLanguageMigration,
  timeSpentMigration,
  steamIdMigration,
  artworkPendingMigration,
  seasonFillerMigration,
  steamAchievementsMigration,
  lastActivityMigration,
  nextHiddenMigration,
  rewatchIntentMigration,
  manualTrackingMigration,
  episodeOrderingMigration,
  pushSubscriptionMigration,
  connectorSilenceMigration,
  steamDatesMigration,
  seasonCatalogAttemptMigration,
  catalogVersionMigration,
  movieReleaseDatesMigration,
  reviewAlertsMigration,
  gameDlcMigration,
  catalogRefreshMigration,
  timeEntryMigration,
  sharedGameParentMigration,
  playtimeDayMigration,
  nextPinnedMigration,
  communityMigration,
  activityRetentionMigration,
  episodeWatchStateMigration,
  commentsMigration,
  communityPushMigration,
  dropNtfyTopicMigration,
  animeDetectionMigration,
];
