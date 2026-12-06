import type { WrappedThinCard } from '@metrack/domain';
import { escapeHtml } from '@metrack/export';
import type { WrappedContext } from '../WrappedContext.js';
import { wrappedLine, wrappedRows } from '../wrappedRows.js';
import { wrappedTitle } from '../wrappedTitle.js';
import { WRAPPED_TOTAL_KEYS } from '../wrappedTotalKeys.js';
import { wrappedShell } from '../wrappedShell.js';

export function renderThinCard(card: WrappedThinCard, context: WrappedContext): string {
  const t = context.t.card.thin;
  const totals = context.t.card.totals;
  const rows = WRAPPED_TOTAL_KEYS.filter((key) => card.totals[key] > 0).map((key) => ({
    label: escapeHtml(totals[key]),
    value: totals.value(card.totals[key]),
  }));
  const last = card.last !== null && card.last.item.id !== card.first?.item.id ? card.last : null;
  return wrappedShell({
    kind: 'thin',
    kicker: t.kicker,
    body: `<h2 class="wc-mid">${escapeHtml(t.title)}</h2>${wrappedRows(rows)}${card.playedCount > 0 ? wrappedLine(escapeHtml(t.games(card.playedCount))) : ''}${card.minutes > 0 ? wrappedLine(escapeHtml(t.time(card.minutes))) : ''}${card.first === null ? '' : wrappedLine(`${escapeHtml(t.first)}: <b>${wrappedTitle(card.first.item, context)}</b>`)}${last === null ? '' : wrappedLine(`${escapeHtml(t.last)}: <b>${wrappedTitle(last.item, context)}</b>`)}`,
  });
}
