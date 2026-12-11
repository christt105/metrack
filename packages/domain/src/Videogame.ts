import type { Artwork } from './Artwork.js';
import type { GameType } from './GameType.js';
import type { Tracking } from './Tracking.js';

export interface Videogame extends Tracking, Artwork {
  id: number;
  igdbId: number | null;
  steamAppId: string | null;
  steamGridDbId: number | null;
  title: string;
  /** Whether the game is a DLC or an expansion, as IGDB says; null for a base game or when unknown. */
  gameType: GameType | null;
  /** The IGDB id of the base game of a DLC or expansion, as IGDB says; it links the DLC once the base is in the library. */
  parentIgdbId: number | null;
  /** The game of the user's library this one is a DLC or expansion of; null for a base game. */
  parentId: number | null;
  releaseDate: string | null;
  overview: string | null;
  genres: string[];
  developer: string | null;
  platforms: string[];
  note: string | null;
  /** Minutes the user has spent on the game; null when unknown. */
  timeSpentMinutes: number | null;
  /** Steam achievements the user unlocked; null while unknown. Never read it without `achievementsTotal`. */
  achievementsUnlocked: number | null;
  /** Achievements the game has: null while unknown (not fetched, or every fetch failed), 0 when it has none. */
  achievementsTotal: number | null;
  /** Date (`YYYY-MM-DD`, UTC) of the most recent unlock; null when none is unlocked or it is unknown. */
  achievementsLastUnlockedAt: string | null;
  /** When Steam was last asked about the achievements, whether or not it answered; null when never. */
  achievementsCheckedAt: string | null;
  /** When Steam says the game was last played (ISO timestamp); null when unknown. */
  lastPlayedAt: string | null;
  /** The UTC day (`YYYY-MM-DD`) of each unlocked Steam achievement, sorted; null while unknown, empty when none is unlocked. */
  achievementUnlocks: string[] | null;
  /** File name the item had in the vault. It keeps exported page addresses stable. */
  slug: string | null;
  tags: string[];
}
