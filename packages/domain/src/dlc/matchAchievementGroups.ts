import type { AchievementGroup } from './AchievementGroup.js';
import type { DlcCandidate } from './DlcCandidate.js';

function normalize(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function named(title: string, group: string): boolean {
  const name = normalize(group);
  if (name === '') return false;
  const padded = ` ${normalize(title)} `;
  return padded.includes(` ${name} `);
}

/**
 * Which game of the library each achievement group belongs to, by group id. A group goes to the DLC whose Steam app
 * id Steam names for it, else to the DLC whose title contains the group's name, else, when exactly one group and one
 * DLC are left, to that DLC. A group that matches none stays out of the map, and a DLC gets at most one group.
 */
export function matchAchievementGroups(
  groups: readonly AchievementGroup[],
  dlcs: readonly DlcCandidate[],
): Map<number, number> {
  const matched = new Map<number, number>();
  const taken = new Set<number>();
  const assign = (group: AchievementGroup, dlc: DlcCandidate | undefined): void => {
    if (!dlc || matched.has(group.id) || taken.has(dlc.id)) return;
    matched.set(group.id, dlc.id);
    taken.add(dlc.id);
  };
  for (const group of groups) {
    if (group.dlcAppId === null) continue;
    assign(
      group,
      dlcs.find((dlc) => !taken.has(dlc.id) && dlc.steamAppId === group.dlcAppId),
    );
  }
  for (const group of groups) {
    if (matched.has(group.id)) continue;
    const found = dlcs.filter((dlc) => !taken.has(dlc.id) && named(dlc.title, group.name));
    if (found.length === 1) assign(group, found[0]);
  }
  const groupsLeft = groups.filter((group) => !matched.has(group.id));
  const dlcsLeft = dlcs.filter((dlc) => !taken.has(dlc.id));
  if (groupsLeft.length === 1 && dlcsLeft.length === 1) assign(groupsLeft[0]!, dlcsLeft[0]);
  return matched;
}
