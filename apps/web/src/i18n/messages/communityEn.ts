import type { ActivityCollection } from '@metrack/domain';

export const communityEn = {
  people: 'People',
  follow: 'Follow',
  unfollow: 'Unfollow',
  followsYou: 'Follows you',
  publicPage: 'Open public page',
  privateActivity: 'People cannot see your activity while your public page is off.',
  feedEmpty: 'No activity from people you follow in this period.',
  profileEmpty: 'No activity in this period.',
  peopleEmpty: 'No other people have a public page yet.',
  truncatedDay: 'Some activity on this day is omitted because it exceeds the page limit.',
  older: 'Load older activity',
  today: 'Today',
  yesterday: 'Yesterday',
  range: (first: string, last: string) => `${first} to ${last}`,
  episodes: (count: number, season: number) =>
    `${count} ${count === 1 ? 'episode' : 'episodes'} of S${season}`,
  watched: (episodes: string, title: string) => `watched ${episodes}${title ? ` of ${title}` : ''}`,
  finished: (kind: ActivityCollection, title: string, season: number | null) => {
    if (season !== null) return `finished season ${season}${title ? ` of ${title}` : ''}`;
    const verb = kind === 'movie' ? 'watched' : kind === 'book' ? 'read' : 'finished';
    return `${verb} ${title}`;
  },
  reviewed: (_kind: ActivityCollection, title: string, season: number | null) => {
    if (season !== null) return `reviewed season ${season}${title ? ` of ${title}` : ''}`;
    return `reviewed ${title || 'it'}`;
  },
};
