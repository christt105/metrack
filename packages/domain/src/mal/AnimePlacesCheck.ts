import type { AnimePlace } from './AnimePlace.js';
import type { MalEntry } from './MalEntry.js';

/** What tells whether the seasons of the table are still those of TMDB, for one series. */
export interface AnimePlacesCheck {
  /** Every place the table has in the series, whether or not the user has the entry. */
  places: readonly AnimePlace[];
  /** The entries of the user's list, whose counts are the proof. */
  entries: readonly { entry: MalEntry; place: AnimePlace }[];
  /** The regular seasons TMDB has. */
  seasons: readonly number[];
}
