/** An episode as reported by the media server. `airDate` is `YYYY-MM-DD`; `available` is false for episodes that are listed but not on disk. */
export interface LibraryEpisode {
  jellyfinId: string;
  number: number | null;
  /** The episode's name, for messages. */
  name?: string | null;
  airDate: string | null;
  runtimeSeconds: number | null;
  available: boolean;
  /** Ids of the other versions of the item (files in the same folder grouped under it); playback of one of them counts for the item. */
  alternateIds?: readonly string[];
  /** Whether the tracked account has the episode marked as played. */
  played?: boolean;
  /** When the tracked account last played or marked the episode (ISO timestamp). */
  playedAt?: string | null;
  /** TheTVDB id of the episode, when the media server has one. */
  tvdbId?: number | null;
  /** TMDB id of the episode, when the media server has one. */
  tmdbId?: number | null;
  /** Whether the episode left the library and is only known from the playback history (see `ArchivedLibrary`). */
  archived?: boolean;
}
