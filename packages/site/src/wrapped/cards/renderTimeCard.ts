import type { WrappedTimeCard } from '@metrack/domain';
import { escapeHtml } from '@metrack/export';
import type { WrappedContext } from '../WrappedContext.js';
import { wrappedLine, wrappedRows } from '../wrappedRows.js';
import { wrappedShell } from '../wrappedShell.js';

export function renderTimeCard(card: WrappedTimeCard, context: WrappedContext): string {
  const t = context.t.card.time;
  const days = t.days(card.minutes);
  const rows = [
    card.movies.minutes > 0 ? { label: t.movies, value: t.hours(card.movies.minutes) } : null,
    card.episodes.minutes > 0 ? { label: t.episodes, value: t.hours(card.episodes.minutes) } : null,
    card.books > 0 ? { label: t.books, value: t.hours(card.books) } : null,
    card.games !== null ? { label: t.games, value: t.hours(card.games) } : null,
    card.lifetimeGames !== null
      ? { label: t.lifetimeGames, value: t.hours(card.lifetimeGames) }
      : null,
  ].flatMap((row) => (row === null ? [] : [{ label: escapeHtml(row.label), value: row.value }]));
  const missing =
    card.missingRuntime > 0
      ? `<p class="wc-note">${escapeHtml(t.missing(card.missingRuntime))}</p>`
      : '';
  return wrappedShell({
    kind: 'time',
    kicker: t.kicker,
    body: `<p class="wc-big">${escapeHtml(t.hours(card.minutes))}</p>${days === null ? '' : wrappedLine(escapeHtml(days))}${wrappedRows(rows)}${missing}`,
  });
}
