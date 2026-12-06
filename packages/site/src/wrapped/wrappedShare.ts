import type { WrappedCard, WrappedSummary } from '@metrack/domain';
import { imageSrc } from '../imageSrc.js';
import type { ShareCard } from '../ShareCard.js';
import type { WrappedContext } from './WrappedContext.js';
import { wrappedSummaryLine } from './wrappedSummaryLine.js';

function banner(
  item: { banner: string | null } | undefined,
  context: WrappedContext,
  origin: string,
): string | null {
  const src =
    item === undefined ? null : imageSrc(item.banner, context.library.handle, 'banner', origin);
  return src !== null && src.startsWith('http') ? src : null;
}

/** The picture a shared link shows: the marathon's banner, else the banner of the first best-of item; none when neither has one. */
export function wrappedShareCard(
  summary: WrappedSummary,
  cards: readonly WrappedCard[],
  context: WrappedContext,
  origin: string,
): ShareCard {
  const firstBest = cards.find((card) => card.kind === 'best');
  const candidates = [
    summary.series.binge?.item,
    firstBest?.kind === 'best' ? firstBest.list.items[0]?.item : undefined,
  ];
  for (const item of candidates) {
    const image = banner(item, context, origin);
    if (image !== null) return { image, wide: true };
  }
  return { image: null, wide: false };
}

/** The headline totals of the year, for the text of a shared link. */
export function wrappedShareText(summary: WrappedSummary, context: WrappedContext): string {
  return wrappedSummaryLine(summary.totals, summary.time.minutes, context.t);
}
