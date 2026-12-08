import type { WrappedCard, WrappedItem, WrappedSummary } from '@metrack/domain';

/** The items whose banner can stand for the year, in order: the marathon's season, then the first item of the first best-of list. */
export function wrappedBannerCandidates(
  summary: WrappedSummary,
  cards: readonly WrappedCard[],
): WrappedItem[] {
  const firstBest = cards.find((card) => card.kind === 'best');
  return [
    summary.series.binge?.item,
    firstBest?.kind === 'best' ? firstBest.list.items[0]?.item : undefined,
  ].filter((item): item is WrappedItem => item !== undefined);
}
