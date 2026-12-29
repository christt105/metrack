/** The metrack rating of each MyAnimeList score from 1 to 10. */
const RATINGS = [1, 2, 2, 3, 4, 4, 5, 6, 6, 7] as const;

/**
 * The rating, from 1 to 7, of the mean of some MyAnimeList scores, rounded half up; null when none of them is set.
 * A score of 0 means unscored and does not count.
 */
export function ratingFromMal(scores: readonly number[]): number | null {
  const given = scores.filter((score) => score > 0);
  if (given.length === 0) return null;
  const mean = given.reduce((sum, score) => sum + score, 0) / given.length;
  return RATINGS[Math.round(mean) - 1] ?? null;
}
