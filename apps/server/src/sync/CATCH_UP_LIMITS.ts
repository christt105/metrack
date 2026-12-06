/**
 * The most items one catch-up request handles, the same as one scheduled tick: two seasons cost at most 32 TMDB
 * requests together and five games about 16 subrequests, both under the 50 external subrequests of a Worker
 * invocation.
 */
export const CATCH_UP_LIMITS = { seasonCatalogs: 2, steamAchievements: 5 } as const;
