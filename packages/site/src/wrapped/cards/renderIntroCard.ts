import type { WrappedIntroCard } from '@metrack/domain';
import { escapeHtml } from '@metrack/export';
import type { WrappedContext } from '../WrappedContext.js';
import { wrappedLine } from '../wrappedRows.js';
import { wrappedShell } from '../wrappedShell.js';

export function renderIntroCard(
  card: WrappedIntroCard,
  context: WrappedContext,
  name: string,
): string {
  const t = context.t.card.intro;
  return wrappedShell({
    kind: 'intro',
    kicker: t.kicker,
    body: `<h1 class="wc-big word">${escapeHtml(context.t.title(name, card.year, card.inProgress))}</h1>${wrappedLine(escapeHtml(t.period(card.start, card.end)))}<p class="wc-mid">${escapeHtml(t.active(card.activeDays))}</p>`,
  });
}
