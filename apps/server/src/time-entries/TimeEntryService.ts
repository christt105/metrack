import {
  brokenViewingRule,
  MAX_TIME_SPENT_MINUTES,
  placeTimeSpent,
  type AddTimeEntryRequest,
  type SetUndatedTimeRequest,
  type TimeEntriesResponse,
  type TimeEntry,
  type TimeEntryKind,
  type TimeEntryPatch,
} from '@metrack/domain';
import { ApiError } from '../api/ApiError.js';
import { isIsoDate } from '../media/isIsoDate.js';
import type { ItemTime } from './ItemTime.js';
import type { TimeEntryServiceDeps } from './TimeEntryServiceDeps.js';

/**
 * The time entries of the signed-in user's games and books. A game or book without Steam playtime snapshots has a
 * total made of its undated time (what no day holds, set by `setUndated`) and the sum of its entries, at most
 * `MAX_TIME_SPENT_MINUTES` together, and entry writes keep the undated time; on a game with snapshots the entries only place the part
 * of Steam's total that the monthly rises do not explain, so a write that would place more is refused with what is
 * still available.
 */
export class TimeEntryService {
  private readonly now: () => Date;

  constructor(private readonly deps: TimeEntryServiceDeps) {
    this.now = deps.now ?? (() => new Date());
  }

  async list(userId: number, kind: TimeEntryKind, itemId: number): Promise<TimeEntriesResponse> {
    return this.respond(await this.load(userId, kind, itemId));
  }

  async add(
    userId: number,
    kind: TimeEntryKind,
    itemId: number,
    request: AddTimeEntryRequest,
  ): Promise<TimeEntriesResponse> {
    this.checkDate(request.date);
    const time = await this.load(userId, kind, itemId);
    this.checkLimit(time, time.entries, request.minutes, this.undatedOf(time));
    await this.deps.entries.add(kind, itemId, request.date, request.minutes);
    return this.list(userId, kind, itemId);
  }

  async update(
    userId: number,
    kind: TimeEntryKind,
    itemId: number,
    entryId: number,
    patch: TimeEntryPatch,
  ): Promise<TimeEntriesResponse> {
    if (patch.date !== undefined) this.checkDate(patch.date);
    const time = await this.load(userId, kind, itemId);
    const stored = this.entryOf(time, entryId);
    const next = {
      ...stored,
      date: patch.date ?? stored.date,
      minutes: patch.minutes ?? stored.minutes,
    };
    if (next.minutes > stored.minutes) {
      this.checkLimit(
        time,
        time.entries.filter((entry) => entry.id !== entryId),
        next.minutes,
        this.undatedOf(time),
      );
    }
    await this.deps.entries.update(next);
    return this.list(userId, kind, itemId);
  }

  async remove(
    userId: number,
    kind: TimeEntryKind,
    itemId: number,
    entryId: number,
  ): Promise<TimeEntriesResponse> {
    const time = await this.load(userId, kind, itemId);
    await this.deps.entries.delete(this.entryOf(time, entryId));
    return this.list(userId, kind, itemId);
  }

  async setUndated(
    userId: number,
    kind: TimeEntryKind,
    itemId: number,
    request: SetUndatedTimeRequest,
  ): Promise<TimeEntriesResponse> {
    const time = await this.load(userId, kind, itemId);
    if (time.playtime.length > 0) {
      throw ApiError.conflict(
        'steam_managed',
        'The time of a game with Steam playtime records comes from Steam',
      );
    }
    const used = time.entries.reduce((sum, entry) => sum + entry.minutes, 0);
    if (used + request.minutes > MAX_TIME_SPENT_MINUTES) {
      throw ApiError.conflict(
        'time_limit_exceeded',
        'The undated time and the time entries would add up to more than the most an item can store',
        { availableMinutes: Math.max(MAX_TIME_SPENT_MINUTES - used, 0) },
      );
    }
    await this.deps.entries.setUndated(kind, itemId, request.minutes);
    return this.list(userId, kind, itemId);
  }

  private async load(userId: number, kind: TimeEntryKind, itemId: number): Promise<ItemTime> {
    const item =
      kind === 'videogame'
        ? await this.deps.videogames.get(itemId)
        : await this.deps.books.get(itemId);
    if (item === undefined) throw ApiError.notFound(`There is no ${kind} ${itemId}`);
    const playtime =
      kind === 'videogame' ? await this.deps.steamLibrary.gameSnapshots(userId, itemId) : [];
    return { item, playtime, entries: await this.deps.entries.listFor(kind, itemId) };
  }

  private respond({ item, playtime, entries }: ItemTime): TimeEntriesResponse {
    const placement = placeTimeSpent(item, playtime, entries);
    return {
      entries,
      totalMinutes: item.timeSpentMinutes,
      unplacedMinutes: placement.steam ? placement.unplacedMinutes : null,
      undatedMinutes: item.timeSpentMinutes === null ? null : placement.unplacedMinutes,
    };
  }

  private entryOf(time: ItemTime, entryId: number): TimeEntry {
    const entry = time.entries.find((candidate) => candidate.id === entryId);
    if (entry === undefined) throw ApiError.notFound(`There is no time entry ${entryId}`);
    return entry;
  }

  private checkDate(date: string): void {
    if (!isIsoDate(date)) throw ApiError.badRequest('invalid_date', `Invalid date: ${date}`);
    const today = this.now().toISOString().slice(0, 10);
    if (brokenViewingRule([{ startedAt: null, finishedAt: date }], today) === 'future_date') {
      throw ApiError.badRequest('future_date', 'A time entry cannot be in the future');
    }
  }

  private undatedOf({ item, entries }: ItemTime): number {
    const used = entries.reduce((sum, entry) => sum + entry.minutes, 0);
    return Math.max((item.timeSpentMinutes ?? 0) - used, 0);
  }

  private checkLimit(
    time: ItemTime,
    others: readonly TimeEntry[],
    minutes: number,
    undated: number,
  ): void {
    const steam = time.playtime.length > 0;
    const limit = steam
      ? placeTimeSpent(time.item, time.playtime, others).entryLimitMinutes
      : MAX_TIME_SPENT_MINUTES - undated;
    const used = others.reduce((sum, entry) => sum + entry.minutes, 0);
    if (used + minutes <= limit) return;
    throw ApiError.conflict(
      'time_limit_exceeded',
      time.playtime.length > 0
        ? 'The time entries would place more than the Steam time its monthly records leave'
        : 'The time entries would add up to more than the most an item can store',
      { availableMinutes: Math.max(limit - used, 0) },
    );
  }
}
