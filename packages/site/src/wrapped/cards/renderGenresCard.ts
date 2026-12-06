import type { WrappedGenresCard } from '@metrack/domain';
import { escapeHtml } from '@metrack/export';
import type { WrappedContext } from '../WrappedContext.js';
import { wrappedLine } from '../wrappedRows.js';
import { wrappedShell } from '../wrappedShell.js';
import { percentOf, renderStatBars } from '../../renderStatBars.js';

export function renderGenresCard(card: WrappedGenresCard, context: WrappedContext): string {
  const t = context.t.card.genres;
  const top = Math.max(1, card.genres[0]?.count ?? 1);
  const bars = renderStatBars(
    card.genres.map((genre) => ({
      name: escapeHtml(genre.name),
      percent: Math.max(8, percentOf(genre.count, top)),
      value: context.t.num(genre.count),
    })),
  );
  return wrappedShell({
    kind: 'genres',
    kicker: t.kicker,
    body: `<h2 class="wc-big word">${escapeHtml(card.genres[0]?.name ?? '')}</h2>${wrappedLine(escapeHtml(t.caption))}${bars}`,
  });
}
