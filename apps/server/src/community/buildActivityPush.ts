import { communityEntryPath } from '@metrack/domain';
import type { ActivityNews } from './ActivityNews.js';
import { COMMUNITY_PUSH_TEXTS } from './COMMUNITY_PUSH_TEXTS.js';
import type { CommunityPush } from './CommunityPush.js';
import { describeActivity } from './describeActivity.js';

/**
 * One notification for everything due: what the person did, or who has news when there are several people. It opens
 * the entry when it is about a single title, and the feed otherwise.
 */
export function buildActivityPush({
  language,
  people,
  personCount,
  rows,
  titleCount,
}: ActivityNews): CommunityPush {
  const texts = COMMUNITY_PUSH_TEXTS[language];
  const names = people.map(({ name }) => name);
  if (personCount > people.length) names.push(texts.morePeople(personCount - people.length));
  const title = texts.news(texts.list(names));
  const [person] = people;
  if (person === undefined || personCount > 1) {
    return {
      title,
      body: texts.severalPeople,
      options: { url: '/community', tag: 'community' },
    };
  }
  const single = titleCount === 1 ? rows[0] : undefined;
  return {
    title,
    body: describeActivity(person.name, rows, titleCount, texts),
    options: {
      url: single
        ? communityEntryPath(
            person.handle,
            single.seriesId === null ? single.collection : 'series',
            single.seriesId ?? single.itemId,
          )
        : '/community',
      tag: `community-${person.id}`,
      ...(single?.cover ? { imageUrl: single.cover } : {}),
    },
  };
}
