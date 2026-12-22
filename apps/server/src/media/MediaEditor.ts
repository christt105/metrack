import {
  addRewatch,
  brokenViewingRule,
  communityDay,
  readViewings,
  transitionStatus,
  type Collection,
  type ImageKind,
  type MediaDetail,
  type Tracking,
  type Viewing,
} from '@metrack/domain';
import { ActivityRecorder } from '../community/ActivityRecorder.js';
import { ApiError } from '../api/ApiError.js';
import { EntryWriteConflict } from '../storage/EntryWriteConflict.js';
import type { UpdateOptions } from '../storage/repositories/UpdateOptions.js';
import type { MetadataStateRepository } from '../storage/repositories/MetadataStateRepository.js';
import { fieldsOf } from './fieldsOf.js';
import { isIsoDate } from './isIsoDate.js';
import type { MediaEntity } from './MediaEntity.js';
import type { MediaKind } from './MediaKind.js';

const TRACKING_FIELDS = [
  'status',
  'startedAt',
  'finishedAt',
  'rating',
  'review',
  'rewatches',
  'pendingReview',
];
const DATE_FIELDS = ['startedAt', 'finishedAt', 'releaseDate', 'firstAirDate'];

function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Reads and edits entities of every collection. Edits to descriptive metadata are recorded as
 * hand-edited so a later provider refresh does not overwrite them.
 */
export class MediaEditor {
  private readonly activity = new ActivityRecorder();

  constructor(
    private readonly kinds: Record<Collection, MediaKind>,
    private readonly states: MetadataStateRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  kind(collection: Collection): MediaKind {
    return this.kinds[collection];
  }

  async require(collection: Collection, id: number): Promise<MediaEntity> {
    const entity = await this.kinds[collection].repository.get(id);
    if (!entity) throw ApiError.notFound();
    return entity;
  }

  async detail(collection: Collection, id: number): Promise<MediaDetail<MediaEntity>> {
    return this.describe(collection, await this.require(collection, id));
  }

  async create(
    collection: Collection,
    input: Record<string, unknown>,
  ): Promise<MediaDetail<MediaEntity>> {
    const kind = this.kinds[collection];
    const values = { ...kind.defaults(), ...input };
    this.validate(values);
    if (Array.isArray(values.rewatches)) values.rewatches = readViewings(values.rewatches);
    await kind.checkReferences?.(values);
    const created = await kind.repository.create(
      values,
      this.activity.entry(undefined, values, this.now()),
    );
    return this.describe(collection, created);
  }

  async patch(
    collection: Collection,
    id: number,
    patch: Record<string, unknown>,
    options: UpdateOptions = {},
  ): Promise<MediaDetail<MediaEntity>> {
    return this.retryEdit(() => this.applyPatch(collection, id, patch, options));
  }

  private async applyPatch(
    collection: Collection,
    id: number,
    patch: Record<string, unknown>,
    options: UpdateOptions,
  ): Promise<MediaDetail<MediaEntity>> {
    const kind = this.kinds[collection];
    const current = fieldsOf(await this.require(collection, id));
    const { status, restore, ...rest } = patch;
    let working: Record<string, unknown> = { ...current };

    if (restore === true) {
      const foreign = Object.keys(patch).filter(
        (field) => field !== 'restore' && !TRACKING_FIELDS.includes(field),
      );
      if (foreign.length > 0) {
        throw ApiError.badRequest(
          'invalid_restore',
          `restore only sets tracking fields, not ${foreign.join(', ')}`,
        );
      }
      if (typeof status === 'string') working.status = status;
    } else if (typeof status === 'string' && status !== current.status) {
      try {
        working = {
          ...working,
          ...transitionStatus(
            working as unknown as Tracking,
            status as Tracking['status'],
            this.today(),
          ),
        };
      } catch (error) {
        throw ApiError.conflict(
          'invalid_transition',
          error instanceof Error ? error.message : 'Invalid status transition',
        );
      }
    }
    for (const [field, value] of Object.entries(rest)) {
      if (field === 'rewatches') {
        this.validate({ rewatches: value });
        this.checkRules(
          (value as unknown[]).flatMap((item): Viewing[] => {
            if (typeof item === 'string') return [{ startedAt: null, finishedAt: item }];
            const { startedAt, finishedAt } = (item ?? {}) as Partial<Viewing>;
            return typeof item === 'object'
              ? [{ startedAt: startedAt ?? null, finishedAt: finishedAt ?? null }]
              : [];
          }),
        );
      }
      working[field] = field === 'rewatches' ? readViewings(value as unknown[]) : value;
    }
    if ('finishedAt' in rest && !('startedAt' in rest) && current.startedAt === null) {
      working.startedAt = null;
    }
    this.validate(working);
    if ('startedAt' in rest || 'finishedAt' in rest || status !== undefined) {
      this.validateOrder(working);
    }
    if ('startedAt' in rest || 'finishedAt' in rest) {
      this.checkRules([
        {
          startedAt: 'startedAt' in rest ? ((working.startedAt as string | null) ?? null) : null,
          finishedAt: 'finishedAt' in rest ? ((working.finishedAt as string | null) ?? null) : null,
        },
      ]);
    }

    const changes: Record<string, unknown> = {};
    for (const [field, value] of Object.entries(working)) {
      if (!same(value, current[field])) changes[field] = value;
    }
    if (Object.keys(changes).length === 0)
      return this.describe(collection, await this.require(collection, id));
    await kind.checkChanges?.(id, changes);

    const edits: Record<string, unknown> = {};
    const others: Record<string, unknown> = {};
    for (const [field, value] of Object.entries(changes)) {
      if (kind.metadataFields.includes(field) && field in rest) edits[field] = value;
      else others[field] = value;
    }
    let updated = await kind.repository.update(id, others, {
      ...options,
      recordActivity: this.recordEdit(current),
    });
    if (Object.keys(edits).length > 0) updated = await kind.repository.override(id, edits);
    await kind.afterChanges?.(id, changes);
    return this.describe(collection, updated);
  }

  async remove(collection: Collection, id: number): Promise<void> {
    if (!(await this.kinds[collection].repository.delete(id))) throw ApiError.notFound();
  }

  async addRewatch(
    collection: Collection,
    id: number,
    date: string,
    startedAt: string | null = null,
  ): Promise<MediaDetail<MediaEntity>> {
    return this.retryEdit(() => this.appendRewatch(collection, id, date, startedAt));
  }

  private async appendRewatch(
    collection: Collection,
    id: number,
    date: string,
    startedAt: string | null,
  ): Promise<MediaDetail<MediaEntity>> {
    const kind = this.trackable(collection);
    if (!isIsoDate(date)) throw ApiError.badRequest('invalid_date', `Not a valid date: ${date}`);
    if (startedAt !== null && !isIsoDate(startedAt)) {
      throw ApiError.badRequest('invalid_date', `Not a valid date: ${startedAt}`);
    }
    if (startedAt !== null && startedAt > date) {
      throw ApiError.badRequest('invalid_dates', 'finishedAt cannot be before startedAt');
    }
    const fields = fieldsOf(await this.require(collection, id));
    const current = fields as unknown as Tracking;
    let next: Tracking;
    try {
      next = addRewatch(current, date, startedAt);
    } catch (error) {
      throw ApiError.conflict(
        'invalid_rewatch',
        error instanceof Error ? error.message : 'Cannot rewatch',
      );
    }
    return this.describe(
      collection,
      await kind.repository.update(
        id,
        { rewatches: next.rewatches },
        {
          recordActivity: this.recordEdit(fields),
        },
      ),
    );
  }

  async removeRewatch(
    collection: Collection,
    id: number,
    date: string,
  ): Promise<MediaDetail<MediaEntity>> {
    return this.retryEdit(() => this.deleteRewatch(collection, id, date));
  }

  private async deleteRewatch(
    collection: Collection,
    id: number,
    date: string,
  ): Promise<MediaDetail<MediaEntity>> {
    const kind = this.trackable(collection);
    const fields = fieldsOf(await this.require(collection, id));
    const current = fields as unknown as Tracking;
    if (!current.rewatches.some((v) => v.finishedAt === date)) {
      throw ApiError.notFound('No rewatch on that date');
    }
    const rewatches = current.rewatches.filter((v) => v.finishedAt !== date);
    return this.describe(
      collection,
      await kind.repository.update(
        id,
        { rewatches },
        {
          recordActivity: this.recordEdit(fields),
        },
      ),
    );
  }

  private recordEdit(
    expected: Record<string, unknown>,
  ): NonNullable<UpdateOptions['recordActivity']> {
    return (before, after) => {
      if (TRACKING_FIELDS.some((field) => !same(expected[field], before[field]))) {
        throw new EntryWriteConflict();
      }
      return this.activity.entry(before, after, this.now());
    };
  }

  private async retryEdit<T>(edit: () => Promise<T>): Promise<T> {
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await edit();
      } catch (error) {
        if (!(error instanceof EntryWriteConflict)) throw error;
        if (attempt === 2)
          throw ApiError.conflict('entry_changed', 'The entry changed during the edit');
      }
    }
  }

  /** Lets a provider refresh overwrite the field again. */
  async unmarkEdited(
    collection: Collection,
    id: number,
    field: string,
  ): Promise<MediaDetail<MediaEntity>> {
    const kind = this.kinds[collection];
    await this.require(collection, id);
    if (!(await kind.repository.overriddenFields(id)).includes(field)) {
      throw ApiError.notFound('That field is not marked as edited');
    }
    await kind.repository.clearOverride(id, field);
    return this.detail(collection, id);
  }

  /** Points a cover or banner at a stored image and protects it from refreshes. */
  async setImage(
    collection: Collection,
    id: number,
    image: ImageKind,
    ref: string,
  ): Promise<MediaDetail<MediaEntity>> {
    const kind = this.imageKind(collection, image);
    await this.require(collection, id);
    const updated = await kind.repository.override(id, { [image]: ref });
    return this.describe(collection, updated);
  }

  /** Clears a cover or banner. The stored file stays: only the connector's cleanup deletes images, with its grace limits. */
  async clearImage(
    collection: Collection,
    id: number,
    image: ImageKind,
  ): Promise<MediaDetail<MediaEntity>> {
    const kind = this.imageKind(collection, image);
    await this.require(collection, id);
    const updated = await kind.repository.override(id, { [image]: null });
    return this.describe(collection, updated);
  }

  async describe(collection: Collection, entity: MediaEntity): Promise<MediaDetail<MediaEntity>> {
    const kind = this.kinds[collection];
    const [state, extra] = await Promise.all([
      this.states.get(kind.type, entity.id),
      kind.extend?.(entity),
    ]);
    return {
      ...entity,
      ...(extra ?? {}),
      editedFields: state.editedFields,
      fetchedAt: state.fetchedAt,
    };
  }

  private trackable(collection: Collection): MediaKind {
    const kind = this.kinds[collection];
    if (!kind.trackable)
      throw ApiError.badRequest('not_trackable', `${collection} have no tracking`);
    return kind;
  }

  private imageKind(collection: Collection, image: ImageKind): MediaKind {
    const kind = this.kinds[collection];
    if (!kind.imageKinds.includes(image)) {
      throw ApiError.badRequest('unsupported_image_kind', `${collection} have no ${image}`);
    }
    return kind;
  }

  private today(): string {
    return communityDay(this.now().toISOString());
  }

  private validate(values: Record<string, unknown>): void {
    for (const field of DATE_FIELDS) {
      const value = values[field];
      if (typeof value === 'string' && !isIsoDate(value)) {
        throw ApiError.badRequest('invalid_date', `${field} is not a valid date: ${value}`);
      }
    }
    const rewatches = values.rewatches;
    if (Array.isArray(rewatches)) {
      for (const item of rewatches) {
        const dates =
          typeof item === 'object' && item !== null
            ? [(item as Viewing).startedAt, (item as Viewing).finishedAt]
            : [item];
        for (const date of dates) {
          if (date !== null && (typeof date !== 'string' || !isIsoDate(date))) {
            throw ApiError.badRequest(
              'invalid_date',
              `rewatches has an invalid date: ${String(date)}`,
            );
          }
        }
        const [start, finish] = dates;
        if (typeof start === 'string' && typeof finish === 'string' && finish < start) {
          throw ApiError.badRequest('invalid_dates', 'A rewatch cannot finish before it starts');
        }
      }
    }
  }

  private checkRules(viewings: Viewing[]): void {
    const broken = brokenViewingRule(viewings, this.today());
    if (broken === 'invalid_dates') {
      throw ApiError.badRequest('invalid_dates', 'A viewing cannot finish before it starts');
    }
    if (broken === 'future_date') {
      throw ApiError.badRequest('future_date', 'A viewing cannot have a date in the future');
    }
    if (broken === 'duplicate') {
      throw ApiError.badRequest('duplicate_viewing', 'The list already has that exact viewing');
    }
  }

  private validateOrder(values: Record<string, unknown>): void {
    const { startedAt, finishedAt } = values;
    if (typeof startedAt === 'string' && typeof finishedAt === 'string' && finishedAt < startedAt) {
      throw ApiError.badRequest('invalid_dates', 'finishedAt cannot be before startedAt');
    }
  }
}
