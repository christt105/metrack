/** A movie in the media server library. */
export interface LibraryMovie {
  jellyfinId: string;
  title: string;
  year: number | null;
  tmdbId: number | null;
  runtimeSeconds: number | null;
  /** Ids of the other versions of the item (files in the same folder grouped under it); playback of one of them counts for the item. */
  alternateIds?: readonly string[];
  /** Whether the tracked account has the movie marked as played. */
  played?: boolean;
  /** When the tracked account last played or marked the movie (ISO timestamp). */
  playedAt?: string | null;
  /** Whether the movie left the library and is only known from the playback history (see `ArchivedLibrary`). */
  archived?: boolean;
}
