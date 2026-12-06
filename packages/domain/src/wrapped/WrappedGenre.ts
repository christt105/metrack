/**
 * A genre and how many titles of a period had it. `key` is a slug that identifies the genre: TMDB names movie and series genres differently, so the merged groups share `action-adventure`, `sci-fi-fantasy` and `war-politics`, and any other genre is slugged from its name (`drama`, `animacion`). `name` is the text to show: the stored spelling seen most often, in the language the provider stored it in.
 */
export interface WrappedGenre {
  key: string;
  name: string;
  count: number;
}
