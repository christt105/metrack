/**
 * Subrequests the Workers free plan allows one invocation (fetches, D1 statements and batches, R2 operations), and what
 * each step of an apply request costs, as measured by `steamWorkerBudget.test.ts`.
 */
export const STEAM_APPLY_BUDGET = {
  limit: 50,
  /** Sign-in, settings, Steam, IGDB sign-in and match, the library and catalog reads, the content version bump and the batch that writes the playtime and dates. */
  overhead: 12,
  /** Raising the time of a game already in the library: its rows are written in the batches that close the request. */
  update: 0,
  /** Adding a game the shared catalog already has. */
  catalog: 3,
  /** Adding a game from IGDB with its artwork deferred: its metadata and the rows that store it and mark it pending. */
  igdb: 5,
} as const;
