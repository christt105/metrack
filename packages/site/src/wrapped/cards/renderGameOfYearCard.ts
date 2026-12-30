import type { WrappedGameOfYearCard } from '@metrack/domain';
import { escapeHtml } from '@metrack/export';
import type { WrappedContext } from '../WrappedContext.js';
import { wrappedLine } from '../wrappedRows.js';
import { wrappedArtSrc, wrappedBackdrop } from '../wrappedArt.js';
import { wrappedRating } from '../wrappedRating.js';
import { wrappedShell } from '../wrappedShell.js';

export function renderGameOfYearCard(card: WrappedGameOfYearCard, context: WrappedContext): string {
  const t = context.t.card.gameOfYear;
  const { game } = card;
  const line =
    game.reason === 'rating' || game.reason === 'finishedRating'
      ? t[game.reason]
      : game.minutes === null
        ? null
        : game.reason === 'periodHours'
          ? t.periodHours(game.minutes)
          : t.lifetimeHours(game.minutes);
  return wrappedShell({
    kind: 'game-of-year',
    kicker: t.kicker,
    tone: 'gold',
    art: wrappedBackdrop(wrappedArtSrc(game.item, context)),
    body: `<h2 class="wc-big word">${escapeHtml(game.item.title)}</h2>${line === null ? '' : wrappedLine(escapeHtml(line))}${game.item.rating === null ? '' : `<p class="wc-mid">${wrappedRating(game.item.rating, context, 28)}</p>`}`,
  });
}
