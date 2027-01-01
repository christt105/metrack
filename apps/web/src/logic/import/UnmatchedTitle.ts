/**
 * A title of a history that cannot be imported: it was not found, has no TMDB address, says too little of itself, its
 * data could not be read, this server has no provider for it, or the closest match is already in the library.
 */
export interface UnmatchedTitle {
  title: string;
  reason:
    | 'not_found'
    | 'unavailable'
    | 'no_id'
    | 'no_data'
    | 'no_match'
    | 'no_provider'
    | 'unsure_tracked';
}
