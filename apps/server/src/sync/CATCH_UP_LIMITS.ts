/**
 * The most items one catch-up request handles: two seasons cost at most 32 TMDB requests together and five games
 * about 16 subrequests, the same as one scheduled tick, all under the 50 external subrequests of a Worker invocation.
 * The catalog refresh checks five series with at most 21 TMDB requests (one per series and 16 set aside for the one
 * season it may fetch again), which also keeps its D1 queries under the 50 of an invocation: fetching a season again
 * writes the watches and entries of every user who has it.
 */
export const CATCH_UP_LIMITS = {
  seasonCatalogs: 2,
  catalogRefresh: { series: 5, requests: 21 },
  steamAchievements: 5,
} as const;
