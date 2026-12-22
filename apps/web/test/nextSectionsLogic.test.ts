import type { NextEpisodeGroup, NextEpisodeRow } from '@metrack/domain';
import { describe, expect, it } from 'vitest';
import { isStaleOpen, rememberStaleOpen } from '../src/logic/nextStaleStore';
import { sectionNextRows } from '../src/logic/sectionNextRows';

const at = (id: number, group: NextEpisodeGroup) => ({ series: { id }, group }) as NextEpisodeRow;

function memory(): Storage {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  } as unknown as Storage;
}

describe('sectionNextRows', () => {
  it('splits the sorted rows by group in display order and drops empty groups', () => {
    const sections = sectionNextRows([
      at(1, 'pinned'),
      at(2, 'active'),
      at(3, 'active'),
      at(4, 'stale'),
    ]);
    expect(sections.map((s) => s.group)).toEqual(['pinned', 'active', 'stale']);
    expect(sections[1]!.rows.map((r) => r.series.id)).toEqual([2, 3]);
  });

  it('returns no section for no rows', () => {
    expect(sectionNextRows([])).toEqual([]);
  });
});

describe('nextStaleStore', () => {
  it('is closed until opened and remembered per user', () => {
    const storage = memory();
    expect(isStaleOpen(1, storage)).toBe(false);
    rememberStaleOpen(1, true, storage);
    expect(isStaleOpen(1, storage)).toBe(true);
    expect(isStaleOpen(2, storage)).toBe(false);
    rememberStaleOpen(1, false, storage);
    expect(isStaleOpen(1, storage)).toBe(false);
  });

  it('survives a storage that throws', () => {
    const broken = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
      removeItem: () => {
        throw new Error('denied');
      },
    };
    expect(isStaleOpen(1, broken)).toBe(false);
    expect(() => rememberStaleOpen(1, true, broken)).not.toThrow();
  });
});
