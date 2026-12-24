import { communityEntryPath, type ActivityRow } from '@metrack/domain';
import type { DueActivity } from '../storage/repositories/DueActivity.js';
import { COMMUNITY_PUSH_TEXTS } from './COMMUNITY_PUSH_TEXTS.js';
import type { CommunityPush } from './CommunityPush.js';
import { describeActivity, titleKeyOf } from './describeActivity.js';

const MAX_NAMES = 2;

/**
 * One notification for everything due: what the person did, or who has news when there are several people. It opens
 * the entry when it is about a single title, and the feed otherwise.
 */
export function buildActivityPush({ language, rows }: DueActivity): CommunityPush {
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
