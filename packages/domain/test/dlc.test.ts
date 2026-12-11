import { describe, expect, it } from 'vitest';
import { matchAchievementGroups } from '../src/dlc/matchAchievementGroups.js';
import { parentLinkProblem } from '../src/dlc/parentLinkProblem.js';

describe('matchAchievementGroups', () => {
  it('gives the only group to the only DLC, whatever its title', () => {
    const groups = [{ id: 1, name: 'Sea of Sorrow', dlcAppId: null }];
    const dlcs = [{ id: 7, title: 'Silksong DLC', steamAppId: '3928720' }];
    expect(matchAchievementGroups(groups, dlcs)).toEqual(new Map([[1, 7]]));
  });

  it('matches by the DLC app id Steam names, then by the group name in the title', () => {
    const groups = [
      { id: 1, name: 'Legacy of the Moonspell', dlcAppId: '2230760' },
      { id: 2, name: 'Tides of the Foscari', dlcAppId: null },
      { id: 3, name: 'Extra Content', dlcAppId: null },
    ];
    const dlcs = [
      { id: 20, title: 'Vampire Survivors: Tides of the Foscari', steamAppId: null },
      { id: 10, title: 'Moonspell', steamAppId: '2230760' },
    ];
    expect(matchAchievementGroups(groups, dlcs)).toEqual(
      new Map([
        [1, 10],
        [2, 20],
      ]),
    );
  });

  it('ignores accents, case and punctuation, and needs whole words', () => {
    const groups = [{ id: 1, name: 'Sea of Sorrow', dlcAppId: null }];
    expect(
      matchAchievementGroups(groups, [
        { id: 1, title: 'Hollow Knight: Silksong – SEA OF SÓRROW', steamAppId: null },
        { id: 2, title: 'Other', steamAppId: null },
      ]),
    ).toEqual(new Map([[1, 1]]));
    expect(
      matchAchievementGroups(
        [{ id: 1, name: 'Sea', dlcAppId: null }],
        [
          { id: 1, title: 'Seashore', steamAppId: null },
          { id: 2, title: 'Other', steamAppId: null },
        ],
      ),
    ).toEqual(new Map());
  });

  it('leaves groups unmatched when several DLC could fit and gives each DLC one group', () => {
    const groups = [
      { id: 1, name: 'Chapter', dlcAppId: null },
      { id: 2, name: 'Bonus', dlcAppId: null },
    ];
    const dlcs = [
      { id: 1, title: 'Chapter One', steamAppId: null },
      { id: 2, title: 'Chapter Two', steamAppId: null },
    ];
    expect(matchAchievementGroups(groups, dlcs)).toEqual(new Map());
    expect(
      matchAchievementGroups(
        [
          { id: 1, name: 'Act', dlcAppId: '5' },
          { id: 2, name: 'Act', dlcAppId: '5' },
        ],
        [{ id: 9, title: 'Act', steamAppId: '5' }],
      ),
    ).toEqual(new Map([[1, 9]]));
  });

  it('matches nothing without DLC', () => {
    expect(matchAchievementGroups([{ id: 1, name: 'DLC', dlcAppId: null }], [])).toEqual(new Map());
  });
});

describe('parentLinkProblem', () => {
  it('allows linking a game without DLC to a base game', () => {
    expect(parentLinkProblem({ id: 2, parentId: null }, { id: 1, parentId: null }, false)).toBe(
      null,
    );
  });

  it('refuses a missing base, the game itself, a DLC as base and a game that has DLC', () => {
    expect(parentLinkProblem({ id: 2, parentId: null }, undefined, false)).toBe('missing');
    expect(parentLinkProblem({ id: 2, parentId: null }, { id: 2, parentId: null }, false)).toBe(
      'self',
    );
    expect(parentLinkProblem({ id: 2, parentId: null }, { id: 1, parentId: 3 }, false)).toBe(
      'nested',
    );
    expect(parentLinkProblem({ id: 2, parentId: null }, { id: 1, parentId: null }, true)).toBe(
      'has_dlcs',
    );
  });
});
