import type { WrappedBestCategory } from '@metrack/domain';
import { wrappedFormat } from './wrappedFormat.js';

const f = wrappedFormat('en-GB');

const BEST: Record<WrappedBestCategory, string> = {
  movie: 'The best movies',
  season: 'The best series',
  videogame: 'The best games',
  book: 'The best books',
  mixed: 'The best of the rest',
};

/** The English texts of the yearly summary on the public page. */
export const wrappedEn = {
  region: 'Year in review',
  seasonTitle: (title: string, n: number) => `${title} S${n}`,
  num: (n: number) => f.num(n),
  title: (name: string, year: number, inProgress: boolean) =>
    inProgress ? `${name}'s ${year} so far` : `${name}'s ${year} in metrack`,
  back: 'Back to the library',
  link: (year: number) => `${year} in review`,
  linksTitle: 'Year in review',
  image: {
    kicker: (year: number) => `metrack · Wrapped ${year}`,
    title: (name: string, year: number, inProgress: boolean) =>
      `${name}'s ${year}${inProgress ? ' so far' : ''}`,
    hours: (minutes: number) => f.hours(minutes),
    days: (minutes: number) =>
      minutes >= 1440 ? `That is ${f.decimal(minutes / 1440)} days in a row` : null,
    num: (n: number) => f.num(n),
    movies: (n: number) => f.word(n, 'movie', 'movies'),
    episodes: (n: number) => f.word(n, 'episode', 'episodes'),
    seasons: (n: number) => f.word(n, 'season finished', 'seasons finished'),
    games: (n: number) => f.word(n, 'game finished', 'games finished'),
    books: (n: number) => f.word(n, 'book', 'books'),
    reviews: (n: number) => f.word(n, 'review', 'reviews'),
    activeDays: (n: number) => f.word(n, 'active day', 'active days'),
    binge: 'Marathon of the year',
    gameOfYear: 'Game of the year',
    genre: 'Top genre',
    month: 'Biggest month',
    seasonTitle: (title: string, n: number) => `${title} S${n}`,
    monthName: (month: string) => f.upper(f.monthName(month)),
    period: (start: string, end: string) => `${f.mediumDate(start)} to ${f.mediumDate(end)}`,
    shareTitle: (year: number) => `My ${year} in metrack`,
  },
  imageShare: {
    format: 'Image format',
    story: 'Story',
    post: 'Post',
    button: 'Share as image',
    working: 'Drawing the image…',
    shared: 'Shared.',
    downloaded: 'Image downloaded.',
    blocked: 'The image is ready, tap again to share it.',
    failed: 'The image could not be made.',
  },
  card: {
    intro: {
      kicker: 'metrack',
      period: (start: string, end: string) => `From ${f.longDate(start)} to ${f.longDate(end)}`,
      active: (n: number) => `${f.plural(n, 'day', 'days')} with something to remember`,
    },
    time: {
      kicker: 'Time',
      days: (minutes: number) =>
        minutes >= 1440 ? `That is ${f.decimal(minutes / 1440)} days in a row.` : null,
      movies: 'Movies',
      episodes: 'Series',
      books: 'Books',
      games: 'Games',
      lifetimeGames: 'Games (lifetime, not just this year)',
      missing: (n: number) => `${f.plural(n, 'title has', 'titles have')} no duration yet.`,
      hours: (minutes: number) => f.hours(minutes),
    },
    totals: {
      kicker: 'In numbers',
      movies: 'Movies',
      episodes: 'Episodes',
      seasonsFinished: 'Seasons finished',
      gamesFinished: 'Games finished',
      books: 'Books',
      reviews: 'Reviews written',
      rewatches: 'Rewatched, replayed or reread',
      mostEpisodes: (title: string, n: number) =>
        `Most episodes: ${title} (${f.plural(n, 'episode', 'episodes')}).`,
      value: (n: number) => f.num(n),
    },
    month: {
      kicker: 'The month',
      title: (month: string) => `${f.upper(f.monthName(month))}, the big month`,
      things: (n: number) => `${f.plural(n, 'thing', 'things')} watched, played or read.`,
      record: (date: string, n: number) =>
        `The record day was ${f.dayMonth(date)}, with ${f.plural(n, 'thing', 'things')}.`,
      bar: (month: string, n: number) => `${f.upper(f.monthName(month))}: ${f.num(n)}`,
      initial: (month: string) => f.upper(f.monthShort(month)).slice(0, 1),
    },
    habits: {
      kicker: 'Habits',
      title: (weekday: number) => `A ${f.upper(f.weekdayName(weekday))} person`,
      onDay: (weekday: number, n: number) =>
        `${f.plural(n, 'thing', 'things')} on ${f.upper(f.weekdayName(weekday))}s.`,
      streak: 'Longest streak',
      streakDays: (n: number) => f.plural(n, 'day', 'days'),
      streakRange: (start: string, end: string) => `${f.dayMonth(start)} to ${f.dayMonth(end)}`,
      active: 'Active days',
      activeOf: (n: number, days: number) => `${f.num(n)} of ${f.num(days)}`,
    },
    genres: {
      kicker: 'Genres',
      caption: 'The genre of the year',
      entry: (name: string, n: number) => `${name} · ${f.plural(n, 'title', 'titles')}`,
    },
    binge: {
      kicker: 'The marathon of the year',
      pace: (episodes: number, days: number) =>
        `${f.plural(episodes, 'episode', 'episodes')} in ${f.plural(days, 'day', 'days')}.`,
      perDay: (n: number) => `${f.decimal(n)} episodes a day`,
      most: (episodes: number) =>
        `The season with the most episodes: ${f.plural(episodes, 'episode', 'episodes')}.`,
    },
    keptUp: {
      kicker: 'Up to date',
      title: (title: string) => `${title}, right as it aired`,
      line: (episodes: number, days: number) =>
        `${f.plural(episodes, 'episode', 'episodes')}, watched ${f.plural(Math.round(days * 10) / 10, 'day', 'days')} after airing on average.`,
    },
    best: {
      kicker: (category: WrappedBestCategory) => BEST[category],
      crown: 'Masterpiece level',
      count: (n: number) => `${f.plural(n, 'title', 'titles')} with this rating`,
    },
    movies: {
      kicker: 'Movies',
      unit: (n: number) => f.word(n, 'movie', 'movies'),
      first: 'The first',
      last: 'The last',
      longest: 'The longest',
      director: 'Most repeated director',
      directorCount: (name: string, n: number) => `${name} (${f.plural(n, 'movie', 'movies')})`,
      rewatched: 'Rewatched',
      date: (date: string) => f.dayMonth(date),
      duration: (minutes: number) => f.hours(minutes),
    },
    gameOfYear: {
      kicker: 'Game of the year',
      periodHours: (minutes: number) => `${f.hours(minutes)} this year.`,
      rating: 'The best rated of the games played.',
      finishedRating: 'The best rated of the games finished.',
      lifetimeHours: (minutes: number) => `${f.hours(minutes)} in total, not just this year.`,
    },
    gamesPlayed: {
      kicker: 'Games',
      unit: (n: number) => f.word(n, 'game played', 'games played'),
      started: (n: number) => `${f.plural(n, 'game started', 'games started')}`,
      finished: 'Finished',
      periodHours: (minutes: number) => `${f.hours(minutes)} played this year`,
      lifetimeHours: (minutes: number) => `${f.hours(minutes)} in total, not just this year`,
      date: (date: string) => f.dayMonth(date),
      hours: (minutes: number) => f.hours(minutes),
    },
    achievements: {
      kicker: 'Achievements',
      unit: (n: number) => `${f.word(n, 'achievement', 'achievements')} unlocked this year`,
      perfect: 'Perfect games',
    },
    gameTaste: {
      kicker: 'How they play',
      genres: 'Genres',
      platforms: 'Platforms',
      entry: (name: string, n: number) => `${name} · ${f.plural(n, 'game', 'games')}`,
    },
    books: {
      kicker: 'Books',
      unit: (n: number) => f.word(n, 'book', 'books'),
      pages: (n: number) => `${f.plural(n, 'page', 'pages')}`,
      missingPages: (n: number) => `${f.plural(n, 'book has', 'books have')} no page count yet.`,
      date: (date: string) => f.dayMonth(date),
    },
    writing: {
      kicker: 'What they wrote',
      unit: (n: number) => f.word(n, 'review', 'reviews'),
      longest: 'The longest one',
      length: (n: number) => f.plural(n, 'character', 'characters'),
      open: 'Read it',
    },
    comparison: {
      kicker: (year: number) => `Against ${year}`,
      movies: 'Movies',
      seasonsFinished: 'Seasons finished',
      episodes: 'Episodes',
      gamesFinished: 'Games finished',
      books: 'Books',
      hours: 'Hours',
      value: (n: number) => f.num(n),
      hoursValue: (minutes: number) => f.hours(minutes),
      up: 'Up',
      down: 'Down',
    },
    thin: {
      kicker: 'The year, small',
      title: 'A quiet year, but not an empty one.',
      games: (n: number) => f.plural(n, 'game played', 'games played'),
      time: (minutes: number) => `${f.hours(minutes)} in total`,
      first: 'First',
      last: 'Last',
    },
    closing: {
      kicker: (year: number) => `${year} in metrack`,
      movies: (n: number) => f.plural(n, 'movie', 'movies'),
      episodes: (n: number) => f.plural(n, 'episode', 'episodes'),
      games: (n: number) => f.plural(n, 'game finished', 'games finished'),
      books: (n: number) => f.plural(n, 'book', 'books'),
      hours: (minutes: number) => f.hours(minutes),
      undated: (n: number) =>
        `${f.plural(n, 'undated thing is', 'undated things are')} not counted.`,
    },
  },
};
