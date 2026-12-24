<script setup lang="ts">
import { computed, inject, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { SEARCH_SCOPES, canAddByHand } from '@metrack/domain';
import type { SearchResult, SearchScope, StartingStatus } from '@metrack/domain';
import { ApiRequestError } from '../api/ApiRequestError';
import { sessionKey } from '../auth/sessionKey';
import ErrorNotice from '../components/ErrorNotice.vue';
import FinishDateDialog from '../components/FinishDateDialog.vue';
import ManualAddForm from '../components/ManualAddForm.vue';
import SearchResultCard from '../components/SearchResultCard.vue';
import { useApi } from '../composables/useApi';
import { useMessages } from '../composables/useMessages';
import { todayIso } from '../logic/todayIso';

const MIN_LIVE_LENGTH = 3;
const LIVE_DELAY_MS = 400;

const messages = useMessages();
const api = useApi();
const scope = ref<SearchScope>('all');
const q = ref('');
const year = ref('');
const results = ref<SearchResult[] | null>(null);
const searching = ref(false);
const busy = ref<ReadonlySet<string>>(new Set());
const added = ref<ReadonlySet<string>>(new Set());
const completing = ref<SearchResult | null>(null);
const error = ref<unknown>(null);
const input = ref<HTMLInputElement | null>(null);

let pending: AbortController | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

const session = inject(sessionKey, null);
const mayAddByHand = computed(() => {
  const user = session?.user.value;
  return user ? canAddByHand(user.role) : true;
});
const nothingFound = computed(
  () =>
    (results.value !== null && results.value.length === 0) ||
    (error.value instanceof ApiRequestError && error.value.code === 'provider_not_configured'),
);

const manualCollection = computed(() =>
  scope.value === 'videogame' ? 'games' : scope.value === 'book' ? 'books' : null,
);

function keyOf(result: SearchResult): string {
  return `${result.provider}-${result.externalId}`;
}

function isAbort(cause: unknown): boolean {
  return cause instanceof DOMException && cause.name === 'AbortError';
}

async function search(): Promise<void> {
  clearTimeout(timer);
  pending?.abort();
  const text = q.value.trim();
  if (!text) return;
  const controller = new AbortController();
  pending = controller;
  searching.value = true;
  error.value = null;
  try {
    const yearNumber = scope.value !== 'all' && year.value ? Number(year.value) : undefined;
    const found = await api.library.search(scope.value, text, yearNumber, controller.signal);
    if (pending !== controller) return;
    results.value = found.results;
  } catch (cause) {
    if (isAbort(cause) || pending !== controller) return;
    results.value = null;
    error.value = cause;
  } finally {
    if (pending === controller) {
      searching.value = false;
      pending = null;
    }
  }
}

function searchSoon(): void {
  clearTimeout(timer);
  if (q.value.trim().length < MIN_LIVE_LENGTH) {
    pending?.abort();
    pending = null;
    searching.value = false;
    return;
  }
  timer = setTimeout(() => void search(), LIVE_DELAY_MS);
}

function mark(set: ReadonlySet<string>, key: string, on: boolean): ReadonlySet<string> {
  const next = new Set(set);
  if (on) next.add(key);
  else next.delete(key);
  return next;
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

async function add(
  result: SearchResult,
  status: StartingStatus,
  finishedAt: string | null = null,
): Promise<void> {
  const key = keyOf(result);
  busy.value = mark(busy.value, key, true);
  error.value = null;
  try {
    const ref = await api.library.addTitle({
      type: result.type,
      externalId: result.externalId,
      status,
      ...(status === 'in_progress' ? { startedAt: todayIso() } : {}),
      ...(status === 'completed' ? { finishedAt } : {}),
    });
    result.existingId = ref.id;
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

function focusOnSlash(event: KeyboardEvent): void {
  const target = event.target as HTMLElement | null;
  const typing =
    target !== null &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
  if (event.key !== '/' || typing || event.metaKey || event.ctrlKey || event.altKey) return;
  event.preventDefault();
  input.value?.focus();
}

watch([q, year], searchSoon);
watch(scope, () => {
  results.value = null;
  if (q.value.trim()) searchSoon();
});
onMounted(() => window.addEventListener('keydown', focusOnSlash));
onBeforeUnmount(() => {
  window.removeEventListener('keydown', focusOnSlash);
  clearTimeout(timer);
  pending?.abort();
});
</script>

<template>
  <section>
    <h1>{{ messages.search.title }}</h1>
    <form class="form" role="search" @submit.prevent="search">
      <div class="types" role="group" :aria-label="messages.list.type">
        <button
          v-for="option in SEARCH_SCOPES"
          :key="option"
          type="button"
          class="chip"
          :aria-pressed="scope === option"
          @click="scope = option"
        >
          {{ option === 'all' ? messages.search.all : messages.typeLabels[option] }}
        </button>
      </div>
      <input
        v-if="scope !== 'all'"
        v-model="year"
        type="number"
        min="1800"
        max="2200"
        class="year"
        :placeholder="messages.search.year"
        :aria-label="messages.search.year"
      />
      <input
        ref="input"
        v-model="q"
        type="search"
        required
        autofocus
        class="q"
        :placeholder="messages.search.placeholder"
        :aria-label="messages.search.placeholder"
        :aria-keyshortcuts="'/'"
      />
      <button type="submit" class="primary" :disabled="!q.trim()">
        {{ searching ? messages.search.searching : messages.search.submit }}
      </button>
    </form>
    <ErrorNotice :error="error" />
    <p v-if="results && results.length === 0" class="muted">{{ messages.search.noResults }}</p>
    <p v-if="manualCollection && nothingFound" class="muted" data-test="manual-hint">
      {{ mayAddByHand ? messages.search.manualAfterSearch : messages.search.manualAskOwner }}
    </p>
    <div class="results" :aria-busy="searching">
      <SearchResultCard
        v-for="result in results ?? []"
        :key="keyOf(result)"
        :result="result"
        :busy="busy.has(keyOf(result))"
        :added="added.has(keyOf(result))"
        @add="(status) => choose(result, status)"
      />
    </div>
    <FinishDateDialog
      v-if="completing"
      :proposal="{ date: todayIso(), fromAchievements: false }"
      :started-at="null"
      @confirm="onFinishDate"
      @cancel="completing = null"
    />
    <ManualAddForm v-if="manualCollection" :key="manualCollection" :collection="manualCollection" />
  </section>
</template>

<style scoped>
.form {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--s-3);
  margin-bottom: var(--s-6);
}

.types {
  grid-column: 1 / -1;
  display: flex;
  flex-wrap: wrap;
  gap: var(--s-2);
  margin-bottom: var(--s-2);
}

.chip {
  cursor: pointer;
}

.form button[type='submit'] {
  grid-column: 1 / -1;
}

.q {
  min-height: 52px;
  font-size: 18px;
}

.year {
  min-height: 52px;
}

.results {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--s-4);
  margin-bottom: var(--s-6);
}

.form:has(.year) {
  grid-template-columns: 110px 1fr;
}

@media (min-width: 760px) {
  .form {
    grid-template-columns: 1fr auto;
  }

  .form:has(.year) {
    grid-template-columns: 120px 1fr auto;
  }

  .form button[type='submit'] {
    grid-column: auto;
    min-height: 52px;
    padding: 0 28px;
  }

  .results {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (min-width: 1180px) {
  .results {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
</style>
