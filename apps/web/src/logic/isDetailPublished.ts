import { isPublished, isSeriesPublished } from '@metrack/domain';
import type { Collection, Season, SeriesDetail } from '@metrack/domain';
import type { AnyDetail } from '../api/AnyDetail';

/**
 * Whether the public page shows the item: not pending review, a series with at least one shown season or none,
 * and a season of the ordering the user follows, which needs the detail of its series.
 */
export function isDetailPublished(
  collection: Collection,
  detail: AnyDetail,
  series: SeriesDetail | null,
): boolean {
  if (collection === 'series') return isSeriesPublished((detail as SeriesDetail).seasons);
  if (!('pendingReview' in detail) || !isPublished(detail)) return false;
  if (collection !== 'seasons') return true;
  return series?.seasons.some((season: Season) => season.id === detail.id) ?? false;
}
