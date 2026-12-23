import type {
  ApiToken,
  Book,
  Invite,
  Movie,
  PublicPage,
  ReleaseAlert,
  TimeEntry,
  Season,
  Series,
  UnlinkedTitle,
  UserSettings,
  Videogame,
} from '@metrack/domain';
import type { ExportedComment } from '../storage/repositories/ExportedComment.js';
import type { ExportedReaction } from '../storage/repositories/ExportedReaction.js';
import type { ExportedFollow } from '../storage/repositories/ExportedFollow.js';
import type { StoredActivity } from '../storage/repositories/StoredActivity.js';
import type { PlaytimeDay } from '../storage/repositories/PlaytimeDay.js';
import type { PlaytimeSnapshot } from '../storage/repositories/PlaytimeSnapshot.js';
import type { ExportedEpisodeWatches } from './ExportedEpisodeWatches.js';

/** One image of an export, owned by the user or used by one of their titles but owned by someone else; `file` is its path inside the archive, or null when the bytes were missing. */
export interface ExportedImage {
  hash: string;
  ref: string;
  owned: boolean;
  file: string | null;
  mimeType: string;
  width: number;
  height: number;
  byteSize: number;
  sourceUrl: string | null;
  createdAt: string;
}

/** Everything one user has in metrack, as written to `data.json` in their export. */
export interface AccountExport {
  format: 1;
  exportedAt: string;
  user: { id: number; name: string; email: string | null; role: string };
  /** The user's job settings. */
  settings: UserSettings | null;
  publicPage: PublicPage;
  /** Name, access and dates only; the secrets are not stored in a form that can be given back. */
  tokens: ApiToken[];
  /** The owner's invitation links with who used them, never their codes; empty for everyone else. */
  invites: Invite[];
  /** Each item merges the shared catalog row with the user's own entry and edits, as the app shows it. */
  movies: Movie[];
  series: Series[];
  seasons: Season[];
  videogames: Videogame[];
  /** Steam lifetime playtime of each game as last seen in each month, the last one of a month being its closing total. */
  playtimeSnapshots: PlaytimeSnapshot[];
  playtimeDays: PlaytimeDay[];
  books: Book[];
  /** The minutes logged on games and books, one entry per item and day. */
  timeEntries: TimeEntry[];
  /** The episodes watched in each series that has a per-episode record; series without one are not listed. */
  episodeWatches: ExportedEpisodeWatches[];
  unlinkedTitles: UnlinkedTitle[];
  releaseAlerts: ReleaseAlert[];
  images: ExportedImage[];
  follows: ExportedFollow[];
  activity: StoredActivity[];
  /** The comments the user wrote, on their own entries or on others'. */
  comments: ExportedComment[];
  /** The reactions the user left. */
  reactions: ExportedReaction[];
}
