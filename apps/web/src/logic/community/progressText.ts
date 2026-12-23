import type { SeriesProgress } from '@metrack/domain';
import type { Messages } from '../../i18n/messages/Messages';

/** How far someone is in a series, as the end of a sentence that starts with their name. */
export function progressText(
  { state, season, episode, rewatch }: SeriesProgress,
  messages: Messages['community']['progress'],
): string {
  const at = episode === null ? null : `${season}x${String(episode).padStart(2, '0')}`;
  if (state === 'watching') {
    if (at === null) return rewatch ? messages.startedAgain(season) : messages.started(season);
    return rewatch ? messages.rewatching(at) : messages.watching(at);
  }
  if (state === 'paused') return messages.paused(at);
  if (state === 'dropped') return messages.dropped(at);
  return messages[state];
}
