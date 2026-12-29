import type { UnmatchedTitle } from '../../logic/import/UnmatchedTitle';
import type { UnplacedReason } from '../../logic/import/UnplacedReason';

const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

export const importsEn = {
  title: 'Import a history',
  hint: 'Bring what you watched in another service, with its dates.',
  notConfigured: 'This server has no TMDB API key, so the import is off.',
  sourceUnavailable: 'A service the import needs is not answering. Try again in a few minutes.',
  cornPop: {
    link: 'Import from CornPop',
    title: 'Import from CornPop',
    hint: 'Choose the JSON file CornPop exports to see what it would add. The file stays on this device and nothing is written until you import.',
    choose: 'Exported file',
    tooLarge: (megabytes: number) => `The file is over ${megabytes} MB, too large for a history.`,
    formatErrors: {
      not_json: 'This file is not JSON. Choose the file exactly as CornPop exported it.',
      not_cornpop: 'This is not a CornPop export.',
      unsupported_version:
        'This export has a format version metrack does not know. It reads version 1.',
      invalid: 'The file has data metrack does not understand',
    },
    credit: 'Show data from',
    license: 'licensed under CC BY-SA.',
  },
  checking: (done: number, total: number) => `Looking up your titles, ${done} of ${total}`,
  checkingHint: 'Long series take a while. Keep this page open.',
  summary: (rows: number, added: number) =>
    rows === 0
      ? 'There is nothing new to import.'
      : `${count(rows, 'title', 'titles')} to import, with ${count(added, 'viewing', 'viewings')}.`,
  upToDate: (n: number) => `${count(n, 'title is', 'titles are')} already in your library.`,
  unwatched: (n: number) => `${count(n, 'title has', 'titles have')} nothing watched.`,
  favorites: (n: number) =>
    `${count(n, 'favourite', 'favourites')} not carried over: metrack has no favourites.`,
  selectAll: 'Select all',
  selectNone: 'Select none',
  movie: 'Movie',
  episodes: (n: number) => count(n, 'episode', 'episodes'),
  known: (n: number) => `${n} already in your library`,
  seasons: 'Seasons',
  season: (number: number) => `Season ${number}`,
  dates: (from: string, to: string) => (from === to ? from : `${from} to ${to}`),
  noDates: 'No date',
  importSelected: (n: number) => `Import ${n} selected`,
  importing: (done: number, total: number) => `Importing, ${done} of ${total}`,
  importingHint: 'Keep this page open until it finishes.',
  unmatched: (n: number) => `${count(n, 'title', 'titles')} that cannot be imported`,
  unmatchedReasons: {
    not_found: 'not found on TMDB',
    unavailable: 'could not be read now, try again later',
  } satisfies Record<UnmatchedTitle['reason'], string>,
  unplaced: (n: number) => `${count(n, 'episode', 'episodes')} left out`,
  unplacedHint:
    'Services number some seasons differently. These episodes have no certain place on TMDB, so they are not imported. You can mark them by hand.',
  unplacedReasons: {
    special: 'Specials, which metrack does not track',
    no_match: 'No TMDB episode is certainly the same',
    unread: 'The TMDB episode list could not be read whole',
    unverified: 'The numbering could not be checked',
  } satisfies Record<UnplacedReason, string>,
  done: (titles: number, added: number) =>
    `Done: ${count(added, 'viewing', 'viewings')} added to ${count(titles, 'title', 'titles')}.`,
  skipped: (n: number) => `${count(n, 'title was', 'titles were')} already in place.`,
  rejected: (n: number) =>
    `${count(n, 'episode was', 'episodes were')} refused because TMDB no longer has them there.`,
  failed: (n: number) =>
    `${count(n, 'title', 'titles')} could not be written whole. Import the file again to add the rest:`,
};
