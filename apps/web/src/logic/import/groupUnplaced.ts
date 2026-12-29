import type { UnplacedEpisode } from './UnplacedEpisode';
import type { UnplacedGroup } from './UnplacedGroup';

/** The episodes left out by reason, each group in the order of the history's own numbering. */
export function groupUnplaced(episodes: readonly UnplacedEpisode[]): UnplacedGroup[] {
  const groups: UnplacedGroup[] = [];
  const sorted = [...episodes].sort((a, b) => a.season - b.season || a.number - b.number);
  for (const episode of sorted) {
    const group = groups.find(({ reason }) => reason === episode.reason);
    if (group) group.episodes.push(episode);
    else groups.push({ reason: episode.reason, episodes: [episode] });
  }
  return groups;
}
