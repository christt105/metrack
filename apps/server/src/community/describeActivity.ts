import type { DueActivityRow } from '../storage/repositories/DueActivityRow.js';
import type { CommunityPushTexts } from './CommunityPushTexts.js';

/** What one person did, in one sentence: the titles `rows` are about, and how many of the `titleCount` are left. */
export function describeActivity(
  name: string,
  rows: readonly DueActivityRow[],
  titleCount: number,
  texts: CommunityPushTexts,
): string {
  const byTitle = new Map<string, DueActivityRow[]>();
  for (const row of rows) {
    const key = titleKeyOf(row);
    byTitle.set(key, [...(byTitle.get(key) ?? []), row]);
  }
  const parts = [...byTitle.values()].flatMap((group) => titleParts(group, texts));
  const more = titleCount - byTitle.size;
  if (more > 0) parts.push(texts.moreTitles(more));
  return `${name} ${texts.list(parts)}`;
}

function titleKeyOf({ seriesId, collection, itemId }: DueActivityRow): string {
  return seriesId === null ? `${collection}-${itemId}` : `series-${seriesId}`;
}

function titleParts(rows: readonly DueActivityRow[], texts: CommunityPushTexts): string[] {
  const title = rows[0]?.title ?? '';
  const parts: string[] = [];
  const watched = rows.filter(({ kind }) => kind === 'episodes');
  if (watched.length > 0) parts.push(watchedPart(watched, title, texts));
  for (const kind of ['finished', 'reviewed'] as const) {
    const seen = new Set<number | null>();
    for (const { collection, seasonNumber } of rows.filter((row) => row.kind === kind)) {
      if (seen.has(seasonNumber)) continue;
      seen.add(seasonNumber);
      parts.push(texts[kind](collection, parts.length === 0 ? title : '', seasonNumber));
    }
  }
  return parts;
}

function watchedPart(
  rows: readonly DueActivityRow[],
  title: string,
  texts: CommunityPushTexts,
): string {
  const count = rows.reduce((total, row) => total + row.episodeCount, 0);
  const season = rows[0]?.seasonNumber ?? 0;
  const numbers = rows.flatMap(({ episodes }) => episodes).sort((a, b) => a - b);
  const [first] = numbers;
  const last = numbers.at(-1);
  if (
    first === undefined ||
    last === undefined ||
    rows.some(({ seasonNumber }) => seasonNumber !== season) ||
    new Set(numbers).size !== count ||
    last - first + 1 !== count
  ) {
    return texts.watchedCount(count, title);
  }
  const named = (number: number) => `${season}x${String(number).padStart(2, '0')}`;
  return first === last
    ? texts.watchedEpisode(named(first), title)
    : texts.watchedRange(named(first), named(last), title);
}
