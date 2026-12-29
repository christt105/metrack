/** The fields of an entry of Fribb/anime-lists' `anime-list-full.json` that the reduced table is made from. */
export interface FribbEntry {
  mal_id?: number;
  themoviedb_id?: { tv?: number; movie?: number[] };
  season?: { tvdb?: number; tmdb?: number };
  episode_offset?: { tvdb?: number; tmdb?: number };
}
