import type { Videogame } from '../Videogame.js';

/** A game linked to the one shown: its base game, or one of its DLC. */
export type GameRelative = Pick<
  Videogame,
  | 'id'
  | 'title'
  | 'steamAppId'
  | 'cover'
  | 'releaseDate'
  | 'gameType'
  | 'status'
  | 'rating'
  | 'pendingReview'
  | 'achievementsUnlocked'
  | 'achievementsTotal'
>;
