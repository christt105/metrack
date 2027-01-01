/** A title of a history that cannot be imported because it was not found, has no TMDB address, or its data could not be read. */
export interface UnmatchedTitle {
  title: string;
  reason: 'not_found' | 'unavailable' | 'no_id';
}
