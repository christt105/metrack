import { describe, expect, it } from 'vitest';
import type { SteamAchievement } from '@metrack/domain';
import { sortAchievements } from '../src/logic/sortAchievements';

const make = (apiName: string, percent: number | null): SteamAchievement => ({
  apiName,
  groupId: 0,
  name: apiName,
  description: null,
  hidden: false,
  iconUrl: null,
  unlocked: false,
  unlockedAt: null,
  percent,
});

describe('sortAchievements', () => {
  const list = [make('a', 50), make('b', null), make('c', 2), make('d', 0)];

  it('keeps Steam order', () => {
    expect(sortAchievements(list, 'steam').map((a) => a.apiName)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('puts the rarest first and those without a percentage last', () => {
    expect(sortAchievements(list, 'rarity').map((a) => a.apiName)).toEqual(['d', 'c', 'a', 'b']);
  });
});
