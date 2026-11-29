<script setup lang="ts">
import { ref } from 'vue';
import type { SeasonOrderingNotice } from '@metrack/domain';
import { useApi } from '../composables/useApi';
import { useMessages } from '../composables/useMessages';
import ErrorNotice from './ErrorNotice.vue';

const props = defineProps<{ seriesId: number; notices: SeasonOrderingNotice[] }>();
const emit = defineEmits<{ changed: [] }>();

const messages = useMessages();
const api = useApi();
const busy = ref(false);
const error = ref<unknown>(null);

function describe(notice: SeasonOrderingNotice): string {
  const wrote = messages.ordering.otherOrderings;
  const parts = [
    ...(notice.ratings > 0 ? [wrote.ratings(notice.ratings)] : []),
    ...(notice.reviews > 0 ? [wrote.reviews(notice.reviews)] : []),
    ...(notice.tags > 0 ? [wrote.tags(notice.tags)] : []),
  ];
  return wrote.summary(
    wrote.list(parts),
    notice.episodeGroup === null ? wrote.regular : wrote.group,
  );
}

async function switchTo(notice: SeasonOrderingNotice): Promise<void> {
  busy.value = true;
  error.value = null;
  try {
    await api.seasons.setSeasonOrdering(props.seriesId, notice.episodeGroup);
    emit('changed');
  } catch (cause) {
    error.value = cause;
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <section class="notices" aria-live="polite">
    <p
      v-for="notice in notices"
      :key="notice.episodeGroup ?? ''"
      class="ordering-notice"
      role="note"
    >
      <span>{{ describe(notice) }}</span>
      <button type="button" class="notice-switch" :disabled="busy" @click="switchTo(notice)">
        {{ messages.ordering.otherOrderings.switch }}
      </button>
    </p>
    <ErrorNotice :error="error" />
  </section>
</template>

<style scoped>
.notices {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.ordering-notice {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  margin: 0;
  padding: 8px 12px;
  border-radius: var(--radius);
  background: var(--surface-high);
}
</style>
