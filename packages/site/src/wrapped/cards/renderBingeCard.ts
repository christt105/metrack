import type { WrappedBingeCard } from '@metrack/domain';
import { escapeHtml } from '@metrack/export';
import type { WrappedContext } from '../WrappedContext.js';
import { wrappedLine } from '../wrappedRows.js';
import { wrappedTitle } from '../wrappedTitle.js';
import { wrappedArtSrc, wrappedBackdrop } from '../wrappedArt.js';
import { wrappedShell } from '../wrappedShell.js';

export function renderBingeCard(card: WrappedBingeCard, context: WrappedContext): string {
  const t = context.t.card.binge;
  const { binge } = card;
  const line =
    binge.reason === 'pace' && binge.days !== null
      ? t.pace(binge.episodes, binge.days)
      : t.most(binge.episodes);
  return wrappedShell({
    kind: 'binge',
    kicker: t.kicker,
    art: wrappedBackdrop(wrappedArtSrc(binge.item, context)),
    body: `<h2 class="wc-big word">${wrappedTitle(binge.item, context)}</h2>${wrappedLine(escapeHtml(line))}${binge.perDay === null ? '' : `<p class="wc-mid">${escapeHtml(t.perDay(binge.perDay))}</p>`}`,
  });
}
