import { HomeReleaseStore } from '../alerts/HomeReleaseStore.js';
import { PreloadedAlerts } from '../alerts/PreloadedAlerts.js';
import { PreloadedSeasons } from '../alerts/PreloadedSeasons.js';
import { ReleaseTitleChecker } from '../alerts/ReleaseTitleChecker.js';
import { ScheduledReleaseChecks } from '../alerts/ScheduledReleaseChecks.js';
import { D1ReleaseCheckRepository } from '../storage/d1/D1ReleaseCheckRepository.js';
import { D1ReleasePreloader } from '../storage/d1/D1ReleasePreloader.js';
import { D1ReleaseWriteBuffer } from '../storage/d1/D1ReleaseWriteBuffer.js';
import { D1SeasonRepository } from '../storage/d1/D1SeasonRepository.js';
import type { ReleaseChecksSetup } from './ReleaseChecksSetup.js';

/** The release checks of the Worker: due titles from D1, each user's seasons and alerts read once per pass, writes sent once at its end. */
export function createScheduledReleaseChecks(setup: ReleaseChecksSetup): ScheduledReleaseChecks {
  const { db, scope, repositories, source, logger } = setup;
  const preloader = new D1ReleasePreloader(db, scope, new D1SeasonRepository(db, scope));
  return new ScheduledReleaseChecks({
    checks: new D1ReleaseCheckRepository(db),
    scope,
    newWrites: () => new D1ReleaseWriteBuffer(db),
    checkerFor: (userId, seriesIds, writes) =>
      scope.run(userId, async () => {
        const preload = await preloader.load(seriesIds);
        return new ReleaseTitleChecker({
          store: new HomeReleaseStore({
            movies: repositories.movies,
            series: {
              listFollowed: () => repositories.series.listFollowed(),
              setNextEpisode: (...args) => writes.setNextEpisode(...args),
            },
            seasons: new PreloadedSeasons(preload, repositories.seasons),
            alerts: new PreloadedAlerts(preload, repositories.releaseAlerts),
          }),
          source,
          notifier: setup.notifierFor(userId),
          logger,
          timeZone: setup.timeZone,
        });
      }),
    logger,
    timeZone: setup.timeZone,
    notifyFromHour: setup.notifyFromHour,
    batchSize: setup.batchSize,
  });
}
