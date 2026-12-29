import { readFile, writeFile } from 'node:fs/promises';
import type { AnimeTable } from '@metrack/domain';
import type { FribbEntry } from './FribbEntry';
import { reduceAnimeLists } from './reduceAnimeLists';

const SOURCE = 'https://github.com/Fribb/anime-lists';
const LIST = 'https://raw.githubusercontent.com/Fribb/anime-lists/master/anime-list-full.json';
const TABLE = new URL('../src/assets/animeTmdb.json', import.meta.url);

async function readList(file: string | undefined): Promise<FribbEntry[]> {
  if (file !== undefined) return JSON.parse(await readFile(file, 'utf8')) as FribbEntry[];
  const response = await fetch(LIST);
  if (!response.ok) throw new Error(`${LIST} answered ${response.status}`);
  return (await response.json()) as FribbEntry[];
}

const table: AnimeTable = {
  source: SOURCE,
  license: 'ODbL-1.0, https://opendatacommons.org/licenses/odbl/1-0/',
  date: new Date().toISOString().slice(0, 10),
  ...reduceAnimeLists(await readList(process.argv[2])),
};
await writeFile(TABLE, `${JSON.stringify(table)}\n`);
console.log(
  `${Object.keys(table.movies).length} movies and ${Object.keys(table.series).length} series entries`,
);
