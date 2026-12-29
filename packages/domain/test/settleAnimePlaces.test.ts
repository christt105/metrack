import { describe, expect, it } from 'vitest';
import {
  placeMalEntry,
  seasonsToCheck,
  settleAnimePlaces,
  shiftDay,
  type AnimePlace,
  type MalEntry,
  type OrderedEpisode,
} from '../src/index.js';

const at = (season: number | null, offset = 0): AnimePlace => ({ tmdbId: 1, season, offset });

/** An entry of the user's list with that many episodes, all watched. */
const listed = (place: AnimePlace, total: number, watched = total) => ({
  place,
  entry: {
    malId: 1,
    title: 'Clockwork Orchard',
    movie: false,
    total,
    watched,
    status: watched === 0 ? 'planned' : 'completed',
    score: 0,
    startedOn: null,
    finishedOn: null,
  } satisfies MalEntry,
});

/** Weekly seasons, each given as the lengths of its parts, with half a year between parts and between seasons. */
function dated(...seasons: number[][]): OrderedEpisode[] {
  let day = '2015-01-01';
  return seasons.flatMap((parts, i) => {
    let number = 0;
    return parts.flatMap((length) => {
      day = shiftDay(day, 180);
      return Array.from({ length }, () => {
        day = shiftDay(day, 7);
        number += 1;
        return { tmdbId: (i + 1) * 100 + number, seasonNumber: i + 1, number, airDate: day };
      });
    });
  });
}

function settle(
  episodes: readonly OrderedEpisode[],
  entries: ReturnType<typeof listed>[],
  places: AnimePlace[] = entries.map(({ place }) => place),
) {
  const seasons = [...new Set(episodes.map(({ seasonNumber }) => seasonNumber))];
  const check = { places, entries, seasons };
  const needed = seasonsToCheck(check);
  const read = episodes.filter(({ seasonNumber }) => needed.includes(seasonNumber));
  const moved = settleAnimePlaces(check, read);
  return places.map((place) => {
    const now = moved(place);
    return now && [now.season, now.offset];
  });
}

const unmoved = (places: AnimePlace[]) => places.map(({ season, offset }) => [season, offset]);

describe('settleAnimePlaces, with seasons merged at the end', () => {
  it('starts the missing season at the break when both counts are exact', () => {
    const entries = [listed(at(1), 10), listed(at(2), 12), listed(at(3), 13)];
    expect(settle(dated([10], [12, 13]), entries)).toEqual([
      [1, 0],
      [2, 0],
      [2, 12],
    ]);
  });

  it('counts an entry that is only planned, and moves the parts of a missing season with it', () => {
    const entries = [listed(at(1), 12), listed(at(2), 11), listed(at(2, 11), 13, 0)];
    expect(settle(dated([12, 11, 13]), entries)).toEqual([
      [1, 0],
      [1, 12],
      [1, 23],
    ]);
  });

  it('places several missing seasons, one in each break', () => {
    const entries = [listed(at(1), 12), listed(at(2), 11), listed(at(3), 10)];
    expect(settle(dated([12, 11, 10]), entries)).toEqual([
      [1, 0],
      [1, 12],
      [1, 23],
    ]);
    const without = [entries[0]!, entries[1]!];
    const places = entries.map(({ place }) => place);
    expect(settle(dated([12, 11, 10]), without, places)).toEqual(unmoved(places));
  });

  it.each([
    ['the count before the break', 11, 12],
    ['the count after it', 12, 11],
    ['the count before it, unknown', 0, 12],
    ['the count after it, unknown', 12, 0],
    ['a count that goes over it', 24, 12],
  ])('changes nothing without %s', (_, first, second) => {
    const entries = [listed(at(1), first), listed(at(2), second, 5)];
    expect(settle(dated([12, 12]), entries)).toEqual([
      [1, 0],
      [2, 0],
    ]);
  });

  it('needs both entries in the list, not only in the table', () => {
    const places = [at(1), at(2)];
    expect(settle(dated([12, 12]), [listed(at(1), 12)], places)).toEqual(unmoved(places));
    expect(settle(dated([12, 12]), [listed(at(2), 12)], places)).toEqual(unmoved(places));
  });

  it('changes nothing when another entry of the season contradicts it', () => {
    const entries = [listed(at(1), 9), listed(at(1, 10), 12), listed(at(2), 12)];
    expect(settle(dated([10, 12, 12]), entries)).toEqual(unmoved([at(1), at(1, 10), at(2)]));
    const agreed = [listed(at(1), 10), ...entries.slice(1)];
    expect(settle(dated([10, 12, 12]), agreed)[2]).toEqual([1, 22]);
  });

  it('leaves alone a normal season with a break and an announced one TMDB lacks', () => {
    const places = [at(1), at(2)];
    for (const parts of [[12, 12], [24]]) {
      const entries = [listed(at(1), 24), listed(at(2), 12, 0)];
      expect(settle(dated(parts), entries)).toEqual(unmoved(places));
    }
  });

  it('changes nothing with more breaks, or fewer, than missing seasons', () => {
    const entries = [listed(at(1), 12), listed(at(2), 12)];
    expect(settle(dated([12, 6, 6]), entries)).toEqual(unmoved([at(1), at(2)]));
    const three = [...entries, listed(at(3), 12)];
    expect(settle(dated([12, 12]), three)).toEqual(unmoved([at(1), at(2), at(3)]));
  });

  it('changes nothing when a missing season is not the next one or has no first entry', () => {
    for (const place of [at(3), at(2, 12)]) {
      const entries = [listed(at(1), 12), listed(place, 12)];
      expect(settle(dated([12, 12]), entries)).toEqual(unmoved([at(1), place]));
    }
  });

  it('needs the dates on both sides of the break', () => {
    const undated = dated([12, 12]).map((e) => (e.number === 13 ? { ...e, airDate: null } : e));
    const entries = [listed(at(1), 12), listed(at(2), 12)];
    expect(settle(undated, entries)).toEqual(unmoved([at(1), at(2)]));
  });
});

describe('settleAnimePlaces, with seasons merged earlier', () => {
  it('trusts no place after a break nothing explains', () => {
    const entries = [listed(at(1), 12), listed(at(2), 12), listed(at(3), 12), listed(at(4), 12)];
    const episodes = dated([12, 12], [12], [12]);
    expect(settle(episodes, entries)).toEqual([[1, 0], null, null, null]);
    const wrong = placeMalEntry(entries[1]!.entry, at(2), episodes, '2026-06-01', [at(1), at(3)]);
    expect(wrong.watched).toHaveLength(12);
  });

  it('does not look for merged seasons at the end either', () => {
    const entries = [listed(at(1), 12), listed(at(2), 12), listed(at(3), 12), listed(at(4), 12)];
    expect(settle(dated([12, 12], [12, 12]), entries)).toEqual([[1, 0], null, null, null]);
  });

  it('trusts them when an entry starts at the break or goes over it with the exact count', () => {
    const announced = at(3);
    const parts = [at(1), at(1, 12), at(2), announced];
    expect(settle(dated([12, 12], [12]), [listed(at(2), 12)], parts)).toEqual(unmoved(parts));
    const whole = [listed(at(1), 24), listed(at(2), 12)];
    const places = [at(1), at(2), announced];
    expect(settle(dated([12, 12], [12]), whole, places)).toEqual(unmoved(places));
    const short = [listed(at(1), 23), listed(at(2), 12)];
    expect(settle(dated([12, 12], [12]), short, places)).toEqual([[1, 0], null, null]);
  });

  it('keeps an entry that counts through all the seasons', () => {
    const places = [at(null), at(2), at(3)];
    const entries = [listed(at(null), 36), listed(at(2), 12)];
    expect(settle(dated([12, 12], [12]), entries, places)).toEqual([[null, 0], null, null]);
  });
});

describe('seasonsToCheck', () => {
  const seasons = [1, 2, 3];
  const places = [at(1), at(2), at(3)];

  it('asks for nothing when TMDB has every season of the table', () => {
    const entries = [listed(at(3), 12)];
    expect(seasonsToCheck({ places: [...places, at(null)], entries, seasons })).toEqual([]);
  });

  it('asks only for what can change where an entry goes', () => {
    const more = [...places, at(4)];
    const asked = (...entries: ReturnType<typeof listed>[]) =>
      seasonsToCheck({ places: more, entries, seasons });
    expect(asked(listed(at(1), 12))).toEqual([]);
    expect(asked(listed(at(4), 12))).toEqual([]);
    expect(asked(listed(at(3), 12))).toEqual([1, 2]);
    expect(asked(listed(at(3), 12), listed(at(4), 12))).toEqual([1, 2, 3]);
  });
});
