import {
  computeWrapped,
  isWrappedAvailable,
  isWrappedInProgress,
  wrappedAsOf,
  wrappedPeriodOf,
  wrappedYears,
  type WrappedInput,
  type WrappedSummary,
} from '@metrack/domain';
import type { PublicSiteSources } from '../site/PublicSiteSources.js';
import type { UserScope } from '../users/UserScope.js';
import { loadWrappedInput } from './loadWrappedInput.js';
import type { WrappedCache } from './WrappedCache.js';

const YEARS_KEY = 'wrapped-years.json';
const FAR_FUTURE = '9999-12-31';
const PUBLIC = { publicOnly: true };

/**
 * The yearly summaries of a user, computed from their whole library. With a cache, each answer is computed once per change of the library (and at most once a day otherwise); without one, on every call. The summary of a year is ready from November 20 of that year, while it is still running, and only when it has something dated.
 */
export class WrappedService {
  constructor(
    private readonly sources: PublicSiteSources,
    private readonly scope: UserScope,
    private readonly cache: WrappedCache | null,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /** The years the user can open, newest first. */
  async years(userId: number): Promise<number[]> {
    const all = await this.cached<number[]>(userId, YEARS_KEY, (input) =>
      wrappedYears(input, FAR_FUTURE),
    );
    return all.filter((year) => isWrappedAvailable(year, this.today()));
  }

  /** The summary of `year`, or null when it is not ready or has nothing dated. */
  async summary(userId: number, year: number): Promise<WrappedSummary | null> {
    if (!isWrappedAvailable(year, this.today())) return null;
    const summary = await this.cached<WrappedSummary>(userId, `wrapped-${year}.json`, (input) =>
      computeWrapped(input, wrappedPeriodOf(year)),
    );
    return summary.datedCount === 0 ? null : wrappedAsOf(summary, this.today());
  }

  /** What a stored page of the summary of `year` depends on besides the library: the day while the year is still running, nothing afterwards. */
  renderVariant(year: number): string {
    const today = this.today();
    return isWrappedInProgress(year, today) ? `.so-far-${today}` : '';
  }

  /** The newest year whose summary is ready today, whoever the user is: it changes on November 20, which is what makes a stored page that links the summaries go stale. */
  latestYear(): number {
    const now = this.today();
    const year = Number(now.slice(0, 4));
    return isWrappedAvailable(year, now) ? year : year - 1;
  }

  /** The years the user's public summary can show, newest first: those with something dated that is not pending review. */
  async publicYears(userId: number): Promise<number[]> {
    const input = await loadWrappedInput(this.sources, this.scope, userId);
    return wrappedYears(input, FAR_FUTURE, PUBLIC).filter((year) =>
      isWrappedAvailable(year, this.today()),
    );
  }

  /** The summary of `year` computed from what the public pages show, or null when it is not ready or has nothing dated. Never cached here: the rendered public page is. */
  async publicSummary(userId: number, year: number): Promise<WrappedSummary | null> {
    if (!isWrappedAvailable(year, this.today())) return null;
    const input = await loadWrappedInput(this.sources, this.scope, userId);
    const summary = computeWrapped(input, wrappedPeriodOf(year), PUBLIC);
    return summary.datedCount === 0 ? null : wrappedAsOf(summary, this.today());
  }

  private async cached<T>(
    userId: number,
    cacheKey: string,
    compute: (input: WrappedInput) => T,
  ): Promise<T> {
    const entry = this.cache ? await this.cache.lookup(userId, cacheKey) : null;
    if (entry?.body) return JSON.parse(entry.body) as T;
    const value = compute(await loadWrappedInput(this.sources, this.scope, userId));
    if (this.cache && entry) {
      await this.cache
        .store(userId, cacheKey, entry.version, JSON.stringify(value))
        .catch(() => undefined);
    }
    return value;
  }

  private today(): string {
    return this.now().toISOString().slice(0, 10);
  }
}
