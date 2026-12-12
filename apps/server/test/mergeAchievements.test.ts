import { describe, expect, it } from 'vitest';
import { mergeAchievements } from '../src/steam/mergeAchievements.js';

const schema = [
  { name: 'A', displayName: 'Alpha', description: 'a', icon: 'ia', icongray: 'ga' },
  { name: 'B', displayName: 'Beta', hidden: 1, description: 'b', icon: 'ib', icongray: 'gb' },
  { name: 'C', displayName: 'Gamma', description: '', icon: 'ic', icongray: 'gc' },
  { name: 'D', displayName: 'Delta', hidden: 1, description: 'd', icon: 'id', icongray: 'gd' },
];

describe('mergeAchievements', () => {
  it('puts unlocked first by latest unlock, then locked in schema order', () => {
    const merged = mergeAchievements(schema, [
      { apiname: 'A', achieved: 1, unlocktime: 100 },
      { apiname: 'B', achieved: 0, unlocktime: 0 },
      { apiname: 'D', achieved: 1, unlocktime: 200 },
    ]);
    expect(merged.map((a) => a.apiName)).toEqual(['D', 'A', 'B', 'C']);
  });

  it('shows the colour icon only when unlocked and hides locked secrets, not unlocked ones', () => {
    const merged = mergeAchievements(schema, [
      { apiname: 'B', achieved: 1, unlocktime: 50 },
      { apiname: 'D', achieved: 0 },
    ]);
    const byName = Object.fromEntries(merged.map((a) => [a.apiName, a]));
    expect(byName.B).toMatchObject({
      iconUrl: 'ib',
      description: 'b',
      hidden: true,
      unlocked: true,
    });
    expect(byName.D).toMatchObject({
      iconUrl: 'gd',
      description: null,
      hidden: true,
      unlocked: false,
    });
    expect(byName.A?.iconUrl).toBe('ga');
    expect(byName.C?.description).toBeNull();
  });

  it('treats an unlock without a time as unlocked with no date and falls back to the api name', () => {
    const merged = mergeAchievements(
      [{ name: 'X', icon: 'ix', icongray: 'gx' }],
      [{ apiname: 'X', achieved: 1, unlocktime: 0 }],
    );
    expect(merged).toEqual([
      {
        apiName: 'X',
        groupId: 0,
        name: 'X',
        description: null,
        hidden: false,
        iconUrl: 'ix',
        unlocked: true,
        unlockedAt: null,
        percent: null,
      },
    ]);
  });

  it('puts each achievement in the group Steam gives it, the base game when it gives none', () => {
    const merged = mergeAchievements([{ name: 'A' }, { name: 'B' }], [], new Map([['B', 1]]));
    expect(merged.map((achievement) => [achievement.apiName, achievement.groupId])).toEqual([
      ['A', 0],
      ['B', 1],
    ]);
  });
});

describe('achievement percentages', () => {
  it('gives each achievement its share of players and null when Steam lacks it', () => {
    const merged = mergeAchievements(
      [{ name: 'A' }, { name: 'B' }],
      [],
      new Map(),
      new Map([['A', 12.5]]),
    );
    expect(merged.map((achievement) => achievement.percent)).toEqual([12.5, null]);
  });
});

describe('achievement icons', () => {
  it('moves legacy icon addresses to the community assets host and keeps others', () => {
    const [locked] = mergeAchievements(
      [
        {
          name: 'NEW',
          displayName: 'New',
          description: 'n',
          icon: 'https://steamcdn-a.akamaihd.net/steamcommunity/public/images/apps/1030300/19fede5ccb968097ddcf8ed8956cb18b740ff7f8.jpg',
          icongray:
            'https://steamcdn-a.akamaihd.net/steamcommunity/public/images/apps/1030300/875e5dacb9602541bc09f8e812745addf3ccde8e.jpg',
        },
      ],
      [],
    );
    expect(locked?.iconUrl).toBe(
      'https://shared.fastly.steamstatic.com/community_assets/images/apps/1030300/875e5dacb9602541bc09f8e812745addf3ccde8e.jpg',
    );
    expect(mergeAchievements(schema, [])[0]?.iconUrl).toBe('ga');
  });
});
