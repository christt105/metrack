import type { D1Database } from '../../src/storage/d1/D1Database.js';
import type { D1PreparedStatement } from '../../src/storage/d1/D1PreparedStatement.js';
import type { D1Result } from '../../src/storage/d1/D1Result.js';
import type { ReadMeter } from './ReadMeter.js';

/** Wraps a database so `meter` counts the rows and queries that go through it; Miniflare reports `rows_read` like D1. */
export function meterReads(db: D1Database, meter: ReadMeter): D1Database {
  const count = (result: D1Result): D1Result => {
    meter.queries += 1;
    meter.rowsRead += (result.meta as unknown as { rows_read?: number }).rows_read ?? 0;
    return result;
  };
  const inners = new WeakMap<D1PreparedStatement, D1PreparedStatement>();
  const wrap = (inner: D1PreparedStatement): D1PreparedStatement => {
    const wrapper: D1PreparedStatement = {
      bind: (...values) => wrap(inner.bind(...values)),
      all: async () => count(await inner.all()),
      run: async () => count(await inner.run()),
      first: async () => {
        const result = count(await inner.all());
        return (result.results[0] ?? null) as never;
      },
    };
    inners.set(wrapper, inner);
    return wrapper;
  };
  return {
    prepare: (sql) => wrap(db.prepare(sql)),
    batch: async (statements) => {
      const results = await db.batch(
        statements.map((statement) => inners.get(statement) ?? statement),
      );
      results.forEach(count);
      return results;
    },
  };
}
