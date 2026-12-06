import type { WrappedMonthCard } from '@metrack/domain';
import { escapeHtml } from '@metrack/export';
import type { WrappedContext } from '../WrappedContext.js';
import { wrappedLine } from '../wrappedRows.js';
import { wrappedShell } from '../wrappedShell.js';

const CELL = 10;
const HEIGHT = 100;

function chart(card: WrappedMonthCard, context: WrappedContext): string {
  const t = context.t.card.month;
  const top = Math.max(1, ...card.months.map((month) => month.count));
  const bars = card.months
    .map((month, index) => {
      const height = Math.max(4, Math.round((month.count / top) * HEIGHT));
      const best = month.month === card.best.month ? ' best' : '';
      return `<rect class="wc-month-bar${best}" x="${index * CELL + 1}" y="${HEIGHT - height}" width="${CELL - 2}" height="${height}" rx="1.5"><title>${escapeHtml(t.bar(month.month, month.count))}</title></rect>`;
    })
    .join('');
  const initials = card.months
    .map((month) => `<li>${escapeHtml(t.initial(month.month))}</li>`)
    .join('');
  return `<svg class="wc-months" viewBox="0 0 ${card.months.length * CELL} ${HEIGHT}" preserveAspectRatio="none" role="img" aria-label="${escapeHtml(card.months.map((month) => t.bar(month.month, month.count)).join(', '))}" focusable="false">${bars}</svg><ol class="wc-initials" aria-hidden="true">${initials}</ol>`;
}

export function renderMonthCard(card: WrappedMonthCard, context: WrappedContext): string {
  const t = context.t.card.month;
  const record = card.recordDay;
  return wrappedShell({
    kind: 'month',
    kicker: t.kicker,
    body: `<h2 class="wc-mid">${escapeHtml(t.title(card.best.month))}</h2>${wrappedLine(escapeHtml(t.things(card.best.count)))}${chart(card, context)}${record === null ? '' : wrappedLine(escapeHtml(t.record(record.date, record.count)))}`,
  });
}
