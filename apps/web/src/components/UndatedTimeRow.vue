<script setup lang="ts">
import { computed, ref, useId } from 'vue';
import { useMessages } from '../composables/useMessages';
import { formatDuration } from '../logic/formatDuration';
import { formatHoursInput } from '../logic/formatHoursInput';
import { parseUndatedHours } from '../logic/parseUndatedHours';

const messages = useMessages();
const props = defineProps<{ minutes: number; editable: boolean; busy: boolean }>();
const emit = defineEmits<{ change: [minutes: number] }>();

const id = useId();
const editing = ref(false);
const text = ref('');
const problem = ref(false);
const shown = computed(() =>
  props.minutes > 0 ? formatDuration(props.minutes) : messages.timeEntries.undatedNone,
);

function open(): void {
  text.value = props.minutes > 0 ? formatHoursInput(props.minutes) : '';
  problem.value = false;
  editing.value = true;
}

function save(): void {
  const minutes = parseUndatedHours(text.value);
  if (minutes === undefined) {
    problem.value = true;
    return;
  }
  editing.value = false;
  if (minutes !== props.minutes) emit('change', minutes);
}
</script>

<template>
  <li class="undated" data-test="time-undated">
    <form v-if="editing" class="edit" data-test="time-undated-form" @submit.prevent="save">
      <label :for="id" class="muted">{{ messages.timeEntries.undatedLabel }}</label>
      <input
        :id="id"
        v-model="text"
        type="text"
        inputmode="decimal"
        autocomplete="off"
        :aria-invalid="problem"
        data-test="time-undated-hours"
      />
      <small v-if="problem" class="problem" role="alert" data-test="time-undated-problem">
        {{ messages.timeEntries.undatedInvalid }}
      </small>
      <span class="actions">
        <button type="submit" class="small primary" :disabled="busy" data-test="time-undated-save">
          {{ messages.timeEntries.save }}
        </button>
        <button type="button" class="small ghost" @click="editing = false">
          {{ messages.common.cancel }}
        </button>
      </span>
    </form>
    <template v-else>
      <span class="day">{{ messages.timeEntries.undated }}</span>
      <strong class="time" :class="{ muted: minutes === 0 }">{{ shown }}</strong>
      <span v-if="editable" class="actions">
        <button
          type="button"
          class="small ghost"
          :disabled="busy"
          :aria-label="
            minutes > 0 ? messages.timeEntries.editUndated : messages.timeEntries.setUndated
          "
          data-test="time-undated-edit"
          @click="open"
        >
          {{ minutes > 0 ? messages.timeEntries.edit : messages.timeEntries.undatedSet }}
        </button>
      </span>
      <small v-else class="muted note" data-test="time-undated-steam">
        {{ messages.timeEntries.steamHint }}
      </small>
    </template>
  </li>
</template>

<style scoped>
.undated {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  align-items: center;
  gap: var(--s-2) var(--s-3);
  padding: var(--s-2) 0;
  border-top: 1px solid var(--outline);
}

.edit,
.note {
  grid-column: 1 / -1;
}

.edit {
  display: grid;
  gap: var(--s-2);
  min-width: 0;
}

.problem {
  color: var(--danger);
}

.actions {
  display: flex;
  gap: var(--s-1);
}

@media (max-width: 479px) {
  .undated {
    grid-template-columns: minmax(0, 1fr) auto;
  }

  .undated > .actions {
    grid-column: 1 / -1;
    justify-content: flex-end;
  }
}
</style>
