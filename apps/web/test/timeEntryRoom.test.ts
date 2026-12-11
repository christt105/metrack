import { describe, expect, it } from 'vitest';
import type { TimeEntriesResponse } from '@metrack/domain';
import { timeEntryRoom } from '../src/logic/timeEntryRoom';

const entry = { id: 1, kind: 'videogame', itemId: 3, date: '2024-05-01', minutes: 90 } as const;

describe('timeEntryRoom', () => {
  it('has no limit for items without Steam playtime', () => {
    const response: TimeEntriesResponse = {
      entries: [entry],
      totalMinutes: 90,
      unplacedMinutes: null,
      undatedMinutes: 0,
    };
    expect(timeEntryRoom(response)).toBeNull();
    expect(timeEntryRoom(response, entry)).toBeNull();
  });

  it('allows what is unplaced, plus the edited entry itself', () => {
    const response: TimeEntriesResponse = {
      entries: [entry],
      totalMinutes: 600,
      unplacedMinutes: 120,
      undatedMinutes: 120,
    };
    expect(timeEntryRoom(response)).toBe(120);
    expect(timeEntryRoom(response, entry)).toBe(210);
  });
});
