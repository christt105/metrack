/**
 * Subrequests the Workers free plan allows one invocation, what a refresh step spends besides its writes, and the
 * statements it may write, as measured by `steamWorkerBudget.test.ts`.
 */
export const STEAM_LIBRARY_REFRESH_BUDGET = {
  limit: 50,
  /**
   * Listing the due user, the settings, Steam, the user's games and month snapshots, the content version bump after
   * a step that wrote and the stamp of a finished refresh.
   */
  overhead: 7,
  /** What the connector route spends before the step: sign-in and the token check. */
  route: 4,
  /** What the scheduled tick spends on the achievements check that follows the refresh and on its earlier steps. */
  tick: 25,
} as const;

/** The statements one connector request writes: the rest of the invocation after the route and the step's overhead. */
export const CATCH_UP_LIBRARY_STATEMENTS =
  STEAM_LIBRARY_REFRESH_BUDGET.limit -
  STEAM_LIBRARY_REFRESH_BUDGET.route -
  STEAM_LIBRARY_REFRESH_BUDGET.overhead;

/** The statements one scheduled tick writes. */
export const TICK_LIBRARY_STATEMENTS =
  STEAM_LIBRARY_REFRESH_BUDGET.limit -
  STEAM_LIBRARY_REFRESH_BUDGET.tick -
  STEAM_LIBRARY_REFRESH_BUDGET.overhead;
