import type { WrappedMoviesCard } from '@metrack/domain';
import { escapeHtml } from '@metrack/export';
import type { WrappedContext } from '../WrappedContext.js';
import { wrappedLine, wrappedRows } from '../wrappedRows.js';
import { wrappedTitle } from '../wrappedTitle.js';
import { wrappedShell } from '../wrappedShell.js';

export function renderMoviesCard(card: WrappedMoviesCard, context: WrappedContext): string {
  const t = context.t.card.movies;
  const { movies } = card;
  const rows = [
    ...(movies.first
      ? [
          {
            label: `${escapeHtml(t.first)}: ${wrappedTitle(movies.first.item, context)}`,
            value: t.date(movies.first.date),
          },
        ]
      : []),
    ...(movies.last
      ? [
          {
            label: `${escapeHtml(t.last)}: ${wrappedTitle(movies.last.item, context)}`,
            value: t.date(movies.last.date),
          },
        ]
      : []),
    ...(movies.longest
      ? [
          {
            label: `${escapeHtml(t.longest)}: ${wrappedTitle(movies.longest.item, context)}`,
            value: t.duration(movies.longest.minutes),
          },
        ]
      : []),
    ...(movies.director
      ? [
          {
            label: escapeHtml(t.director),
            value: t.directorCount(movies.director.name, movies.director.count),
          },
        ]
      : []),
  ];
  const rewatched =
    movies.rewatched.length === 0
      ? ''
      : wrappedLine(
          `${escapeHtml(t.rewatched)}: <b>${movies.rewatched.map((entry) => wrappedTitle(entry.item, context)).join(', ')}</b>`,
        );
  return wrappedShell({
    kind: 'movies',
    kicker: t.kicker,
    body: `<p class="wc-big">${escapeHtml(context.t.num(card.count))}</p><p class="wc-mid">${escapeHtml(t.unit(card.count))}</p>${wrappedRows(rows)}${rewatched}`,
  });
}
