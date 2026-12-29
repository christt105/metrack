import type { OrderedEpisode } from '../sync/OrderedEpisode.js';
import type { AnimePlace } from './AnimePlace.js';
import type { MalEntry } from './MalEntry.js';
import type { PlacedEntry } from './PlacedEntry.js';
import type { PlacedPart } from './PlacedPart.js';
import type { UnplacedEpisodes } from './UnplacedEpisodes.js';

type Place = Pick<AnimePlace, 'season' | 'offset'>;

function inOrder(episodes: readonly OrderedEpisode[]): OrderedEpisode[] {
  return episodes
    .filter(({ seasonNumber }) => seasonNumber > 0)
    .sort((a, b) => a.seasonNumber - b.seasonNumber || a.number - b.number);
}

/** The position in the series of the first episode of a place, or of what follows when its season is shorter. */
function startOf(all: readonly OrderedEpisode[], { season, offset }: Place): number {
  if (season === null) return offset;
  const first = all.findIndex(({ seasonNumber }) => seasonNumber >= season);
  if (first === -1) return all.length;
  const length = all.filter(({ seasonNumber }) => seasonNumber === season).length;
  return first + Math.min(offset, length);
}

/** Whether TMDB has the first episode of a place. */
function exists(all: readonly OrderedEpisode[], place: Place): boolean {
  const first = all[startOf(all, place)];
  return first !== undefined && (place.season === null || first.seasonNumber === place.season);
}

/** Whether `total` episodes are the whole run, or all of it but what is dated after today. */
function fills(run: readonly OrderedEpisode[], total: number, today: string): boolean {
  return (
    total > 0 &&
    total <= run.length &&
    run.slice(total).every(({ airDate }) => airDate !== null && airDate > today)
  );
}

function partsOf(
  run: readonly OrderedEpisode[],
  { entry, offset }: { entry: MalEntry; offset: number },
): PlacedPart[] {
  const seasons = [...new Set(run.map(({ seasonNumber }) => seasonNumber))];
  let before = 0;
  const reached = seasons.filter((season) => {
    const from = before;
    before += run.filter(({ seasonNumber }) => seasonNumber === season).length;
    if (from === 0 || from < entry.watched) return true;
    return from === entry.watched && (entry.status === 'paused' || entry.status === 'dropped');
  });
  return reached.map((season, index) => ({
    season,
    offset: index === 0 ? offset : 0,
    first: index === 0,
    last: index === reached.length - 1,
  }));
}

/**
 * Finds the TMDB episodes an entry's watched ones are: the first `watched` after its place. `others` are the places of
 * the other entries of the series, in the user's list or not, so what an entry can cover ends where the next one starts.
 * Counts have to prove the place: the entry has as many episodes as its season has left for it, or as the series has
 * up to the next entry, which is also how one without a season, or longer than it, is spread over several. An entry
 * watched whole that is longer than its season still fills it, and the rest is left out; so is any other whole.
 * `episodes` are the regular ones of the series.
 */
export function placeMalEntry(
  entry: MalEntry,
  place: Place,
  episodes: readonly OrderedEpisode[],
  today: string,
  others: readonly Place[] = [],
): PlacedEntry {
  const { total, watched } = entry;
  const { season, offset } = place;
  const none = (reason: UnplacedEpisodes['reason']): PlacedEntry => ({
    entry,
    parts: [],
    watched: [],
    left: { count: watched, reason },
  });
  const spread = (run: readonly OrderedEpisode[]): PlacedEntry => ({
    entry,
    parts: partsOf(run.slice(0, total), { entry, offset }),
    watched: run.slice(0, watched),
    left: null,
  });
  const all = inOrder(episodes);
  const start = startOf(all, place);
  if (season !== null && !exists(all, place)) return none('missing');
  if (others.some((other) => exists(all, other) && startOf(all, other) === start)) {
    return none('unverified');
  }
  const starts = others.map((other) => startOf(all, other));
  const run = all.slice(start, Math.min(...starts.filter((other) => other > start), all.length));
  if (fills(run, total, today)) return spread(run);
  if (season === null) return none('unverified');
  const own = run.filter(({ seasonNumber }) => seasonNumber === season);
  if (fills(own, total, today)) return spread(own);
  const longer = total > own.length;
  if (total > 0 && !(longer && watched === total)) return none('unverified');
  const continues = all.some(({ seasonNumber }) => seasonNumber > season);
  const left = watched - own.length;
  return {
    entry,
    parts: [{ season, offset, first: true, last: !(longer && continues) }],
    watched: own.slice(0, watched),
    left: left > 0 ? { count: left, reason: continues ? 'unverified' : 'missing' } : null,
  };
}
