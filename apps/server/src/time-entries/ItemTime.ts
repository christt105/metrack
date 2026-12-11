import type { Book, TimeEntry, Videogame, WrappedPlaytime } from '@metrack/domain';

/** A game or book with its Steam playtime snapshots (none for a book) and its time entries, oldest day first. */
export interface ItemTime {
  item: Videogame | Book;
  playtime: WrappedPlaytime[];
  entries: TimeEntry[];
}
