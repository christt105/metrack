<script setup lang="ts">
import { preferredScrollBehavior } from '../logic/preferredScrollBehavior';
import { computed, onMounted, ref, watch } from 'vue';
import type { TimeEntriesResponse } from '@metrack/domain';
import type { TimeEntryCollection } from '../api/areas/TimeEntryCollection';
import { useApi } from '../composables/useApi';
import { useMessages } from '../composables/useMessages';
import { formatDuration } from '../logic/formatDuration';
import { timeEntryRoom } from '../logic/timeEntryRoom';
import { todayIso } from '../logic/todayIso';
import ErrorNotice from './ErrorNotice.vue';
import TimeEntryForm from './TimeEntryForm.vue';
import TimeEntryRow from './TimeEntryRow.vue';
import UndatedTimeRow from './UndatedTimeRow.vue';

const messages = useMessages();
const props = defineProps<{ collection: TimeEntryCollection; id: number }>();
const emit = defineEmits<{ changed: [response: TimeEntriesResponse] }>();

const api = useApi();
const response = ref<TimeEntriesResponse | null>(null);
const adding = ref(false);
const busy = ref(false);
const error = ref<unknown>(null);
const root = ref<HTMLElement | null>(null);
let ticket = 0;

const entries = computed(() => [...(response.value?.entries ?? [])].reverse());
const steam = computed(() => response.value?.unplacedMinutes != null);
const unplaced = computed(() => response.value?.unplacedMinutes ?? 0);
const addRoom = computed(() => (response.value ? timeEntryRoom(response.value) : null));
const undated = computed(() => response.value?.undatedMinutes ?? 0);
const showUndated = computed(() => !steam.value || undated.value > 0);
const canAdd = computed(() => !steam.value || unplaced.value > 0);

function accept(answer: TimeEntriesResponse): void {
  response.value = answer;
  emit('changed', answer);
}

async function load(): Promise<void> {
  const mine = ++ticket;
  try {
    const answer = await api.timeEntries.list(props.collection, props.id);
    if (mine === ticket) accept(answer);
  } catch (cause) {
    if (mine === ticket) error.value = cause;
  }
}

async function run(action: () => Promise<TimeEntriesResponse>): Promise<boolean> {
  if (busy.value) return false;
  busy.value = true;
  error.value = null;
  try {
    accept(await action());
    return true;
  } catch (cause) {
    error.value = cause;
    return false;
  } finally {
    busy.value = false;
  }
}

async function add(entry: { date: string; minutes: number }): Promise<void> {
  if (await run(() => api.timeEntries.add(props.collection, props.id, entry))) adding.value = false;
}

async function change(entryId: number, entry: { date: string; minutes: number }): Promise<void> {
  await run(() => api.timeEntries.update(props.collection, props.id, entryId, entry));
}

async function changeUndated(minutes: number): Promise<void> {
  await run(() => api.timeEntries.setUndated(props.collection, props.id, { minutes }));
}

async function remove(entryId: number): Promise<void> {
  await run(() => api.timeEntries.remove(props.collection, props.id, entryId));
}

function reveal(openForm: boolean): void {
  root.value?.scrollIntoView({ behavior: preferredScrollBehavior(), block: 'start' });
  if (openForm && (!response.value || canAdd.value)) adding.value = true;
}

defineExpose({ reveal });

onMounted(load);
watch(() => [props.collection, props.id], load);
</script>

<template>
  <section
    id="time-spent"
    ref="root"
    class="time-spent panel"
    aria-labelledby="time-spent-title"
    data-test="time-spent"
  >
    <header class="head">
      <h2 id="time-spent-title">{{ messages.timeEntries.title }}</h2>
      <button
        v-if="!adding"
        type="button"
        class="small"
        :disabled="!response || !canAdd"
        data-test="time-entry-add"
        @click="adding = true"
      >
        {{ messages.timeEntries.add }}
      </button>
    </header>
    <template v-if="response">
      <p class="total" data-test="time-total">
        <template v-if="response.totalMinutes">
          {{ messages.timeEntries.total(formatDuration(response.totalMinutes)) }}
        </template>
        <span v-else class="muted">{{ messages.timeEntries.noTotal }}</span>
      </p>
      <p v-if="steam && undated === 0" class="left" data-test="time-unplaced">
        {{ messages.timeEntries.nothingLeft }}
      </p>
      <TimeEntryForm
        v-if="adding"
        :date="todayIso()"
        hours=""
        :room="addRoom"
        :busy="busy"
        :label="messages.timeEntries.add"
        @submit="add"
        @cancel="adding = false"
      />
      <p v-if="entries.length === 0 && !adding" class="muted hint">
        {{ messages.timeEntries.empty }}
      </p>
      <ul
        v-if="entries.length > 0 || showUndated"
        class="entries"
        :aria-label="messages.timeEntries.entries"
      >
        <TimeEntryRow
          v-for="entry in entries"
          :key="entry.id"
          :entry="entry"
          :busy="busy"
          :room="timeEntryRoom(response, entry)"
          @change="change(entry.id, $event)"
          @remove="remove(entry.id)"
        />
        <UndatedTimeRow
          v-if="showUndated"
          :minutes="undated"
          :editable="!steam"
          :busy="busy"
          @change="changeUndated"
        />
      </ul>
    </template>
    <ErrorNotice :error="error" />
  </section>
</template>

<style scoped>
.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--s-3);
}

.head h2 {
  margin: 0;
}

.total {
  margin: var(--s-2) 0 0;
  font-size: var(--t-large, 1.1rem);
  font-weight: 600;
}

.left {
  margin: var(--s-1) 0 0;
  font-weight: 500;
}

.hint {
  margin: var(--s-1) 0 0;
  font-size: var(--t-small);
}

.entries {
  margin: var(--s-3) 0 0;
  padding: 0;
  list-style: none;
}

.time-spent :deep(.entry-form) {
  margin-top: var(--s-3);
}
</style>
