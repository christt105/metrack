import type { WrappedBestCategory } from '@metrack/domain';
import { wrappedFormat } from './wrappedFormat';

const f = wrappedFormat('en-GB');

const BEST: Record<WrappedBestCategory, string> = {
  movie: 'Your best movies',
  season: 'Your best series',
  videogame: 'Your best games',
  book: 'Your best books',
  mixed: 'The best of the rest',
};

/** The English texts of the yearly summary. */
export const wrappedEn = {
  region: 'Your year in review',
  close: 'Close',
  previous: 'Previous card',
  next: 'Next card',
  progress: (index: number, count: number) => `Card ${index} of ${count}`,
  seasonTitle: (title: string, n: number) => `${title} S${n}`,
  num: (n: number) => f.num(n),
  progressBar: 'Progress',
  yearSwitch: 'Year',
  loading: 'Putting your year together...',
  empty: 'There is no summary to show yet.',
  notice: {
    text: (year: number) => `Your ${year} recap is ready`,
    open: 'See it',
    dismiss: 'Dismiss',
  },
  menuLink: 'Your year in review',
  share: {
    button: 'Share your year',
    title: (year: number) => `My ${year} in metrack`,
    copied: 'Link copied.',
    shared: 'Shared.',
    failed: 'The link could not be shared.',
  },
  card: {
    intro: {
      kicker: 'metrack',
      title: (year: number) => `Your ${year}`,
      period: (start: string, end: string) => `From ${f.longDate(start)} to ${f.longDate(end)}`,
      active: (n: number) => `${f.plural(n, 'day', 'days')} with something to remember`,
      start: 'Tap to begin',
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
      rewatches: 'Rewatched',
      mostEpisodes: (title: string, n: number) =>
        `Most episodes: ${title} (${f.plural(n, 'episode', 'episodes')}).`,
      value: (n: number) => f.num(n),
    },
    month: {
      kicker: 'Your month',
      title: (month: string) => `${f.upper(f.monthName(month))} was your big month`,
      things: (n: number) => `${f.plural(n, 'thing', 'things')} watched, played or read.`,
      record: (date: string, n: number) =>
        `Your record day was ${f.dayMonth(date)}, with ${f.plural(n, 'thing', 'things')}.`,
      bar: (month: string, n: number) => `${f.upper(f.monthName(month))}: ${f.num(n)}`,
      initial: (month: string) => f.upper(f.monthShort(month)).slice(0, 1),
    },
    habits: {
      kicker: 'Habits',
      title: (weekday: number) => `You are a ${f.upper(f.weekdayName(weekday))} person`,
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
      caption: 'Your genre of the year',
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
      title: (title: string) => `You kept up with ${title}`,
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
      rating: 'The best rated of the games you played.',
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
      kicker: 'How you play',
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
      kicker: 'What you wrote',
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
      kicker: 'Your year, small',
      title: 'A quiet year, but not an empty one.',
      games: (n: number) => f.plural(n, 'game played', 'games played'),
      time: (minutes: number) => `${f.hours(minutes)} in total`,
      first: 'First',
      last: 'Last',
    },
    closing: {
      kicker: (year: number) => `Your ${year} in metrack`,
      movies: (n: number) => f.plural(n, 'movie', 'movies'),
      episodes: (n: number) => f.plural(n, 'episode', 'episodes'),
      games: (n: number) => f.plural(n, 'game finished', 'games finished'),
      books: (n: number) => f.plural(n, 'book', 'books'),
      hours: (minutes: number) => f.hours(minutes),
      undated: (n: number) =>
        `${f.plural(n, 'undated thing is', 'undated things are')} not counted.`,
      thanks: 'See you next year.',
    },
  },
};
