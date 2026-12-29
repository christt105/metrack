import type { AnimeTable } from '@metrack/domain';
import tableUrl from '../../assets/animeTmdb.json?url';

/** Fetches the table of MyAnimeList ids, a static file of the app that only the import page asks for. */
export async function loadAnimeTable(): Promise<AnimeTable> {
  const response = await fetch(tableUrl);
  if (!response.ok) throw new Error(`The anime table answered ${response.status}`);
  return (await response.json()) as AnimeTable;
}
