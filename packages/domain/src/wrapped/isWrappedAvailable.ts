import { WRAPPED_OPENS_ON } from './WRAPPED_OPENS_ON.js';

/** Whether the summary of `year` is ready on `today` (`YYYY-MM-DD`): from `WRAPPED_OPENS_ON` of that year. */
export function isWrappedAvailable(year: number, today: string): boolean {
  return today >= `${year}-${WRAPPED_OPENS_ON}`;
}
