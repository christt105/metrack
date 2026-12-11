<script setup lang="ts">
import { computed, ref } from 'vue';
import type { TimeEntry } from '@metrack/domain';
import { useMessages } from '../composables/useMessages';
import { formatDuration } from '../logic/formatDuration';
import { formatHoursInput } from '../logic/formatHoursInput';
import TimeEntryForm from './TimeEntryForm.vue';

const messages = useMessages();
const props = defineProps<{ entry: TimeEntry; busy: boolean; room: number | null }>();
const emit = defineEmits<{
  change: [entry: { date: string; minutes: number }];
  remove: [];
}>();

const editing = ref(false);
const dateText = computed(() => messages.datePicker.field(props.entry.date));

function save(entry: { date: string; minutes: number }): void {
  editing.value = false;
  emit('change', entry);
}

function remove(): void {
  if (window.confirm(messages.timeEntries.deleteConfirm(dateText.value))) emit('remove');
}
</script>

<template>
  <li class="entry" data-test="time-entry">
    <TimeEntryForm
      v-if="editing"
      :date="entry.date"
      :hours="formatHoursInput(entry.minutes)"
      :room="room"
      :busy="busy"
      :label="messages.timeEntries.save"
      @submit="save"
      @cancel="editing = false"
    />
    <template v-else>
      <span class="day">{{ dateText }}</span>
      <strong class="time">{{ formatDuration(entry.minutes) }}</strong>
      <span class="actions">
        <button
          type="button"
          class="small ghost"
          :disabled="busy"
          :aria-label="messages.timeEntries.editEntry(dateText)"
          data-test="time-entry-edit"
          @click="editing = true"
        >
          {{ messages.timeEntries.edit }}
        </button>
        <button
          type="button"
          class="small danger"
          :disabled="busy"
          :aria-label="messages.timeEntries.deleteEntry(dateText)"
          data-test="time-entry-delete"
          @click="remove"
        >
          {{ messages.common.delete }}
        </button>
      </span>
    </template>
  </li>
</template>

<style scoped>
.entry {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  align-items: center;
  gap: var(--s-2) var(--s-3);
  padding: var(--s-2) 0;
  border-top: 1px solid var(--outline);
}

.entry > :first-child:is(form) {
  grid-column: 1 / -1;
}

.day {
  min-width: 0;
  overflow-wrap: anywhere;
}

.actions {
  display: flex;
  gap: var(--s-1);
}

@media (max-width: 479px) {
  .entry {
    grid-template-columns: minmax(0, 1fr) auto;
  }

  .actions {
    grid-column: 1 / -1;
    justify-content: flex-end;
  }
}
</style>
