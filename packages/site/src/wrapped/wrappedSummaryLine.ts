import type { WrappedTotals } from '@metrack/domain';
import type { WrappedMessages } from '../messages/WrappedMessages.js';

/** The headline figures of a year in one line: movies, episodes, finished games, books and hours. */
export function wrappedSummaryLine(
  totals: WrappedTotals,
  minutes: number,
  messages: WrappedMessages,
): string {
  const t = messages.card.closing;
  const parts: string[] = [];
  if (totals.movies > 0) parts.push(t.movies(totals.movies));
  if (totals.episodes > 0) parts.push(t.episodes(totals.episodes));
  if (totals.gamesFinished > 0) parts.push(t.games(totals.gamesFinished));
  if (totals.books > 0) parts.push(t.books(totals.books));
  if (minutes > 0) parts.push(t.hours(minutes));
  return parts.join(' · ');
}
