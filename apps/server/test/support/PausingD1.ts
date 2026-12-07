import type { D1Database } from '../../src/storage/d1/D1Database.js';
import type { D1PreparedStatement } from '../../src/storage/d1/D1PreparedStatement.js';
import type { D1Result } from '../../src/storage/d1/D1Result.js';

/** A database whose next `batch`, once held, waits until the test lets it run, so a test can write in between. */
export class PausingD1 implements D1Database {
  private held: ((release: () => void) => void) | undefined;

  constructor(private readonly db: D1Database) {}

  prepare(sql: string): D1PreparedStatement {
    return this.db.prepare(sql);
  }

  /** Holds the next batch. Resolves once that batch is waiting, with the function that lets it run. */
  holdNextBatch(): Promise<() => void> {
    return new Promise((reached) => {
      this.held = reached;
    });
  }

  async batch(statements: D1PreparedStatement[]): Promise<D1Result[]> {
    const held = this.held;
    this.held = undefined;
    if (held) await new Promise<void>((release) => held(release));
    return this.db.batch(statements);
  }
}
