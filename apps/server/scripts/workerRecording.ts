import type { D1Database } from '../src/storage/d1/D1Database.js';
import type { D1PreparedStatement } from '../src/storage/d1/D1PreparedStatement.js';
import type { D1Result } from '../src/storage/d1/D1Result.js';
import { createWorkerHandler } from '../src/worker/createWorkerHandler.js';
import type { WorkerEnv } from '../src/worker/WorkerEnv.js';

export const SECRET = 'measure-cpu';

/** One request with what D1 answered to each of its statements, in order. */
export interface Recording {
  name: string;
  path: string;
  answers: string[];
}

/** A database that answers every statement with `answer`, given how to run it for real. */
export function databaseOf(
  answer: (run: () => Promise<D1Result>) => Promise<D1Result>,
  db?: D1Database,
) {
  const statementOf = (inner?: D1PreparedStatement): D1PreparedStatement => {
    const all = () => answer(() => inner!.all());
    return {
      bind: (...values: never[]) => statementOf(inner?.bind(...values)),
      all,
      run: all,
      first: async () => ((await all()).results[0] ?? null) as never,
    };
  };
  return {
    prepare: (sql: string) => statementOf(db?.prepare(sql)),
    batch: async (statements: D1PreparedStatement[]) => {
      const results: D1Result[] = [];
      for (const statement of statements) results.push(await statement.all());
      return results;
    },
  } as unknown as D1Database;
}

/** Sends requests through the Worker's own handler, which builds the app once and keeps it, as an isolate does. */
export function isolateOf(db: D1Database): (path: string) => Promise<void> {
  const handler = createWorkerHandler(() => undefined);
  const env = { DB: db, IMAGES: {} } as unknown as WorkerEnv;
  const context = { waitUntil: () => {}, passThroughOnException: () => {}, props: {} };
  return async (path) => {
    const request = new Request(`http://localhost${path}`, {
      headers: { cookie: `metrack_session=${SECRET}` },
    });
    const response = await handler.fetch(request, env, context);
    await response.arrayBuffer();
    if (response.status !== 200) throw new Error(`${path} answered ${response.status}`);
  };
}
