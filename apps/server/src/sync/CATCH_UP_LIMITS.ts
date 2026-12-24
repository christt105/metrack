/**
 * The most items one catch-up request handles, the same as one scheduled tick: two seasons cost at most 32 TMDB
 * requests together and four games about 22 subrequests (two Steam requests and the write of each, plus the writes of
 * their linked DLC), both under the 50 external subrequests of a Worker invocation. The catalog refresh checks five
 * series with at most 21 TMDB requests (one per series and 16 set aside for the one season it may fetch again), which
 * also keeps its D1 queries under the 50 of an invocation: fetching a season again writes the watches and entries of
 * every user who has it. The community backfill reads three D1 queries per series and one per page of other entries,
 * at most 22 in a request besides signing in. Community notifications go to one user per request, because encrypting for
 * every device is most of the CPU time an invocation has.
 */
export const CATCH_UP_LIMITS = {
  seasonCatalogs: 2,
  catalogRefresh: { series: 5, requests: 21 },
  steamAchievements: 4,
  communityPush: 1,
  communityActivity: { entries: 50, series: 5 },
} as const;
