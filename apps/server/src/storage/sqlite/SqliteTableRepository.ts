import type { ActivityRecording } from '../../community/ActivityRecording.js';
import { activityWrites } from '../mapping/activityWrites.js';
import { entryFeedbackDeletes } from '../mapping/entryThreadSql.js';
import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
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

/**
 * Typed CRUD over one media type stored as a shared catalog row plus one personal entry per user, as
 * described by its `MediaTableSpec`. Every query joins only the entry of the user in scope, so adding a title
 * that is already in the catalog reuses its row. Hand edits of catalog fields are kept in the entry's
 * `overrides` and win over the catalog when reading.
 */
export class SqliteTableRepository<T extends { id: number }> implements MediaEntityRepository<T> {
  private readonly table: MediaTableSpec<T>['table'];
  protected readonly entryTable: string;
  protected readonly key: string;
  private readonly entryColumns: ReadonlySet<string>;

  constructor(
    protected readonly db: DatabaseSync,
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
    const id = this.atomically(() => {
      const catalogId =
        this.findCatalogRow(catalog) ??
        this.insertCatalogRow(ownedCatalog(this.spec, catalog, userId));
      const { sql, params } = insertEntry(this.spec, entry, userId, catalogId);
      this.db.prepare(sql).run(...params);
      for (const { sql, params } of activityWrites(userId, this.table, catalogId, activity)) {
        this.db.prepare(sql).run(...params);
      }
      return catalogId;
    });
    return this.require(id);
  }

  async get(id: number): Promise<T | undefined> {
    return this.find(id);
  }

  async getMany(ids: readonly number[]): Promise<T[]> {
    const found: T[] = [];
    for (let start = 0; start < ids.length; start += MAX_IDS_PER_QUERY) {
      const chunk = ids.slice(start, start + MAX_IDS_PER_QUERY);
      found.push(...this.where(`c.id IN (${placeholders(chunk.length)})`, ...chunk));
    }
    return found.sort((a, b) => a.id - b.id);
  }

  async list(): Promise<T[]> {
    return this.where('1 = 1 ORDER BY c.id');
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

  async update(id: number, patch: Partial<Omit<T, 'id'>>, options: UpdateOptions = {}): Promise<T> {
    const { base, overrides, row } = this.requireStored(id);
    const rest: Record<string, unknown> = {};
    const nextOverrides = { ...overrides };
    for (const [field, value] of Object.entries(patch)) {
      if (field in overrides) nextOverrides[field] = value;
      else rest[field] = value;
    }
    const next = this.split(this.spec.toRow({ ...withoutId(base), ...rest } as Omit<T, 'id'>));
    const changed = changedColumns(row, next.catalog);
    if (changed.length > 0 && !options.allowSharedCatalog && this.sharedWithOthers(id)) {
      throw new SharedCatalogError(this.table, changed);
    }
    const before = { ...base, ...overrides };
    const after = { ...base, ...rest, ...nextOverrides };
    const activity = options.recordActivity?.(before, after);
    const expected = entryWriteCondition(this.spec, row, this.scope.userId(), options);
    this.write(id, next, nextOverrides, row, activity, expected);
    return this.require(id);
  }

  async updateCatalog(
    id: number,
    patch: Partial<Omit<T, 'id'>>,
    options: CatalogUpdateOptions<T> = {},
  ): Promise<T> {
    const { base, overrides, row } = this.requireStored(id);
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
    this.atomically(() => {
      if (bump) this.db.prepare(bump.sql).run(...bump.params);
      const written = this.db
        .prepare(`UPDATE ${this.table} SET ${assignments(changed)} WHERE ${condition}`)
        .run(...Object.values(changed), id, ...(guard?.params ?? []));
      if (guard && Number(written.changes) === 0) throw new CatalogConflictError(this.table, id);
    });
    return this.require(id);
  }

  async pinCatalogValues(id: number, patch: Partial<Omit<T, 'id'>>): Promise<string[]> {
    const rows = this.db.prepare(`${selectEntries(this.spec)} WHERE c.id = ?`).all(id);
    const fields = new Set<string>();
    let conflicted = false;
    this.atomically(() => {
      for (const row of rows) {
        const overrides = parseOverrides(row.overrides);
        const pinned = pinnedCatalogValues(
          this.spec.fromRow(row),
          patch as Record<string, unknown>,
          overrides,
        );
        if (Object.keys(pinned).length === 0) continue;
        for (const field of Object.keys(pinned)) fields.add(field);
        const written = this.db
          .prepare(
            `UPDATE ${this.entryTable} SET overrides = ?
               WHERE user_id = ? AND ${this.key} = ? AND overrides = ?`,
          )
          .run(
            JSON.stringify({ ...overrides, ...pinned }),
            Number(row.entry_user_id),
            id,
            String(row.overrides),
          );
        if (Number(written.changes) === 0) conflicted = true;
      }
    });
    if (conflicted) throw new CatalogConflictError(this.table, id);
    return [...fields];
  }

  async override(id: number, fields: Partial<Omit<T, 'id'>>): Promise<T> {
    const { base, overrides, row } = this.requireStored(id);
    this.write(
      id,
      this.split(this.spec.toRow(withoutId(base) as Omit<T, 'id'>)),
      {
        ...overrides,
        ...fields,
      },
      row,
    );
    return this.require(id);
  }

  async clearOverride(id: number, field: string): Promise<T> {
    const { base, overrides, row } = this.requireStored(id);
    const next = { ...overrides };
    delete next[field];
    this.write(id, this.split(this.spec.toRow(withoutId(base) as Omit<T, 'id'>)), next, row);
    return this.require(id);
  }

  async overriddenFields(id: number): Promise<string[]> {
    return Object.keys(this.requireStored(id).overrides);
  }

  async delete(id: number): Promise<boolean> {
    const userId = this.scope.userId();
    return this.atomically(() => {
      const removed = Number(
        this.db
          .prepare(`DELETE FROM ${this.entryTable} WHERE user_id = ? AND ${this.key} = ?`)
          .run(userId, id).changes,
      );
      if (removed === 0) return false;
      this.db
        .prepare('DELETE FROM activity WHERE user_id = ? AND collection = ? AND item_id = ?')
        .run(userId, this.table, id);
      for (const sql of entryFeedbackDeletes(this.table)) this.db.prepare(sql).run(userId, id);
      for (const sql of this.spec.relatedDeletes) this.db.prepare(sql).run(userId, id);
      const left = this.db
        .prepare(`SELECT 1 FROM ${this.entryTable} WHERE ${this.key} = ? LIMIT 1`)
        .get(id);
      if (!left) this.db.prepare(`DELETE FROM ${this.table} WHERE id = ?`).run(id);
      return true;
    });
  }

  /** First entity whose column equals the value. The column name must be a trusted constant. */
  protected findAllBy(column: string, values: readonly SQLInputValue[]): T[] {
    if (values.length === 0) return [];
    return this.where(
      `${qualifyColumn(this.spec, column)} IN (${placeholders(values.length)}) ORDER BY c.id`,
      ...values,
    );
  }

  protected findOneBy(column: string, value: SQLInputValue): T | undefined {
    return this.where(`${qualifyColumn(this.spec, column)} = ? ORDER BY c.id LIMIT 1`, value)[0];
  }

  /**
   * The user's entities matching a trusted condition over the catalog row `c` and the entry `e`, which may
   * end with an `ORDER BY` or `LIMIT`.
   */
  protected where(condition: string, ...params: SQLInputValue[]): T[] {
    return this.db
      .prepare(`${selectMedia(this.spec)} WHERE ${condition}`)
      .all(this.scope.userId(), ...params)
      .map((row) => this.merge(row));
  }

  private merge(row: Row): T {
    return { ...this.spec.fromRow(row), ...parseOverrides(row.overrides) };
  }

  private find(id: number): T | undefined {
    return this.where('c.id = ?', id)[0];
  }

  private require(id: number): T {
    const entity = this.find(id);
    if (!entity) throw new Error(`${this.table} ${id} not found`);
    return entity;
  }

  private requireStored(id: number): { base: T; overrides: Record<string, unknown>; row: Row } {
    const row = this.db
      .prepare(`${selectMedia(this.spec)} WHERE c.id = ?`)
      .get(this.scope.userId(), id);
    if (!row) throw new Error(`${this.table} ${id} not found`);
    return { base: this.spec.fromRow(row), overrides: parseOverrides(row.overrides), row };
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

  private sharedWithOthers(id: number): boolean {
    return (
      this.db
        .prepare(`SELECT 1 FROM ${this.entryTable} WHERE ${this.key} = ? AND user_id <> ? LIMIT 1`)
        .get(id, this.scope.userId()) !== undefined
    );
  }

  private findCatalogRow(catalog: RowValues): number | undefined {
    for (const columns of this.spec.catalogKeys) {
      const lookup = findCatalog(this.spec, columns, catalog);
      if (!lookup) continue;
      const row = this.db.prepare(lookup.sql).get(...lookup.params);
      if (row) return Number(row.id);
    }
    return undefined;
  }

  private insertCatalogRow(catalog: RowValues): number {
    const { sql, params } = insertCatalog(this.spec, catalog);
    const result = this.db.prepare(sql).run(...params);
    return Number(result.lastInsertRowid);
  }

  private write(
    id: number,
    values: { catalog: RowValues; entry: RowValues },
    overrides: Record<string, unknown>,
    before: Row,
    activity?: ActivityRecording,
    expected?: SqlStatement,
  ): void {
    const userId = this.scope.userId();
    const catalog = { ...releasedCatalog(this.spec, values.catalog) };
    const entry = { ...values.entry };
    omitUnchangedOrdering(this.spec, before, catalog, entry);
    const changed = changedValues(before, catalog);
    const bump = bumpCatalogVersionIfRowChanges(this.table, id, changed);
    this.atomically(() => {
      if (bump) this.db.prepare(bump.sql).run(...bump.params);
      if (Object.keys(changed).length > 0) {
        this.db
          .prepare(`UPDATE ${this.table} SET ${assignments(changed)} WHERE id = ?`)
          .run(...Object.values(changed), id);
      }
      const written = this.db
        .prepare(
          `UPDATE ${this.entryTable} SET ${assignments(entry)}, overrides = ?
           WHERE user_id = ? AND ${this.key} = ?${expected ? ` AND ${expected.sql}` : ''}`,
        )
        .run(
          ...Object.values(entry),
          JSON.stringify(overrides),
          userId,
          id,
          ...(expected?.params ?? []),
        );
      if (expected && Number(written.changes) === 0) throw new EntryWriteConflict();
      for (const { sql, params } of activityWrites(userId, this.table, id, activity)) {
        this.db.prepare(sql).run(...params);
      }
    });
  }

  private split(values: RowValues): { catalog: RowValues; entry: RowValues } {
    return splitRow(this.entryColumns, values, this.spec.entryDefaultsFromCatalog);
  }

  protected atomically<R>(work: () => R): R {
    const savepoint = `write_${this.table}`;
    this.db.exec(`SAVEPOINT ${savepoint}`);
    try {
      const result = work();
      this.db.exec(`RELEASE ${savepoint}`);
      return result;
    } catch (error) {
      this.db.exec(`ROLLBACK TO ${savepoint}`);
      this.db.exec(`RELEASE ${savepoint}`);
      throw error;
    }
  }
}
