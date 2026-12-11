import type { Videogame } from '../Videogame.js';
import type { GameRelative } from './GameRelative.js';
import type { MediaDetail } from './MediaDetail.js';

export type VideogameDetail = MediaDetail<Videogame> & {
  /** The base game of a DLC, when the user has it; null for a base game. */
  parent: GameRelative | null;
  /** The games linked to this one as its DLC, oldest release first. */
  dlcs: GameRelative[];
};
