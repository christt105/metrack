import type { WrappedGameAchievementsCard } from '@metrack/domain';
import { escapeHtml } from '@metrack/export';
import type { WrappedContext } from '../WrappedContext.js';
import { wrappedArtSrc, wrappedBackdrop } from '../wrappedArt.js';
import { wrappedCovers } from '../wrappedCovers.js';
import { wrappedShell } from '../wrappedShell.js';
import { icon } from '../../icon.js';

export function renderGameAchievementsCard(
  card: WrappedGameAchievementsCard,
  context: WrappedContext,
): string {
  const t = context.t.card.achievements;
  const perfect = card.perfect.map((entry) => entry.item).slice(0, 4);
  const games =
    perfect.length === 0
      ? ''
      : `<h3 class="wc-heading">${escapeHtml(t.perfect)}</h3>${wrappedCovers(perfect, context, 4)}`;
  return wrappedShell({
    kind: 'game-achievements',
    kicker: t.kicker,
    tone: 'gold',
    art: wrappedBackdrop(wrappedArtSrc(perfect[0], context)),
    body: `<p class="wc-trophy">${icon('trophy', 48)}</p><p class="wc-big gold">${escapeHtml(context.t.num(card.achievements))}</p><p class="wc-mid">${escapeHtml(t.unit(card.achievements))}</p>${games}`,
  });
}
