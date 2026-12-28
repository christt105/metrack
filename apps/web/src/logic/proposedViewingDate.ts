import { isUndatedWatch, liveViewings, type Viewing } from '@metrack/domain';

/**
 * The date offered when adding a viewing to a watched episode: the season's finish for an episode watched on an
 * unknown date, and today otherwise.
 */
export function proposedViewingDate(
  viewings: readonly Viewing[],
  seasonFinish: string | null,
  today: string,
): string {
  return isUndatedWatch(liveViewings(viewings)) ? (seasonFinish ?? today) : today;
}
