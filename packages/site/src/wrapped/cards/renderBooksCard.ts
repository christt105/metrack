import type { WrappedBooksCard } from '@metrack/domain';
import { escapeHtml } from '@metrack/export';
import type { WrappedContext } from '../WrappedContext.js';
import { wrappedLine, wrappedDatedRows } from '../wrappedRows.js';
import { wrappedShell } from '../wrappedShell.js';

export function renderBooksCard(card: WrappedBooksCard, context: WrappedContext): string {
  const t = context.t.card.books;
  const { books } = card;
  return wrappedShell({
    kind: 'books',
    kicker: t.kicker,
    body: `<p class="wc-big">${escapeHtml(context.t.num(books.count))}</p><p class="wc-mid">${escapeHtml(t.unit(books.count))}</p>${books.pages > 0 ? wrappedLine(escapeHtml(t.pages(books.pages))) : ''}${wrappedDatedRows(books.items.slice(0, 5), context, t.date)}${books.missingPages > 0 ? `<p class="wc-note">${escapeHtml(t.missingPages(books.missingPages))}</p>` : ''}`,
  });
}
