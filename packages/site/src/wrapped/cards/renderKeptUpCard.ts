import type { WrappedKeptUpCard } from '@metrack/domain';
import { escapeHtml } from '@metrack/export';
import type { WrappedContext } from '../WrappedContext.js';
import { wrappedArtSrc, wrappedBackdrop } from '../wrappedArt.js';
import { wrappedLine } from '../wrappedRows.js';
import { wrappedShell } from '../wrappedShell.js';
import { wrappedTitleText } from '../wrappedTitle.js';

export function renderKeptUpCard(card: WrappedKeptUpCard, context: WrappedContext): string {
  const t = context.t.card.keptUp;
  const { item, episodes, meanDays } = card.keptUp;
  return wrappedShell({
    kind: 'kept-up',
    kicker: t.kicker,
    art: wrappedBackdrop(wrappedArtSrc(item, context)),
    body: `<h2 class="wc-big word">${escapeHtml(t.title(wrappedTitleText(item, context)))}</h2>${wrappedLine(escapeHtml(t.line(episodes, meanDays)))}`,
  });
}
