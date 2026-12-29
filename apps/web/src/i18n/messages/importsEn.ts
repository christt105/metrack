import type { MalFormatError } from '@metrack/domain';
import { CORNPOP_MAX_MEGABYTES } from '../../logic/import/CORNPOP_MAX_MEGABYTES';
import { MAL_EXPORT_URL } from '../../logic/import/MAL_EXPORT_URL';
import { MAL_MAX_MEGABYTES } from '../../logic/import/MAL_MAX_MEGABYTES';
import type { LeftOutReason } from '../../logic/import/LeftOutReason';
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
    formatErrors: {
      too_large: `The file is over ${CORNPOP_MAX_MEGABYTES} MB, too large for a history.`,
      not_json: 'This file is not JSON. Choose the file exactly as CornPop exported it.',
      not_cornpop: 'This is not a CornPop export.',
      unsupported_version:
        'This export has a format version metrack does not know. It reads version 1.',
      invalid: 'The file has data metrack does not understand',
    },
    credit: 'Show data from',
    license: 'licensed under CC BY-SA.',
  },
  mal: {
    link: 'Import from MyAnimeList',
    title: 'Import from MyAnimeList',
    hint: 'Choose the file MyAnimeList exports, as you downloaded it, to see what it would add. The file stays on this device: only title names and TMDB ids go to the server to look them up, and nothing is written until you import.',
    download: `Download your list from ${MAL_EXPORT_URL}. You need to be signed in to MyAnimeList. Choose the .xml.gz file as downloaded, without unpacking it.`,
    choose: 'Exported anime list (.xml.gz or .xml)',
    formatErrors: {
      too_large: `The file is too large for a list. The limit is ${MAL_MAX_MEGABYTES.packed} MB as downloaded and ${MAL_MAX_MEGABYTES.unpacked} MB unpacked.`,
      unreadable: 'The file cannot be unpacked. Download it from MyAnimeList again.',
      unsafe: 'The file declares a document type or entities, which no MyAnimeList export does.',
      not_mal: 'This is not a MyAnimeList export.',
      manga: 'This is a manga list. metrack imports the anime list.',
      invalid: 'The file has data metrack does not understand',
    } satisfies Record<MalFormatError['code'], string>,
    dates: (n: number) =>
      `${count(n, 'date', 'dates')} left empty: not a whole day, or not a possible one.`,
    rewatched: (n: number) =>
      `${count(n, 'title', 'titles')} watched more than once: the rewatches are not carried over, because the file has no dates for them.`,
    comments: (n: number) => `${count(n, 'comment', 'comments')} not carried over.`,
    tags: (n: number) => `Tags of ${count(n, 'title', 'titles')} not carried over.`,
    credit: 'Titles matched with data from',
    license: 'cut down to the ids metrack needs. That table stays available under the',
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
  from: (titles: readonly string[]) => `In your list: ${titles.join(', ')}`,
  doubtful: (n: number) => `${count(n, 'title', 'titles')} to confirm`,
  doubtfulHint:
    'These were only found by their name, so they may be another title. Choose the ones that are right.',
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
  leftOut: (n: number) => `${count(n, 'title', 'titles')} left out, whole or in part`,
  leftOutReasons: {
    special: 'a special, which metrack does not track',
    missing: 'TMDB does not have them',
    unverified: 'the episode counts do not say where they go on TMDB',
    overlap: 'another title of the list has the same place on TMDB',
    unread: 'the TMDB episode list could not be read whole',
  } satisfies Record<LeftOutReason, string>,
  done: (titles: number, added: number) =>
    `Done: ${count(added, 'viewing', 'viewings')} added to ${count(titles, 'title', 'titles')}.`,
  skipped: (n: number) => `${count(n, 'title was', 'titles were')} already in place.`,
  rejected: (n: number) =>
    `${count(n, 'episode was', 'episodes were')} refused because TMDB no longer has them there.`,
  failed: (n: number) =>
    `${count(n, 'title', 'titles')} could not be written whole. Import the file again to add the rest:`,
};
