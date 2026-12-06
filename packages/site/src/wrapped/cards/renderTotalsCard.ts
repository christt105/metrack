import type { WrappedTotalsCard } from '@metrack/domain';
import { escapeHtml } from '@metrack/export';
import type { WrappedContext } from '../WrappedContext.js';
import { wrappedLine, wrappedRows } from '../wrappedRows.js';
import { WRAPPED_TOTAL_KEYS } from '../wrappedTotalKeys.js';
import { wrappedShell } from '../wrappedShell.js';
import { wrappedTitleText } from '../wrappedTitle.js';

export function renderTotalsCard(card: WrappedTotalsCard, context: WrappedContext): string {
  const t = context.t.card.totals;
  const rows = WRAPPED_TOTAL_KEYS.filter((key) => card.totals[key] > 0).map((key) => ({
    label: escapeHtml(t[key]),
    value: t.value(card.totals[key]),
  }));
  const most = card.mostEpisodes;
  return wrappedShell({
    kind: 'totals',
    kicker: t.kicker,
    body: `${wrappedRows(rows)}${most === null ? '' : wrappedLine(escapeHtml(t.mostEpisodes(wrappedTitleText(most.item, context), most.episodes)))}`,
  });
}
