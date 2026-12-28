<script setup lang="ts">
import { computed, ref } from 'vue';
import type { Viewing } from '@metrack/domain';
import { useMessages } from '../composables/useMessages';
import { proposedViewingDate } from '../logic/proposedViewingDate';
import { todayIso } from '../logic/todayIso';
import {
  formIsValid,
  newestFirst,
  viewingFromForm,
  withReplaced,
  withViewing,
  withoutViewing,
} from '../logic/viewingEdits';
import ViewingDateFields from './ViewingDateFields.vue';
import ViewingRow from './ViewingRow.vue';

const messages = useMessages();
const props = defineProps<{
  viewings: Viewing[];
  seasonFinish: string | null;
  busy: boolean;
}>();
const emit = defineEmits<{ change: [viewings: Viewing[]] }>();

const start = ref('');
const end = ref('');
const adding = ref(false);
const listed = computed(() => newestFirst(props.viewings));
const canAdd = computed(() => end.value !== '' && formIsValid(start.value, end.value, true));

function add(): void {
  if (!canAdd.value) return;
  emit('change', withViewing(props.viewings, viewingFromForm(start.value, end.value)));
  start.value = '';
  adding.value = false;
}

function cancel(): void {
  start.value = '';
  adding.value = false;
}

function reveal(): void {
  end.value = proposedViewingDate(props.viewings, props.seasonFinish, todayIso());
  adding.value = true;
}
</script>

<template>
  <div class="viewings">
    <h4>{{ messages.episodes.viewings }}</h4>
    <p v-if="listed.length === 0" class="muted">{{ messages.episodes.noViewings }}</p>
    <ul v-else class="dates">
      <ViewingRow
        v-for="(viewing, index) in listed"
        :key="`${viewing.abandonedAt ?? ''}|${viewing.startedAt}|${viewing.finishedAt}`"
        :viewing="viewing"
        :busy="busy"
        single
        @change="emit('change', withReplaced(viewings, index, $event))"
        @remove="emit('change', withoutViewing(viewings, index))"
      />
    </ul>
    <button v-if="!adding" type="button" class="small" :disabled="busy" @click="reveal">
      {{ messages.episodes.addViewing }}
    </button>
    <form v-else class="add" @submit.prevent="add">
      <ViewingDateFields v-model:start="start" v-model:end="end" single required />
      <button type="submit" class="small" :disabled="busy || !canAdd">
        {{ messages.episodes.addViewing }}
      </button>
      <button type="button" class="small ghost" :disabled="busy" @click="cancel">
        {{ messages.common.cancel }}
      </button>
    </form>
  </div>
</template>

<style scoped>
h4 {
  margin: 0 0 var(--s-2);
  font-size: var(--t-small);
}

.dates {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 0;
  margin: 0 0 12px;
  list-style: none;
}

.add {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 8px;
}
</style>
