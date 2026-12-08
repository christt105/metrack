import type { WrappedClosingCard } from '@metrack/domain';
import { escapeHtml } from '@metrack/export';
import type { WrappedContext } from '../WrappedContext.js';
import { wrappedLine } from '../wrappedRows.js';
import { wrappedCovers } from '../wrappedCovers.js';
import { wrappedShell } from '../wrappedShell.js';
import { wrappedSummaryLine } from '../wrappedSummaryLine.js';
import { homePath } from '../../sitePaths.js';

function imageControls(context: WrappedContext): string {
  const t = context.t.imageShare;
  const chip = (format: string, label: string, pressed: boolean) =>
    `<button type="button" class="chip" data-format="${format}" aria-pressed="${pressed}">${escapeHtml(label)}</button>`;
  return `<div class="wc-image" id="wrapped-image" hidden><div class="chips" role="group" aria-label="${escapeHtml(t.format)}">${chip('story', t.story, true)}${chip('post', t.post, false)}</div><button type="button" class="button" id="wrapped-image-share">${escapeHtml(t.button)}</button><p class="wc-line small" id="wrapped-image-status" role="status"></p></div>`;
}

export function renderClosingCard(card: WrappedClosingCard, context: WrappedContext): string {
  const t = context.t.card.closing;
  const summary = wrappedSummaryLine(card.totals, card.minutes, context.t);
  return wrappedShell({
    kind: 'closing',
    kicker: t.kicker(card.year),
    body: `${card.covers.length > 0 ? wrappedCovers(card.covers, context) : ''}${summary === '' ? '' : `<p class="wc-sum">${escapeHtml(summary)}</p>`}${card.undatedCount > 0 ? wrappedLine(escapeHtml(t.undated(card.undatedCount)), 'small') : ''}${imageControls(context)}<p class="wc-back"><a class="button" href="${escapeHtml(homePath(context.library.handle))}">${escapeHtml(context.t.back)}</a></p>`,
  });
}
