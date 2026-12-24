import { communityEntryPath, type ActivityRow, type Language } from '@metrack/domain';
import { imageSrc } from '@metrack/site';
import { COMMUNITY_PUSH_TEXTS } from '../../src/community/COMMUNITY_PUSH_TEXTS.js';
import type { CommunityPushTexts } from '../../src/community/CommunityPushTexts.js';
import { activityFromRow } from '../../src/storage/mapping/communityRows.js';
import {
  ACTIVITY_COLUMNS,
  ACTIVITY_JOINS,
  VISIBLE_ACTIVITY_SQL,
} from '../../src/storage/mapping/communitySql.js';
import type { Row } from '../../src/storage/mapping/Row.js';

/** Every row due, in full. Binds the same as `NEXT_ACTIVITY_SQL`. */
export const REFERENCE_ACTIVITY_SQL = `WITH pair AS MATERIALIZED (
    SELECT f.follower_id, f.followee_id, s.language, MAX(COALESCE(f.notified_at, f.created_at), ?1) AS since
    FROM (SELECT DISTINCT user_id FROM push_subscription) device
    JOIN follow f ON f.follower_id = device.user_id
    LEFT JOIN user_setting s ON s.user_id = f.follower_id
    WHERE f.notify = 1 AND COALESCE(s.community_alerts, 1) = 1
      AND COALESCE(f.notified_at, '') <= ?3 AND COALESCE(s.community_notified_at, '') <= ?4
      AND NOT EXISTS (
        SELECT 1 FROM activity latest WHERE latest.user_id = f.followee_id AND latest.updated_at > ?2
          AND latest.suppressed = 0
      )
  ), due AS MATERIALIZED (
    SELECT ${ACTIVITY_COLUMNS}, pair.follower_id, pair.language
    FROM pair CROSS JOIN activity a ON a.user_id = pair.followee_id AND a.updated_at > pair.since
    ${ACTIVITY_JOINS}
    WHERE a.day <= ?5 AND ${VISIBLE_ACTIVITY_SQL}
  )
  SELECT * FROM due WHERE follower_id = (SELECT MIN(follower_id) FROM due)
  ORDER BY day DESC, updated_at DESC, id DESC LIMIT 200`;

/** The notification about the rows, computed from all of them, and everyone it is about. */
export function referenceActivityPush(stored: readonly Row[]) {
  const rows = stored.map((row) => ({
    ...activityFromRow(row),
    cover: imageSrc(row.cover === null ? null : String(row.cover), String(row.handle), 'cover'),
  }));
  return {
    ...buildActivityPush(stored[0]?.language === 'en' ? 'en' : 'es', rows),
    people: [...new Set(rows.map(({ person }) => person.id))].sort((a, b) => a - b),
  };
}

const MAX_NAMES = 2;

function buildActivityPush(language: Language, rows: readonly ActivityRow[]) {
  const texts = COMMUNITY_PUSH_TEXTS[language];
  const people = [...new Map(rows.map(({ person }) => [person.id, person])).values()];
  const names = people.slice(0, MAX_NAMES).map(({ name }) => name);
  if (people.length > MAX_NAMES) names.push(texts.morePeople(people.length - MAX_NAMES));
  const title = texts.news(texts.list(names));
  const [person] = people;
  if (person === undefined || people.length > 1) {
    return {
      title,
      body: texts.severalPeople,
      url: '/community',
      tag: 'community',
      image: null,
    };
  }
  const [first] = rows;
  const single = first && new Set(rows.map(titleKeyOf)).size === 1 ? first : undefined;
  return {
    title,
    body: describeActivity(rows, texts),
    url: single ? pathOf(single) : '/community',
    tag: `community-${person.id}`,
    image: single?.cover ?? null,
  };
}

function pathOf({ person, seriesId, collection, itemId }: ActivityRow): string {
  return seriesId === null
    ? communityEntryPath(person.handle, collection, itemId)
    : communityEntryPath(person.handle, 'series', seriesId);
}

const MAX_TITLES = 2;

function describeActivity(rows: readonly ActivityRow[], texts: CommunityPushTexts): string {
  const byTitle = new Map<string, ActivityRow[]>();
  for (const row of rows) {
    const key = titleKeyOf(row);
    byTitle.set(key, [...(byTitle.get(key) ?? []), row]);
  }
  const titles = [...byTitle.values()];
  const parts = titles.slice(0, MAX_TITLES).flatMap((group) => titleParts(group, texts));
  const more = titles.length - MAX_TITLES;
  if (more > 0) parts.push(texts.moreTitles(more));
  return `${rows[0]?.person.name ?? ''} ${texts.list(parts)}`;
}

function titleKeyOf(row: ActivityRow): string {
  return row.seriesId === null ? `${row.collection}-${row.itemId}` : `series-${row.seriesId}`;
}

function titleParts(rows: readonly ActivityRow[], texts: CommunityPushTexts): string[] {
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
  rows: readonly ActivityRow[],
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
