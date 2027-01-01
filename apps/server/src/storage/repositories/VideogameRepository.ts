import type { Videogame } from '@metrack/domain';
import type { CatalogSteamGame } from './CatalogSteamGame.js';
import type { MediaEntityRepository } from './MediaEntityRepository.js';

export interface VideogameRepository extends MediaEntityRepository<Videogame> {
  findByIgdbId(igdbId: number): Promise<Videogame | undefined>;
  /** Every game in the shared catalog, whoever has it, that has both a Steam app id and an IGDB id. */
  listCatalogSteamGames(): Promise<CatalogSteamGame[]>;
  findBySteamAppId(steamAppId: string): Promise<Videogame | undefined>;
  /** The user's games linked to `parentId` as its DLC, oldest release first. */
  listDlcs(parentId: number): Promise<Videogame[]>;
  /** The user's games not linked to any game yet that IGDB names as DLC of `parentIgdbId` or that everyone shares as DLC of the game `baseId`. */
  listUnlinkedDlcsOf(baseId: number, parentIgdbId: number | null): Promise<Videogame[]>;
  /** Links to the base game `baseId` every DLC `listUnlinkedDlcsOf` answers for it, in one query. */
  linkDlcs(baseId: number, parentIgdbId: number): Promise<void>;
  /**
   * Records `parentId` as the base game of the DLC `id` for every user, unless IGDB names one, and links the other
   * users' entries that are not linked yet and have both games. Links other users chose are left alone.
   */
  shareParent(id: number, parentId: number): Promise<void>;
  /** Links the user's entry of the game `id` to the base game shared for it, when the user has that game and no link yet. */
  inheritParent(id: number): Promise<void>;
}
