import type { AddTimeEntryRequest, TimeEntriesResponse, TimeEntryPatch } from '@metrack/domain';
import type { HttpTransport } from '../HttpTransport';

import type { TimeEntryCollection } from './TimeEntryCollection';

export class TimeEntriesApi {
  constructor(private readonly transport: HttpTransport) {}

  list(collection: TimeEntryCollection, id: number): Promise<TimeEntriesResponse> {
    return this.transport.request('GET', this.path(collection, id));
  }

  add(
    collection: TimeEntryCollection,
    id: number,
    entry: AddTimeEntryRequest,
  ): Promise<TimeEntriesResponse> {
    return this.transport.request('POST', this.path(collection, id), entry);
  }

  update(
    collection: TimeEntryCollection,
    id: number,
    entryId: number,
    patch: TimeEntryPatch,
  ): Promise<TimeEntriesResponse> {
    return this.transport.request('PATCH', this.path(collection, id, entryId), patch);
  }

  remove(
    collection: TimeEntryCollection,
    id: number,
    entryId: number,
  ): Promise<TimeEntriesResponse> {
    return this.transport.request('DELETE', this.path(collection, id, entryId));
  }

  private path(collection: TimeEntryCollection, id: number, entryId?: number): string {
    const base = `/${collection}/${id}/time-entries`;
    return entryId === undefined ? base : `${base}/${entryId}`;
  }
}
