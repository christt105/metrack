/** How an entry is called and pictured: a season has its series' title and cover, and its number. */
export interface EntryTitle {
  title: string;
  season: number | null;
  cover: string | null;
}
