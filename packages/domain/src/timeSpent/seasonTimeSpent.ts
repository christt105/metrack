import { seasonEpisodeViewings } from './seasonEpisodeViewings.js';
import type { SeasonTimeInput } from './SeasonTimeInput.js';
import { tallyTimeSpent } from './tallyTimeSpent.js';
import type { TimeSpent } from './TimeSpent.js';
import type { YearOf } from './YearOf.js';
import { yearOfDate } from './yearOfDate.js';

/**
 * The time spent on a season: the running time of every viewing of every watched episode, rewatches included (see `seasonEpisodeViewings`). Viewings without a running time count for nothing. `yearOf` places each date in a year, the calendar year by default.
 */
export function seasonTimeSpent(
  input: SeasonTimeInput,
  yearOf: YearOf = yearOfDate,
): TimeSpent | null {
  return tallyTimeSpent(
    seasonEpisodeViewings(input).flatMap((viewing) =>
      viewing.minutes === null ? [] : [{ year: yearOf(viewing.date), minutes: viewing.minutes }],
    ),
  );
}
