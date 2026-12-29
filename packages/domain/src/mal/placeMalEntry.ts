import type { OrderedEpisode } from '../sync/OrderedEpisode.js';
import type { AnimePlace } from './AnimePlace.js';
import type { MalEntry } from './MalEntry.js';
import type { PlacedEntry } from './PlacedEntry.js';
import type { PlacedPart } from './PlacedPart.js';
import type { UnplacedEpisodes } from './UnplacedEpisodes.js';

function inOrder(episodes: readonly OrderedEpisode[]): OrderedEpisode[] {
  return episodes
    .filter(({ seasonNumber }) => seasonNumber > 0)
    .sort((a, b) => a.seasonNumber - b.seasonNumber || a.number - b.number);
}

/** Whether `count` episodes end exactly where a season does, or with the last one that has aired. */
function endsWithSeason(run: readonly OrderedEpisode[], count: number, today: string): boolean {
  const last = run[count - 1];
  if (last === undefined) return false;
  const next = run[count];
  if (next === undefined || next.seasonNumber !== last.seasonNumber) return true;
  return run.slice(count).every(({ airDate }) => airDate === null || airDate > today);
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
 * Finds the TMDB episodes an entry's watched ones are: the first `watched` after its place. An entry that stays inside
 * its season is placed there. One that goes past it, or that has no season because it counts through all of them, is
 * spread over the seasons in order only when its episode count ends exactly where a season does, or with the last
 * episode aired. When it does not, a whole season watched to its end is still known, and the episodes TMDB lacks are
 * left out; anything else is left out whole. `episodes` are the regular ones of the series.
 */
export function placeMalEntry(
  entry: MalEntry,
  place: Pick<AnimePlace, 'season' | 'offset'>,
  episodes: readonly OrderedEpisode[],
  today: string,
): PlacedEntry {
  const { total, watched } = entry;
  const left = (count: number, reason: UnplacedEpisodes['reason']) =>
    count > 0 ? { count, reason } : null;
  const none = (reason: UnplacedEpisodes['reason']): PlacedEntry => ({
    entry,
    parts: [],
    watched: [],
    left: { count: watched, reason },
  });
  const spread = (run: readonly OrderedEpisode[]): PlacedEntry => ({
    entry,
    parts: partsOf(run.slice(0, total), { entry, offset: place.offset }),
    watched: run.slice(0, watched),
    left: null,
  });
  const all = inOrder(episodes);
  if (place.season === null) {
    const run = all.slice(place.offset);
    return total > 0 && endsWithSeason(run, total, today) ? spread(run) : none('unverified');
  }
  const { season, offset } = place;
  const own = all.filter(({ seasonNumber }) => seasonNumber === season).slice(offset);
  if (own.length === 0) return none('missing');
  const continues = all.some(({ seasonNumber }) => seasonNumber > season);
  if (total > own.length) {
    const run = all.filter(({ seasonNumber }) => seasonNumber >= season).slice(offset);
    if (endsWithSeason(run, total, today)) return spread(run);
    if (watched > 0 && watched < total) return none('unverified');
  }
  return {
    entry,
    parts: [{ season, offset, first: true, last: !(total > own.length && continues) }],
    watched: own.slice(0, watched),
    left: left(watched - own.length, 'missing'),
  };
}
