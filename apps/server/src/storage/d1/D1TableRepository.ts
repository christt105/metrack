import type { ActivityRecording } from '../../community/ActivityRecording.js';
import { activityWrites } from '../mapping/activityWrites.js';
import { entryFeedbackDeletes } from '../mapping/entryThreadSql.js';
import type { UserScope } from '../../users/UserScope.js';
import type { MediaEntityRepository } from '../repositories/MediaEntityRepository.js';
import type { CatalogUpdateOptions } from '../repositories/CatalogUpdateOptions.js';
import type { UpdateOptions } from '../repositories/UpdateOptions.js';
import type { SqlStatement } from '../mapping/SqlStatement.js';
import { EntryWriteConflict } from '../EntryWriteConflict.js';
import { CatalogConflictError } from '../CatalogConflictError.js';
import { SharedCatalogError } from '../SharedCatalogError.js';
import type { MediaTableSpec } from '../mapping/MediaTableSpec.js';
import type { Row } from '../mapping/Row.js';
import type { RowValues } from '../mapping/RowValues.js';
import type { SqlValue } from '../mapping/SqlValue.js';
import {
  findCatalog,
  insertCatalog,
  insertEntry,
  MAX_IDS_PER_QUERY,
  placeholders,
  qualifyColumn,
  selectEntries,
  selectMedia,
} from '../mapping/mediaTableSql.js';
import { bumpCatalogVersionIfRowChanges } from '../mapping/catalogVersionSql.js';
import { catalogConflicts } from '../mapping/catalogConflicts.js';
import { pinnedCatalogValues } from '../mapping/pinnedCatalogValues.js';
import {
  assignments,
  changedColumns,
  changedValues,
  ownedCatalog,
  omitUnchangedOrdering,
  parseOverrides,
  releasedCatalog,
  splitRow,
  entryWriteCondition,
  unchangedSince,
  withoutId,
} from '../mapping/tableRows.js';
import type { D1Database } from './D1Database.js';
import { execute, queryAll, queryFirst, statement } from './d1Query.js';

/**
 * Typed CRUD over one media type stored as a shared catalog row plus one personal entry per user, as
 * described by its `MediaTableSpec`, on D1. It follows `SqliteTableRepository` statement for statement;
 * writes that touch the catalog and the entry together go through `batch`, which D1 runs atomically.
 */
export class D1TableRepository<T extends { id: number }> implements MediaEntityRepository<T> {
  private readonly table: MediaTableSpec<T>['table'];
  private readonly entryTable: string;
  private readonly key: string;
  private readonly entryColumns: ReadonlySet<string>;

  constructor(
    protected readonly db: D1Database,
    protected readonly scope: UserScope,
    private readonly spec: MediaTableSpec<T>,
  ) {
    this.table = spec.table;
    this.entryTable = `${spec.table}_entry`;
    this.key = `${spec.table}_id`;
    this.entryColumns = new Set(spec.entryColumns);
  }

  async create(input: Omit<T, 'id'>, activity?: ActivityRecording): Promise<T> {
    const { catalog, entry } = this.split(this.spec.toRow(input));
    const userId = this.scope.userId();
    const existing = await this.findCatalogRow(catalog);
    const { sql, params } = insertEntry(this.spec, entry, userId, existing);
    const recording = activityWrites(userId, this.table, existing, activity).map((write) =>
      statement(this.db, write.sql, write.params),
    );
    let id: number;
    if (existing !== undefined) {
      if (recording.length === 0) await execute(this.db, sql, ...params);
      else await this.db.batch([statement(this.db, sql, params), ...recording]);
      id = existing;
    } else {
      const insert = insertCatalog(this.spec, ownedCatalog(this.spec, catalog, userId));
      const [inserted] = await this.db.batch([
        statement(this.db, insert.sql, insert.params),
        statement(this.db, sql, params),
        ...recording,
      ]);
      id = Number(inserted?.meta.last_row_id);
    }
    return this.require(id);
  }

  async get(id: number): Promise<T | undefined> {
    return this.find(id);
  }

  async getMany(ids: readonly number[]): Promise<T[]> {
    const found: T[] = [];
    for (let start = 0; start < ids.length; start += MAX_IDS_PER_QUERY) {
      const chunk = ids.slice(start, start + MAX_IDS_PER_QUERY);
      found.push(...(await this.where(`c.id IN (${placeholders(chunk.length)})`, ...chunk)));
    }
    return found.sort((a, b) => a.id - b.id);
  }

  /** An extra condition `findBySlugs` adds, starting with ` AND `; none by default. */
  protected readonly slugCondition: string = '';

  async findBySlugs(slugs: readonly string[]): Promise<T[]> {
    if (slugs.length === 0) return [];
    return this.where(
      `${qualifyColumn(this.spec, 'slug')} IN (${placeholders(slugs.length)})${this.slugCondition} ORDER BY c.id`,
      ...slugs,
    );
  }

  /** Reads the user's whole library; cache it (nr8fn1). */
  async list(): Promise<T[]> {
    return this.where('1 = 1 ORDER BY c.id');
  }

  async update(id: number, patch: Partial<Omit<T, 'id'>>, options: UpdateOptions = {}): Promise<T> {
    for (let attempt = 0; ; attempt += 1) {
      const { base, overrides, row } = await this.requireStored(id);
      const rest: Record<string, unknown> = {};
      const nextOverrides = { ...overrides };
      for (const [field, value] of Object.entries(patch)) {
        if (field in overrides) nextOverrides[field] = value;
        else rest[field] = value;
      }
      const next = this.split(this.spec.toRow({ ...withoutId(base), ...rest } as Omit<T, 'id'>));
      const changed = changedColumns(row, next.catalog);
      if (changed.length > 0 && !options.allowSharedCatalog && (await this.sharedWithOthers(id))) {
        throw new SharedCatalogError(this.table, changed);
      }
      const before = { ...base, ...overrides };
      const after = { ...base, ...rest, ...nextOverrides };
      const activity = options.recordActivity?.(before, after);
      const expected = entryWriteCondition(this.spec, row, this.scope.userId(), options);
      try {
        await this.write(id, next, nextOverrides, row, activity, expected);
      } catch (error) {
        if (error instanceof EntryWriteConflict && !options.expectedWatches && attempt < 2)
          continue;
        throw error;
      }
      return this.require(id);
    }
  }

  async updateCatalog(
    id: number,
    patch: Partial<Omit<T, 'id'>>,
    options: CatalogUpdateOptions<T> = {},
  ): Promise<T> {
    const { base, overrides, row } = await this.requireStored(id);
    const before = this.split(this.spec.toRow(withoutId(base) as Omit<T, 'id'>));
    const after = this.split(this.spec.toRow({ ...withoutId(base), ...patch } as Omit<T, 'id'>));
    const personal = changedColumns(before.entry, after.entry);
    if (personal.length > 0) throw new Error(`Not catalog columns: ${personal.join(', ')}`);
    if (options.expected && this.changedSinceRead(base, overrides, options.expected)) {
      throw new CatalogConflictError(this.table, id);
    }
    const changed = changedValues(row, releasedCatalog(this.spec, after.catalog));
    if (Object.keys(changed).length === 0) return this.require(id);
    const guard = options.expected ? unchangedSince(row, Object.keys(changed)) : undefined;
    const bump = bumpCatalogVersionIfRowChanges(this.table, id, changed, guard);
    const condition = guard ? `id = ? AND ${guard.sql}` : 'id = ?';
    const results = await this.db.batch([
      ...(bump ? [statement(this.db, bump.sql, bump.params)] : []),
      statement(this.db, `UPDATE ${this.table} SET ${assignments(changed)} WHERE ${condition}`, [
        ...Object.values(changed),
        id,
        ...(guard?.params ?? []),
      ]),
    ]);
    if (guard && results[results.length - 1]?.meta.changes === 0) {
      throw new CatalogConflictError(this.table, id);
    }
    return this.require(id);
  }

  async pinCatalogValues(id: number, patch: Partial<Omit<T, 'id'>>): Promise<string[]> {
    const rows = await queryAll(this.db, `${selectEntries(this.spec)} WHERE c.id = ?`, id);
    const fields = new Set<string>();
    const writes = [];
    for (const row of rows) {
      const overrides = parseOverrides(row.overrides);
      const pinned = pinnedCatalogValues(
        this.spec.fromRow(row),
        patch as Record<string, unknown>,
        overrides,
      );
      if (Object.keys(pinned).length === 0) continue;
      for (const field of Object.keys(pinned)) fields.add(field);
      writes.push(
        statement(
          this.db,
          `UPDATE ${this.entryTable} SET overrides = ?
             WHERE user_id = ? AND ${this.key} = ? AND overrides = ?`,
          [
            JSON.stringify({ ...overrides, ...pinned }),
            Number(row.entry_user_id),
            id,
            String(row.overrides),
          ],
        ),
      );
    }
    if (writes.length === 0) return [...fields];
    const results = await this.db.batch(writes);
    if (results.some((result) => result.meta.changes === 0)) {
      throw new CatalogConflictError(this.table, id);
    }
    return [...fields];
  }

  async override(id: number, fields: Partial<Omit<T, 'id'>>): Promise<T> {
    const { base, overrides, row } = await this.requireStored(id);
    await this.write(
      id,
      { catalog: this.split(this.spec.toRow(withoutId(base) as Omit<T, 'id'>)).catalog, entry: {} },
      {
        ...overrides,
        ...fields,
      },
      row,
    );
    return this.require(id);
  }

  async clearOverride(id: number, field: string): Promise<T> {
    const { base, overrides, row } = await this.requireStored(id);
    const next = { ...overrides };
    delete next[field];
    const { catalog } = this.split(this.spec.toRow(withoutId(base) as Omit<T, 'id'>));
    await this.write(id, { catalog, entry: {} }, next, row);
    return this.require(id);
  }

  async overriddenFields(id: number): Promise<string[]> {
    return Object.keys((await this.requireStored(id)).overrides);
  }

  async delete(id: number): Promise<boolean> {
    const userId = this.scope.userId();
    const held = await queryFirst(
      this.db,
      `SELECT 1 FROM ${this.entryTable} WHERE user_id = ? AND ${this.key} = ?`,
      userId,
      id,
    );
    if (!held) return false;
    await this.db.batch([
      statement(this.db, `DELETE FROM ${this.entryTable} WHERE user_id = ? AND ${this.key} = ?`, [
        userId,
        id,
      ]),
      statement(
        this.db,
        'DELETE FROM activity WHERE user_id = ? AND collection = ? AND item_id = ?',
        [userId, this.table, id],
      ),
      ...entryFeedbackDeletes(this.table).map((sql) => statement(this.db, sql, [userId, id])),
      ...this.spec.relatedDeletes.map((sql) => statement(this.db, sql, [userId, id])),
      statement(
        this.db,
        `DELETE FROM ${this.table} WHERE id = ?
           AND NOT EXISTS (SELECT 1 FROM ${this.entryTable} WHERE ${this.key} = ?)`,
        [id, id],
      ),
    ]);
    return true;
  }

  /** The entities whose column is one of the values, in one query. The column name must be a trusted constant. */
  protected async findAllBy(column: string, values: readonly SqlValue[]): Promise<T[]> {
    if (values.length === 0) return [];
    return this.where(
      `${qualifyColumn(this.spec, column)} IN (${placeholders(values.length)}) ORDER BY c.id`,
      ...values,
    );
  }

  /** First entity whose column equals the value. The column name must be a trusted constant. */
  protected async findOneBy(column: string, value: SqlValue): Promise<T | undefined> {
    return (
      await this.where(`${qualifyColumn(this.spec, column)} = ? ORDER BY c.id LIMIT 1`, value)
    )[0];
  }

  /**
   * The user's entities matching a trusted condition over the catalog row `c` and the entry `e`, which may
   * end with an `ORDER BY` or `LIMIT`.
   */
  protected async where(condition: string, ...params: SqlValue[]): Promise<T[]> {
    const rows = await queryAll(
      this.db,
      `${selectMedia(this.spec)} WHERE ${condition}`,
      this.scope.userId(),
      ...params,
    );
    return rows.map((row) => this.merge(row));
  }

  private merge(row: Row): T {
    return { ...this.spec.fromRow(row), ...parseOverrides(row.overrides) };
  }

  private async find(id: number): Promise<T | undefined> {
    return (await this.where('c.id = ?', id))[0];
  }

  private async require(id: number): Promise<T> {
    const entity = await this.find(id);
    if (!entity) throw new Error(`${this.table} ${id} not found`);
    return entity;
  }

  private async requireStored(
    id: number,
  ): Promise<{ base: T; overrides: Record<string, unknown>; row: Row }> {
    const row = await queryFirst(
      this.db,
      `${selectMedia(this.spec)} WHERE c.id = ?`,
      this.scope.userId(),
      id,
    );
    if (!row) throw new Error(`${this.table} ${id} not found`);
    return {
      base: this.spec.fromRow(row),
      overrides: parseOverrides(row.overrides),
      row,
    };
  }

  private changedSinceRead(
    base: T,
    overrides: Record<string, unknown>,
    expected: Partial<T>,
  ): boolean {
    return (
      catalogConflicts<T>(
        (entity) => this.split(this.spec.toRow(entity)).catalog,
        withoutId(base),
        withoutId({ ...base, ...overrides }),
        expected,
      ).length > 0
    );
  }

  private async sharedWithOthers(id: number): Promise<boolean> {
    return (
      (await queryFirst(
        this.db,
        `SELECT 1 FROM ${this.entryTable} WHERE ${this.key} = ? AND user_id <> ? LIMIT 1`,
        id,
        this.scope.userId(),
      )) !== undefined
    );
  }

  private async findCatalogRow(catalog: RowValues): Promise<number | undefined> {
    for (const columns of this.spec.catalogKeys) {
      const lookup = findCatalog(this.spec, columns, catalog);
      if (!lookup) continue;
      const row = await queryFirst(this.db, lookup.sql, ...lookup.params);
      if (row) return Number(row.id);
    }
    return undefined;
  }

  private async write(
    id: number,
    values: { catalog: RowValues; entry: RowValues },
    overrides: Record<string, unknown>,
    before: Row,
    activity?: ActivityRecording,
    expected?: SqlStatement,
  ): Promise<void> {
    const userId = this.scope.userId();
    const catalog = { ...releasedCatalog(this.spec, values.catalog) };
    const entry = { ...values.entry };
    omitUnchangedOrdering(this.spec, before, catalog, entry);
    const changed = changedValues(before, catalog);
    const guard = expected && {
      sql: `EXISTS (SELECT 1 FROM ${this.entryTable} WHERE user_id = ? AND ${this.key} = ? AND ${expected.sql})`,
      params: [userId, id, ...expected.params],
    };
    const bump = bumpCatalogVersionIfRowChanges(this.table, id, changed, guard);
    const nextEntry = { ...entry, overrides: JSON.stringify(overrides) };
    const results = await this.db.batch([
      ...(bump ? [statement(this.db, bump.sql, bump.params)] : []),
      ...(Object.keys(changed).length > 0
        ? [
            statement(
              this.db,
              `UPDATE ${this.table} SET ${assignments(changed)} WHERE id = ?${guard ? ` AND ${guard.sql}` : ''}`,
              [...Object.values(changed), id, ...(guard?.params ?? [])],
            ),
          ]
        : []),
      ...activityWrites(userId, this.table, id, activity, guard).map(({ sql, params }) =>
        statement(this.db, sql, params),
      ),
      statement(
        this.db,
        `UPDATE ${this.entryTable} SET ${assignments(nextEntry)}
           WHERE user_id = ? AND ${this.key} = ?${expected ? ` AND ${expected.sql}` : ''}`,
        [...Object.values(nextEntry), userId, id, ...(expected?.params ?? [])],
      ),
    ]);
    if (expected && results.at(-1)?.meta.changes === 0) throw new EntryWriteConflict();
  }

  private split(values: RowValues): { catalog: RowValues; entry: RowValues } {
    return splitRow(this.entryColumns, values, this.spec.entryDefaultsFromCatalog);
  }
}
