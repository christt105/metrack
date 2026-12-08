import type { WrappedSummary } from '@metrack/domain';
import { wrappedCards } from '@metrack/domain';
import { escapeHtml } from '@metrack/export';
import type { Library } from '../Library.js';
import { ownerName } from '../ownerName.js';
import { renderLayout } from '../renderLayout.js';
import type { WrappedContext } from './WrappedContext.js';
import { renderWrappedCard } from './renderWrappedCard.js';
import { wrappedImagePageData } from './wrappedImagePageData.js';
import { wrappedShareCard, wrappedShareText } from './wrappedShare.js';

/**
 * The public summary of a year, `/u/<handle>/wrapped/<year>/`: the cards `wrappedCards` tells for the summary, stacked as one scrolling page that needs no script. `summary` must be computed from what the public pages show; `origin` makes the shared picture an absolute address.
 */
export function renderWrapped(library: Library, summary: WrappedSummary, origin = ''): string {
  const context: WrappedContext = { library, t: library.messages.wrapped };
  const name = ownerName(library);
  const cards = wrappedCards(summary);
  const title = context.t.title(name, summary.year);
  return renderLayout({
    library,
    title,
    description: wrappedShareText(summary, context),
    active: null,
    share: wrappedShareCard(summary, cards, context, origin),
    data: wrappedImagePageData(library, summary, origin),
    page: `<main class="wrapped" aria-label="${escapeHtml(context.t.region)}">${cards.map((card) => renderWrappedCard(card, context, name)).join('')}</main>`,
  });
}
