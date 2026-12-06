import type { Tracking } from '../Tracking.js';
import type { WrappedItem } from './WrappedItem.js';
import type { WrappedPass } from './WrappedPass.js';

/** The first viewing and every rewatch of an item that have a date. */
export function passesOf<T extends Tracking>(source: T, item: WrappedItem): WrappedPass<T>[] {
  return [
    { startedAt: source.startedAt, finishedAt: source.finishedAt, rewatch: false },
    ...source.rewatches.map((viewing) => ({
      startedAt: viewing.startedAt,
      finishedAt: viewing.finishedAt,
      rewatch: true,
    })),
  ]
    .filter((pass) => pass.startedAt !== null || pass.finishedAt !== null)
    .map((pass) => ({ ...pass, source, item }));
}
