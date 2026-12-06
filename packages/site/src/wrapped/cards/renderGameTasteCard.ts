import type { WrappedGameTasteCard } from '@metrack/domain';
import { escapeHtml } from '@metrack/export';
import type { WrappedContext } from '../WrappedContext.js';
import { wrappedShell } from '../wrappedShell.js';

function chips(
  heading: string,
  entries: { name: string; count: number }[],
  label: (name: string, count: number) => string,
): string {
  if (entries.length === 0) return '';
  const items = entries
    .map((entry) => `<li>${escapeHtml(label(entry.name, entry.count))}</li>`)
    .join('');
  return `<h2 class="wc-mid">${escapeHtml(heading)}</h2><ul class="wc-chips">${items}</ul>`;
}

export function renderGameTasteCard(card: WrappedGameTasteCard, context: WrappedContext): string {
  const t = context.t.card.gameTaste;
  return wrappedShell({
    kind: 'game-taste',
    kicker: t.kicker,
    body: `${chips(t.genres, card.genres, t.entry)}${chips(t.platforms, card.platforms, t.entry)}`,
  });
}
