import type { Season } from '@metrack/domain';
import type { ReleasePreload } from '../storage/repositories/ReleasePreload.js';
import type { SeasonRepository } from '../storage/repositories/SeasonRepository.js';

type Used = 'listByOrdering' | 'listOrderingsInUse' | 'create' | 'updateCatalog';

/**
 * The season reads of a release check answered from what was read once for the whole batch; writes, and the
 * reads of a series the batch did not preload, go to the repository.
 */
export class PreloadedSeasons implements Pick<SeasonRepository, Used> {
  constructor(
    private readonly preload: ReleasePreload,
    private readonly inner: Pick<SeasonRepository, Used>,
  ) {}

  async listByOrdering(seriesId: number, episodeGroup: string | null): Promise<Season[]> {
    const loaded = this.preload.seasons.get(seriesId);
    if (!loaded && !this.preload.groups.has(seriesId)) {
      return this.inner.listByOrdering(seriesId, episodeGroup);
    }
    return (loaded ?? []).filter((season) => season.episodeGroup === episodeGroup);
  }

  async listOrderingsInUse(seriesId: number): Promise<(string | null)[]> {
    const groups = this.preload.groups.get(seriesId);
    if (!groups) return this.inner.listOrderingsInUse(seriesId);
    return [...new Set(['', ...groups])].sort().map((group) => (group === '' ? null : group));
  }

  create(...args: Parameters<SeasonRepository['create']>): Promise<Season> {
    return this.inner.create(...args);
  }

  updateCatalog(...args: Parameters<SeasonRepository['updateCatalog']>): Promise<Season> {
    return this.inner.updateCatalog(...args);
  }
}
