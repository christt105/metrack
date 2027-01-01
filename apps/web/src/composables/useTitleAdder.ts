import { ref, type Ref } from 'vue';
import type { SearchResult, StartingStatus } from '@metrack/domain';
import { ApiRequestError } from '../api/ApiRequestError';
import { todayIso } from '../logic/todayIso';
import { useApi } from './useApi';

/** Adding a provider result to the library, with a starting status and the finish date it asks for. */
export function useTitleAdder(error: Ref<unknown>) {
  const api = useApi();
  const busy = ref<ReadonlySet<string>>(new Set());
  const added = ref<ReadonlySet<string>>(new Set());
  const completing = ref<SearchResult | null>(null);

  function keyOf(result: SearchResult): string {
    return `${result.provider}-${result.externalId}`;
  }

  function mark(set: ReadonlySet<string>, key: string, on: boolean): ReadonlySet<string> {
    const next = new Set(set);
    if (on) next.add(key);
    else next.delete(key);
    return next;
  }

  async function add(
    result: SearchResult,
    status: StartingStatus,
    finishedAt: string | null = null,
  ): Promise<void> {
    const key = keyOf(result);
    busy.value = mark(busy.value, key, true);
    error.value = null;
    try {
      const created = await api.library.addTitle({
        type: result.type,
        externalId: result.externalId,
        status,
        ...(status === 'in_progress' ? { startedAt: todayIso() } : {}),
        ...(status === 'completed' ? { finishedAt } : {}),
      });
      result.existingId = created.id;
      added.value = mark(added.value, key, true);
    } catch (cause) {
      if (cause instanceof ApiRequestError && cause.code === 'already_added') {
        const existing = (cause.details as { existingId?: number } | undefined)?.existingId;
        if (existing !== undefined) result.existingId = existing;
      }
      error.value = cause;
    } finally {
      busy.value = mark(busy.value, key, false);
    }
  }

  function choose(result: SearchResult, status: StartingStatus): void {
    if (status === 'completed') completing.value = result;
    else void add(result, status);
  }

  function onFinishDate(finishedAt: string | null): void {
    const result = completing.value;
    completing.value = null;
    if (result) void add(result, 'completed', finishedAt);
  }

  return { busy, added, completing, keyOf, choose, onFinishDate };
}
