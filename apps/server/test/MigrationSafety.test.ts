import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { MIGRATION_CONTRACTS } from './support/MIGRATION_CONTRACTS.js';
import { destructiveStatements, normalizeStatements } from './support/destructiveStatements.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const sources: ReadonlyArray<{ prefix: string; dir: string; extension: string }> = [
  { prefix: 'd1', dir: join(root, 'd1', 'migrations'), extension: '.sql' },
  { prefix: 'ts', dir: join(root, 'src', 'storage', 'migrations'), extension: '.ts' },
];

function migrationFiles(): Map<string, string> {
  const files = new Map<string, string>();
  for (const { prefix, dir, extension } of sources) {
    for (const name of readdirSync(dir)) {
      if (name.endsWith(extension) && name !== 'index.ts') {
        files.set(`${prefix}/${name}`, readFileSync(join(dir, name), 'utf8'));
      }
    }
  }
  return files;
}

describe('migration safety', () => {
  const files = migrationFiles();

  it('finds the migrations of both kinds', () => {
    expect([...files.keys()].some((key) => key.startsWith('d1/'))).toBe(true);
    expect([...files.keys()].some((key) => key.startsWith('ts/'))).toBe(true);
  });

  it('lets only listed contract migrations destroy schema or data', () => {
    const offenders = [...files]
      .filter(([key]) => !(key in MIGRATION_CONTRACTS))
      .map(([key, source]) => ({ key, found: destructiveStatements(source) }))
      .filter(({ found }) => found.length > 0)
      .map(({ key, found }) => `${key}: ${found.join(', ')}`);
    expect(offenders, 'destructive migrations must be additive or listed as contracts').toEqual([]);
  });

  it('lists only migrations that exist and are destructive, each with a reason', () => {
    const stale = Object.entries(MIGRATION_CONTRACTS)
      .filter(([key, reason]) => {
        const source = files.get(key);
        return (
          source === undefined || destructiveStatements(source).length === 0 || reason.trim() === ''
        );
      })
      .map(([key]) => key);
    expect(stale).toEqual([]);
  });
});

describe('destructive statement detection', () => {
  it('flags each destructive form regardless of case and spacing', () => {
    expect(destructiveStatements('drop\n  TABLE x;')).toEqual(['DROP']);
    expect(destructiveStatements('ALTER TABLE a DROP COLUMN b;')).toEqual(['DROP']);
    expect(destructiveStatements('alter   table a\n rename to b;')).toEqual([
      'ALTER TABLE ... RENAME',
    ]);
    expect(destructiveStatements('DELETE FROM t;')).toEqual(['DELETE FROM']);
    expect(
      destructiveStatements('DROP TABLE api_token; ALTER TABLE api_token_new RENAME TO api_token;'),
    ).toEqual(['DROP', 'ALTER TABLE ... RENAME']);
  });

  it('flags statements built in template literals', () => {
    expect(destructiveStatements('db.exec(`DROP TABLE ${table}`);')).toEqual(['DROP']);
  });

  it('accepts additive statements and cascading foreign keys', () => {
    const additive = `
      CREATE TABLE t (id INTEGER PRIMARY KEY, user_id INTEGER REFERENCES user (id) ON DELETE CASCADE);
      ALTER TABLE t ADD COLUMN note TEXT;
      CREATE INDEX t_note ON t (note);
      UPDATE t SET note = '';
    `;
    expect(destructiveStatements(additive)).toEqual([]);
  });

  it('ignores comments', () => {
    const commented =
      '-- DROP TABLE x;\n/* DELETE FROM y; */\n// ALTER TABLE a RENAME TO b\nSELECT 1;';
    expect(destructiveStatements(commented)).toEqual([]);
    expect(normalizeStatements('A  B\n\tC')).toBe('a b c');
  });
});
