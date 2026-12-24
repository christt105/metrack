import type { ActivityCollection, MediaStatus, ReactionEmoji } from '@metrack/domain';

export const communityEn = {
  people: 'People',
  follow: 'Follow',
  unfollow: 'Unfollow',
  followsYou: 'Follows you',
  notifyLabel: (name: string) => `Notify me about ${name}'s activity`,
  publicPage: 'Open public page',
  privateActivity: 'People cannot see your activity while your public page is off.',
  feedEmpty: 'No activity from people you follow in this period.',
  profileEmpty: 'No activity in this period.',
  peopleEmpty: 'No other people have a public page yet.',
  truncatedDay: 'Some activity on this day is omitted because it exceeds the page limit.',
  older: 'Load older activity',
  today: 'Today',
  yesterday: 'Yesterday',
  watchingNow: 'Watching now',
  friends: 'Friends',
  progress: {
    watching: (episode: string) => `is on ${episode}`,
    started: (season: number) => `has started season ${season}`,
    rewatching: (episode: string) => `is watching it again, on ${episode}`,
    startedAgain: (season: number) => `has started season ${season} again`,
    caughtUp: 'is up to date',
    finished: 'has watched it all',
    paused: (episode: string | null) => `has it on hold${episode ? ` at ${episode}` : ''}`,
    dropped: (episode: string | null) => `dropped it${episode ? ` at ${episode}` : ''}`,
  },
  titleStatus: (kind: 'movie' | 'videogame' | 'book', status: MediaStatus) =>
    ({
      movie: {
        planned: 'has it on their list',
        in_progress: 'is watching it',
        paused: 'has it on hold',
        dropped: 'dropped it',
        completed: 'watched it',
      },
      videogame: {
        planned: 'has it on their list',
        in_progress: 'is playing it',
        paused: 'has it on hold',
        dropped: 'dropped it',
        completed: 'finished it',
      },
      book: {
        planned: 'has it on their list',
        in_progress: 'is reading it',
        paused: 'has it on hold',
        dropped: 'dropped it',
        completed: 'read it',
      },
    })[kind][status],
  entry: {
    review: 'Review',
    related: { seasons: 'Seasons', series: 'Series', dlcs: 'DLC', baseGame: 'Base game' },
    finishedOn: (day: string) => `Finished on ${day}`,
    againOn: (days: string) => `Again on ${days}`,
    reactions: 'Reactions',
    comments: 'Comments',
    noComments: 'No comments yet.',
    write: 'Write a comment',
    note: (name: string) => `Your comment will show your name on ${name}'s public page.`,
    markdown: 'Supports Markdown.',
    send: 'Comment',
    edited: 'edited',
    editLabel: 'Edit your comment',
    deleteConfirm: 'Delete this comment?',
  },
  reactionLabels: {
    heart: 'Love it',
    laugh: 'Funny',
    fire: 'On fire',
    wow: 'Wow',
    sad: 'Sad',
    clap: 'Bravo',
  } satisfies Record<ReactionEmoji, string>,
  commentLimit: 'You have written too many comments in the last hour. Try again later.',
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
