import type { WrappedCount } from './WrappedCount.js';

/** Counts each name once per item that has it and keeps the `limit` most frequent, ties by name. */
export function topCounts(items: readonly (readonly string[])[], limit: number): WrappedCount[] {
  const counts = new Map<string, number>();
  for (const names of items) {
    for (const name of new Set(names.map((entry) => entry.trim()).filter((entry) => entry))) {
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
  }
  return [...counts]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, limit);
}
