import type { GameArtworkBackfill } from '../backfill/GameArtworkBackfill.js';
import type { IgdbClient } from '../providers/igdb/IgdbClient.js';
import type { ImportedGameAdder } from './ImportedGameAdder.js';

/** What importing games needs, only there when IGDB is configured. */
export interface ImportGameProviders {
  client: IgdbClient;
  adder: ImportedGameAdder;
  artwork: GameArtworkBackfill;
}
