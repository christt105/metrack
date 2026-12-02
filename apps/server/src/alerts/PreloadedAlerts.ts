import type { AlertKey, AlertSubjectType } from '@metrack/domain';
import type { ReleasePreload } from '../storage/repositories/ReleasePreload.js';
import type { ReleaseAlertRepository } from '../storage/repositories/ReleaseAlertRepository.js';

type Used = 'keysFor' | 'record';

/** The recorded alert keys of seasons answered from what was read once for the whole batch; movies and writes go to the repository. */
export class PreloadedAlerts implements Pick<ReleaseAlertRepository, Used> {
  constructor(
    private readonly preload: ReleasePreload,
    private readonly inner: Pick<ReleaseAlertRepository, Used>,
  ) {}

  async keysFor(subjectType: AlertSubjectType, subjectId: number): Promise<AlertKey[]> {
    if (subjectType !== 'season') return this.inner.keysFor(subjectType, subjectId);
    return [...(this.preload.alertKeys.get(subjectId) ?? [])];
  }

  record(...args: Parameters<ReleaseAlertRepository['record']>): Promise<boolean> {
    return this.inner.record(...args);
  }
}
