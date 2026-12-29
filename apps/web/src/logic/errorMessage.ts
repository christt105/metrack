import { ApiRequestError } from '../api/ApiRequestError';
import { formatDuration } from './formatDuration';
import type { ViewingMedium } from '@metrack/domain';
import type { Messages } from '../i18n/messages/Messages';

/** A sentence for people describing why a call failed. */
export function errorMessage(
  error: unknown,
  messages: Messages,
  medium: ViewingMedium = 'video',
): string {
  if (error instanceof ApiRequestError) {
    if (error.code === 'network_error') return messages.errors.network;
    if (error.code === 'provider_not_configured') return messages.errors.providerNotConfigured;
    if (error.code === 'invalid_viewing' || error.code === 'invalid_dates') {
      return messages.errors.viewingInvalid[medium];
    }
    if (error.code === 'future_date') return messages.errors.viewingFuture[medium];
    if (error.code === 'duplicate_viewing') return messages.errors.viewingDuplicate[medium];
    if (error.code === 'pass_not_found') return messages.errors.passNotFound;
    if (error.code === 'restart_same_day') return messages.errors.restartSameDay;
    if (error.code === 'no_metadata_source') return messages.errors.noMetadataSource;
    if (error.code === 'time_limit_exceeded') {
      const left = (error.details as { availableMinutes?: unknown } | undefined)?.availableMinutes;
      return typeof left === 'number' && left > 0
        ? messages.errors.timeLimitExceeded(formatDuration(left))
        : messages.errors.timeLimitNone;
    }
    if (error.code === 'time_below_entries') return messages.errors.timeBelowEntries;
    if (error.code === 'comment_limit') return messages.community.commentLimit;
    if (error.code === 'steam_managed') return messages.errors.steamManaged;
    if (error.code === 'source_busy' || error.code === 'source_unavailable') {
      return messages.imports.sourceUnavailable;
    }
    if (error.status === 404) return messages.errors.notFound;
    return error.message;
  }
  return error instanceof Error ? error.message : messages.errors.generic;
}
