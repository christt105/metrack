import type { WrappedCard, WrappedSummary } from '@metrack/domain';
import { wrappedCards } from '@metrack/domain';
import { escapeHtml } from '@metrack/export';
import type { Library } from '../Library.js';
import { ownerName } from '../ownerName.js';
import { renderLayout } from '../renderLayout.js';
import type { WrappedContext } from './WrappedContext.js';
import { renderWrappedCard } from './renderWrappedCard.js';
import { wrappedArtVariant } from './wrappedArtVariant.js';
import { wrappedImagePageData } from './wrappedImagePageData.js';
import { wrappedShareCard, wrappedShareText } from './wrappedShare.js';

/**
 * The public summary of a year, `/u/<handle>/wrapped/<year>/`: the cards `wrappedCards` tells for the summary, laid out as a masonry between the full-width intro and closing cards, readable without a script. `summary` must be computed from what the public pages show; `origin` makes the shared picture an absolute address.
 */
export function renderWrapped(library: Library, summary: WrappedSummary, origin = ''): string {
  const context: WrappedContext = { library, t: library.messages.wrapped };
  const name = ownerName(library);
  const cards = wrappedCards(summary);
  const draw = (card: WrappedCard): string => renderWrappedCard(card, context, name);
  const top = cards
    .filter((card) => card.kind === 'intro')
    .map(draw)
    .join('');
  const bottom = cards
    .filter((card) => card.kind === 'closing')
    .map(draw)
    .join('');
  let arts = 0;
  const flow = cards
    .filter((card) => card.kind !== 'intro' && card.kind !== 'closing')
    .map((card) => {
      const html = draw(card);
      return html.includes(' wc-has-art"') ? wrappedArtVariant(html, arts++) : html;
    })
    .join('');
  const title = context.t.title(name, summary.year, summary.inProgress);
  return renderLayout({
    library,
    title,
    description: wrappedShareText(summary, context),
    active: null,
    share: wrappedShareCard(summary, cards, context, origin),
    data: wrappedImagePageData(library, summary, origin),
    page: `<main class="wrapped" aria-label="${escapeHtml(context.t.region)}">${top}<div class="wm-flow">${flow}</div>${bottom}</main>`,
  });
}
