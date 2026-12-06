import type { WrappedDatedItem } from '@metrack/domain';
import { escapeHtml } from '@metrack/export';
import type { WrappedContext } from './WrappedContext.js';
import { wrappedTitle } from './wrappedTitle.js';

/** A list of label and value pairs; the label is already HTML. */
export function wrappedRows(rows: { label: string; value: string }[]): string {
  if (rows.length === 0) return '';
  return `<ul class="wc-rows">${rows.map((row) => `<li class="wc-row"><span>${row.label}</span><b>${escapeHtml(row.value)}</b></li>`).join('')}</ul>`;
}

/** Items with the day each one happened. */
export function wrappedDatedRows(
  entries: readonly WrappedDatedItem[],
  context: WrappedContext,
  dateLabel: (date: string) => string,
): string {
  return wrappedRows(
    entries.map((entry) => ({
      label: wrappedTitle(entry.item, context),
      value: dateLabel(entry.date),
    })),
  );
}

export function wrappedLine(html: string, className = ''): string {
  return `<p class="wc-line${className === '' ? '' : ` ${className}`}">${html}</p>`;
}
