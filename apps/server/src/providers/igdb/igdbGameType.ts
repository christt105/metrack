import type { GameType } from '@metrack/domain';
import type { IgdbGame } from './IgdbGame.js';

const DLC = 1;
const EXPANSION = 2;

/** Whether IGDB says the game is a DLC or an expansion of another game; null for anything else. */
export function igdbGameType(game: IgdbGame): GameType | null {
  const type = game.game_type;
  const id = typeof type === 'number' ? type : type?.id;
  const name = typeof type === 'object' ? type.type?.trim().toLowerCase() : undefined;
  if (id === DLC || name === 'dlc' || name === 'dlc_addon') return 'dlc';
  if (id === EXPANSION || name === 'expansion') return 'expansion';
  return null;
}
