/** The part of TMDB's `/find/{external_id}` answer metrack reads. */
export interface TmdbFindResponse {
  tv_results: { id: number; name?: string; first_air_date?: string }[];
  movie_results?: { id: number; title?: string; release_date?: string }[];
  tv_episode_results?: { id: number; show_id?: number }[];
}
