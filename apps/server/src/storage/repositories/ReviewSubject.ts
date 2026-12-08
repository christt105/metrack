/** A title that can be pending review: a movie, a season, a game or a book, by its id. */
export interface ReviewSubject {
  type: 'movie' | 'season' | 'videogame' | 'book';
  id: number;
}
