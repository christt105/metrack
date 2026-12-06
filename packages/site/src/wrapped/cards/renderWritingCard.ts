import type { WrappedWritingCard } from '@metrack/domain';
import { escapeHtml } from '@metrack/export';
import type { WrappedContext } from '../WrappedContext.js';
import { wrappedLine } from '../wrappedRows.js';
import { wrappedTitle } from '../wrappedTitle.js';
import { wrappedShell } from '../wrappedShell.js';

export function renderWritingCard(card: WrappedWritingCard, context: WrappedContext): string {
  const t = context.t.card.writing;
  const { longest } = card;
  const excerpt =
    longest.excerpt === ''
      ? ''
      : `<blockquote class="wc-excerpt">${escapeHtml(longest.excerpt)}</blockquote>`;
  return wrappedShell({
    kind: 'writing',
    kicker: t.kicker,
    body: `<p class="wc-big">${escapeHtml(context.t.num(card.reviews))}</p><p class="wc-mid">${escapeHtml(t.unit(card.reviews))}</p>${wrappedLine(`${escapeHtml(t.longest)}: ${wrappedTitle(longest.item, context)} (${escapeHtml(t.length(longest.length))})`)}${excerpt}`,
  });
}
