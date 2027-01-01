/** A watched Listy episode that is not imported, with its TMDB season number or, when unknown, its position. */
export interface ListyUnplaced {
  season: number;
  number: number;
  reason: 'special' | 'other_length' | 'unread' | 'unverified';
}
