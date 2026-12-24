<script setup lang="ts">
import { computed, onMounted, ref, useId } from 'vue';
import { useMessages } from '../composables/useMessages';
import type { FinishDateProposal } from '../logic/FinishDateProposal';
import { todayIso } from '../logic/todayIso';
import DatePicker from './DatePicker.vue';

const messages = useMessages();
const props = defineProps<{ proposal: FinishDateProposal; startedAt: string | null }>();
const emit = defineEmits<{ confirm: [finishedAt: string | null]; cancel: [] }>();

const id = useId();
const titleId = `${id}-title`;
const fieldId = `${id}-date`;
const dialog = ref<HTMLDialogElement | null>(null);
const date = ref(props.proposal.date);
const max = todayIso();
const beforeStart = computed(() => props.startedAt !== null && date.value < props.startedAt);

onMounted(() => dialog.value?.showModal());

function submit(): void {
  if (date.value && !beforeStart.value) emit('confirm', date.value);
}
</script>

<template>
  <Teleport to="body">
    <dialog
      ref="dialog"
      class="finish-dialog"
      :aria-labelledby="titleId"
      @click.self="emit('cancel')"
      @cancel.prevent="emit('cancel')"
    >
      <form class="finish-panel" @submit.prevent="submit">
        <h2 :id="titleId">{{ messages.finishDate.title }}</h2>
        <div class="finish-field">
          <label :for="fieldId">{{ messages.finishDate.label }}</label>
          <DatePicker :id="fieldId" v-model="date" :max="max" required />
          <small v-if="proposal.fromAchievements && date === proposal.date" class="muted">
            {{ messages.finishDate.fromAchievements }}
          </small>
          <small v-if="beforeStart && startedAt" class="error" role="alert">
            {{ messages.finishDate.beforeStart(startedAt) }}
          </small>
        </div>
        <div class="finish-actions">
          <button type="submit" class="primary" :disabled="!date || beforeStart">
            {{ messages.finishDate.confirm }}
          </button>
          <button type="button" data-test="finish-undated" @click="emit('confirm', null)">
            {{ messages.finishDate.undated }}
          </button>
          <button type="button" class="ghost" data-test="finish-cancel" @click="emit('cancel')">
            {{ messages.common.cancel }}
          </button>
        </div>
      </form>
    </dialog>
  </Teleport>
</template>

<style scoped>
.finish-dialog {
  width: 360px;
  max-width: calc(100% - 16px);
  max-height: calc(100% - 16px);
  padding: 0;
  color: var(--on-surface);
  background: var(--surface-low);
  border: 1px solid var(--outline);
  border-radius: var(--r-lg);
  overflow: auto;
}

.finish-dialog::backdrop {
  background: rgb(0 0 0 / 50%);
}

.finish-panel {
  display: grid;
  gap: var(--s-4);
  padding: var(--s-4);
}

.finish-panel h2 {
  margin: 0;
  font-size: 18px;
}

.finish-field {
  display: grid;
  gap: var(--s-1);
}

.finish-actions {
  display: grid;
  gap: var(--s-2);
}

.error {
  color: var(--danger);
}
</style>
