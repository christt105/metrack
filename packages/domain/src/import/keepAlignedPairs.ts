import type { EpisodeGap } from './EpisodeGap.js';
import type { EpisodePair } from './EpisodePair.js';
import { groupBy } from './groupBy.js';
import type { ImportEpisode } from './ImportEpisode.js';
import type { SourceEpisode } from './SourceEpisode.js';
import type { TitlePairs } from './TitlePairs.js';

/** Splits pairs in order into the smallest groups that share no season with each other. */
function splitBySeasons(pairs: readonly EpisodePair[]): EpisodePair[][] {
  const groups: EpisodePair[][] = [];
  let last: EpisodePair | undefined;
  for (const pair of pairs) {
    const linked =
      last?.source.season === pair.source.season ||
      last?.target.seasonNumber === pair.target.seasonNumber;
    if (linked) groups.at(-1)?.push(pair);
    else groups.push([pair]);
    last = pair;
  }
  return groups;
}

/** Whether every gap that moves the count does it for the same reason: one side, always the same, lists more episodes. */
function isExplained(gaps: readonly EpisodeGap[]): boolean {
  const uneven = gaps.filter((gap) => gap.source !== gap.target);
  return uneven.every((gap) => gap.source === 0) || uneven.every((gap) => gap.target === 0);
}

/**
 * Leaves out the pairs that share a day by coincidence. `pairs` come in order and are looked at in groups of seasons
 * that share episodes. A pair as far from the start of its group on both sides is kept. The others are only kept when
 * the group starts together, what moves them is that one side lists episodes the other does not have, and no title
 * says otherwise.
 */
export function keepAlignedPairs(
  pairs: readonly EpisodePair[],
  source: readonly SourceEpisode[],
  target: readonly ImportEpisode[],
  titles: TitlePairs,
): EpisodePair[] {
  const sourcePlace = new Map(source.map((episode, i) => [episode, i]));
  const targetPlace = new Map(target.map((episode, i) => [episode, i]));
  const sourceSeasons = groupBy(source, ({ season }) => season);
  const targetSeasons = groupBy(target, ({ seasonNumber }) => seasonNumber);
  const titled = new Set(titles.confirmed.flatMap((pair) => [pair.source, pair.target]));
  const placeOf = (pair: EpisodePair) => ({
    source: sourcePlace.get(pair.source) as number,
    target: targetPlace.get(pair.target) as number,
  });
  const keepAligned = (group: readonly EpisodePair[]): readonly EpisodePair[] => {
    if (group.every((pair) => pair.source.number === pair.target.number)) return group;
    const first = group[0] as EpisodePair;
    const last = group.at(-1) as EpisodePair;
    const start = placeOf({
      source: sourceSeasons.get(first.source.season)?.[0] as SourceEpisode,
      target: targetSeasons.get(first.target.seasonNumber)?.[0] as ImportEpisode,
    });
    const end = placeOf({
      source: sourceSeasons.get(last.source.season)?.at(-1) as SourceEpisode,
      target: targetSeasons.get(last.target.seasonNumber)?.at(-1) as ImportEpisode,
    });
    const places = [
      { source: start.source - 1, target: start.target - 1 },
      ...group.map(placeOf),
      { source: end.source + 1, target: end.target + 1 },
    ];
    const gaps = places.slice(1).map((place, i) => {
      const before = places[i] as typeof place;
      return {
        source: place.source - before.source - 1,
        target: place.target - before.target - 1,
      };
    });
    const startTogether = gaps[0]?.source === gaps[0]?.target;
    const isMoved = (pair: EpisodePair): boolean => {
      const place = placeOf(pair);
      return place.source - start.source !== place.target - start.target;
    };
    const isRefuted = (pair: EpisodePair): boolean =>
      titles.contradicts(pair) && (titled.has(pair.source) || titled.has(pair.target));
    if (startTogether && isExplained(gaps) && !group.some((p) => isMoved(p) && isRefuted(p))) {
      return group;
    }
    return group.filter((pair) => !isMoved(pair));
  };
  return splitBySeasons(pairs).flatMap(keepAligned);
}
