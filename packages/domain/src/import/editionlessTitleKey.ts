import { importTitleKey } from './importTitleKey.js';

const EDITION =
  / (remastered|remaster|remake|hd|definitive edition|complete edition|enhanced edition|special edition|anniversary edition|game of the year edition|goty edition|goty|directors cut)$/;

/** `importTitleKey` without the words that name a new edition of the same game. */
export function editionlessTitleKey(title: string): string | null {
  let key = importTitleKey(title);
  while (key !== null && EDITION.test(key)) key = key.replace(EDITION, '');
  return key;
}
