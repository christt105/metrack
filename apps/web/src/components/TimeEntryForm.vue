<script setup lang="ts">
import { computed, ref, useId } from 'vue';
import { useMessages } from '../composables/useMessages';
import { formatDuration } from '../logic/formatDuration';
import { parseEntryHours } from '../logic/parseEntryHours';
import { todayIso } from '../logic/todayIso';
import DatePicker from './DatePicker.vue';

const messages = useMessages();
const props = defineProps<{
  date: string;
  hours: string;
  room: number | null;
  busy: boolean;
  label: string;
}>();
const emit = defineEmits<{ submit: [entry: { date: string; minutes: number }]; cancel: [] }>();

const id = useId();
const day = ref(props.date);
const text = ref(props.hours);
const problem = ref('');
const today = todayIso();
const hint = computed(() =>
  props.room === null ? '' : messages.timeEntries.left(formatDuration(props.room)),
);

function submit(): void {
  const minutes = parseEntryHours(text.value);
  if (minutes === undefined || day.value === '') {
    problem.value = messages.timeEntries.invalid;
    return;
  }
  if (props.room !== null && minutes > props.room) {
    problem.value =
      props.room > 0
        ? messages.timeEntries.overLimit(formatDuration(props.room))
        : messages.timeEntries.nothingLeft;
    return;
  }
  problem.value = '';
  emit('submit', { date: day.value, minutes });
}
</script>

<template>
  <form class="entry-form" data-test="time-entry-form" @submit.prevent="submit">
    <div class="fields">
      <label class="field" :for="`${id}-day`">
        <span class="muted">{{ messages.timeEntries.day }}</span>
        <DatePicker :id="`${id}-day`" v-model="day" :max="today" required />
      </label>
      <label class="field" :for="`${id}-hours`">
        <span class="muted">{{ messages.timeEntries.hours }}</span>
        <input
          :id="`${id}-hours`"
          v-model="text"
          type="text"
          inputmode="decimal"
          autocomplete="off"
          :aria-invalid="problem !== ''"
          data-test="time-entry-hours"
        />
      </label>
    </div>
    <small v-if="hint" class="muted" data-test="time-entry-room">{{ hint }}</small>
    <small v-if="problem" class="problem" role="alert" data-test="time-entry-problem">{{
      problem
    }}</small>
    <div class="actions">
      <button type="submit" class="small primary" :disabled="busy" data-test="time-entry-save">
        {{ label }}
      </button>
      <button type="button" class="small ghost" @click="emit('cancel')">
        {{ messages.common.cancel }}
      </button>
    </div>
  </form>
</template>

<style scoped>
.entry-form {
  display: grid;
  gap: var(--s-2);
  min-width: 0;
}

.fields {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--s-2) var(--s-3);
}

.field {
  display: grid;
  gap: 4px;
  min-width: 0;
  font-size: var(--t-small);
}

.problem {
  color: var(--danger);
}

.actions {
  display: flex;
  gap: var(--s-2);
}

@media (min-width: 560px) {
  .fields {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
