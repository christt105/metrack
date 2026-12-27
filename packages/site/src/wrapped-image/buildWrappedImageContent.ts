import { wrappedCards, type WrappedItem, type WrappedSummary } from '@metrack/domain';
import { wrappedBannerCandidates } from '../wrapped/wrappedBannerCandidates.js';
import type { WrappedImageContent } from './WrappedImageContent.js';
import type { WrappedImageContentOptions } from './WrappedImageContentOptions.js';
import type { WrappedImageCount } from './WrappedImageCount.js';
import type { WrappedImageFact } from './WrappedImageFact.js';
import type { WrappedImageTexts } from './WrappedImageTexts.js';

const MAX_COUNTS = 6;

function titleOf(item: WrappedItem, t: WrappedImageTexts): string {
  return item.kind === 'season' && item.seasonNumber !== null
    ? t.seasonTitle(item.title, item.seasonNumber)
    : item.title;
}

function counts(summary: WrappedSummary, t: WrappedImageTexts): WrappedImageCount[] {
  const { totals } = summary;
  const all: [number, (n: number) => string][] = [
    [totals.movies, t.movies],
    [totals.episodes, t.episodes],
    [totals.seasonsFinished, t.seasons],
    [totals.gamesFinished, t.games],
    [totals.books, t.books],
    [totals.reviews, t.reviews],
    [summary.calendar.activeDays, t.activeDays],
  ];
  return all
    .filter(([n]) => n > 0)
    .slice(0, MAX_COUNTS)
    .map(([n, label]) => ({ value: t.num(n), label: label(n) }));
}

function facts(summary: WrappedSummary, t: WrappedImageTexts): WrappedImageFact[] {
  const binge = summary.series.binge?.item;
  const game = summary.games.gameOfYear?.item;
  const genre = summary.genres[0]?.name ?? summary.games.genres[0]?.name;
  const month = summary.calendar.bestMonth?.month;
  const all: [string, string | undefined][] = [
    [t.binge, binge && titleOf(binge, t)],
    [t.gameOfYear, game && titleOf(game, t)],
    [t.genre, genre],
    [t.month, month && t.monthName(month)],
  ];
  return all.flatMap(([label, value]) => (value ? [{ label, value }] : []));
}

/** What the shared image of a summary shows: the headline numbers, up to four facts that are present, the closing card's covers and the marathon's banner (else the first best-of banner, like a shared link). The summary must be the public one, so the image tells nothing the public page does not. */
export function buildWrappedImageContent(
  summary: WrappedSummary,
  t: WrappedImageTexts,
  options: WrappedImageContentOptions,
): WrappedImageContent {
  const minutes = summary.time.minutes;
  const banner = wrappedBannerCandidates(summary, wrappedCards(summary))
    .map((item) => options.imageSrc(item.banner, 'banner'))
    .find((src) => src !== null);
  return {
    year: summary.year,
    kicker: t.kicker(summary.year),
    title: t.title(options.name, summary.year, summary.inProgress),
    hours: minutes > 0 ? t.hours(minutes) : null,
    hoursLine: minutes > 0 ? t.days(minutes) : null,
    counts: counts(summary, t),
    facts: facts(summary, t),
    covers: summary.covers.map((item) => options.imageSrc(item.cover, 'thumb')),
    banner: banner ?? null,
    address: options.address,
    period: t.period(summary.start, summary.end),
    fileName: `metrack-wrapped-${summary.year}`,
    shareTitle: t.shareTitle(summary.year),
  };
}
