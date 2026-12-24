import type { ActivityCollection } from '@metrack/domain';

export interface CommunityPushTexts {
  /** Joins with commas and a final "and". */
  list(parts: readonly string[]): string;
  news(names: string): string;
  morePeople(count: number): string;
  severalPeople: string;
  watchedRange(first: string, last: string, title: string): string;
  watchedEpisode(episode: string, title: string): string;
  watchedCount(count: number, title: string): string;
  /** An empty title when the sentence already named it, as in `reviewed`. */
  finished(collection: ActivityCollection, title: string, season: number | null): string;
  reviewed(collection: ActivityCollection, title: string, season: number | null): string;
  moreTitles(count: number): string;
  season(series: string, number: number): string;
  commented(name: string, title: string): string;
  /** `owner` is null when the comment is from the owner of the review. */
  commentedThread(name: string, title: string, owner: string | null): string;
  reacted(name: string, glyph: string, title: string): string;
  reactedBody: string;
  quote(text: string): string;
  feedback: string;
  comments(count: number): string;
  reactions(count: number): string;
  /** Null when they are on several entries. */
  onYours(what: string, title: string | null): string;
  onOthers(what: string, title: string | null): string;
}
