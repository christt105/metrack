import type { Logger } from '../notify/Logger.js';
import type { SteamLibraryRefresh } from './SteamLibraryRefresh.js';

/** There is no subrequest limit at home, so a run refreshes every due user and checks many games each. */
const HOME_OPTIONS = { maxUsers: 100, achievements: 50 } as const;

/** Runs the daily Steam library refresh at start and then hourly; a user is only refreshed when a day has passed since their last refresh. */
export class SteamLibraryRefreshScheduler {
  private timer: NodeJS.Timeout | undefined;
  private running = false;

  constructor(
    private readonly refresh: SteamLibraryRefresh,
    private readonly logger: Logger,
  ) {}

  start(tickMs = 60 * 60 * 1000): void {
    if (this.timer) return;
    void this.tick();
    this.timer = setInterval(() => void this.tick(), tickMs);
    this.timer.unref();
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
  }

  /** Runs one pass unless one is still going; answers how many users it refreshed. */
  async tick(): Promise<number> {
    if (this.running) return 0;
    this.running = true;
    try {
      const result = await this.refresh.run(HOME_OPTIONS);
      if (result.users > 0) {
        this.logger.info(
          `steam library refresh: users=${result.users} games=${result.games} achievements=${result.achievements}`,
        );
      }
      return result.users;
    } catch (error) {
      this.logger.error(
        `steam library refresh failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      return 0;
    } finally {
      this.running = false;
    }
  }
}
