import type { Videogame } from '@metrack/domain';
import { normalizedGameName } from './normalizedGameName.js';
import type { SteamGridDbClient } from './SteamGridDbClient.js';

/** The SteamGridDB game of a game: the stored id, else its Steam app id, else a game with the same name. */
export async function findSteamGridDbGameId(
  client: SteamGridDbClient,
  game: Pick<Videogame, 'steamGridDbId' | 'steamAppId' | 'title'>,
): Promise<number | null> {
  if (game.steamGridDbId !== null) return game.steamGridDbId;
  if (game.steamAppId !== null) {
    const byApp = await client.gameIdForSteamApp(game.steamAppId).catch(() => null);
    if (byApp !== null) return byApp;
  }
  const name = normalizedGameName(game.title);
  if (name === '') return null;
  const found = await client.search(game.title);
  return found.find((candidate) => normalizedGameName(candidate.name) === name)?.id ?? null;
}
