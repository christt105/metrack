/**
 * A genre and how many titles of a period had it. TMDB names movie and series genres differently, so `key` joins them: `action-adventure`, `sci-fi-fantasy` and `war-politics` for the merged groups, the stored name otherwise. `name` is the stored spelling seen most often.
 */
export interface WrappedGenre {
  key: string;
  name: string;
  count: number;
}
