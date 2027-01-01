/**
 * A title of a history that cannot be imported: it was not found, has no TMDB address, says too little of itself, its
 * data could not be read, this server has no provider for it, the closest match is already in the library, or another title of
 * the list takes the same game or book.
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
    | 'unsure_tracked'
    | 'same_entry';
}
