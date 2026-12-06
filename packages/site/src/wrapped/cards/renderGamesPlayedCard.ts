import type { WrappedGamesPlayedCard } from '@metrack/domain';
import { escapeHtml } from '@metrack/export';
import type { WrappedContext } from '../WrappedContext.js';
import { wrappedLine, wrappedDatedRows } from '../wrappedRows.js';
import { wrappedArtSrc, wrappedBackdrop } from '../wrappedArt.js';
import { wrappedShell } from '../wrappedShell.js';

export function renderGamesPlayedCard(
  card: WrappedGamesPlayedCard,
  context: WrappedContext,
): string {
  const t = context.t.card.gamesPlayed;
  const first = card.played[0]?.item ?? card.finished[0]?.item;
  const hours =
    card.hours.periodMinutes !== null
      ? t.periodHours(card.hours.periodMinutes)
      : card.hours.lifetimeMinutes !== null
        ? t.lifetimeHours(card.hours.lifetimeMinutes)
        : null;
  const finished =
    card.finished.length === 0
      ? ''
      : `${wrappedLine(escapeHtml(t.finished))}${wrappedDatedRows(card.finished.slice(0, 4), context, t.date)}`;
  return wrappedShell({
    kind: 'games-played',
    kicker: t.kicker,
    art: wrappedBackdrop(wrappedArtSrc(first, context)),
    body: `<p class="wc-big">${escapeHtml(context.t.num(card.playedCount))}</p><p class="wc-mid">${escapeHtml(t.unit(card.playedCount))}</p>${card.started > 0 ? wrappedLine(escapeHtml(t.started(card.started))) : ''}${hours === null ? '' : wrappedLine(escapeHtml(hours))}${finished}`,
  });
}
