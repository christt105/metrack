import type { WrappedBestCard } from '@metrack/domain';
import type { WrappedContext } from '../WrappedContext.js';
import { wrappedLine } from '../wrappedRows.js';
import { wrappedArtSrc, wrappedBackdrop } from '../wrappedArt.js';
import { wrappedCovers } from '../wrappedCovers.js';
import { wrappedRating } from '../wrappedRating.js';
import { wrappedShell } from '../wrappedShell.js';
import { escapeHtml } from '@metrack/export';

export function renderBestCard(card: WrappedBestCard, context: WrappedContext): string {
  const t = context.t.card.best;
  const { list } = card;
  const items = list.items.map((entry) => entry.item);
  return wrappedShell({
    kind: 'best',
    kicker: t.kicker(list.category),
    tone: list.rating === 7 ? 'crown' : undefined,
    art: wrappedBackdrop(wrappedArtSrc(items[0], context)),
    body: `<h2 class="wc-mid">${wrappedRating(list.rating, context, 34)}</h2>${wrappedLine(escapeHtml(t.count(list.total)))}${wrappedCovers(items, context)}`,
  });
}
