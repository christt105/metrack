import type { WrappedPass } from './WrappedPass.js';
import type { WrappedPeriod } from './WrappedPeriod.js';
import { inPeriod } from './inPeriod.js';

/** The passes finished in the period, in date order. */
export function finishedIn<T>(
  passes: readonly WrappedPass<T>[],
  period: WrappedPeriod,
): (WrappedPass<T> & { finishedAt: string })[] {
  return passes
    .filter((pass): pass is WrappedPass<T> & { finishedAt: string } =>
      inPeriod(pass.finishedAt, period),
    )
    .sort((a, b) => a.finishedAt.localeCompare(b.finishedAt));
}
