<script setup lang="ts">
import { ref } from 'vue';
import { useApi } from '../composables/useApi';
import { useMessages } from '../composables/useMessages';
import ErrorNotice from './ErrorNotice.vue';

const OPTIONS = [30, 60, 90, 180] as const;

const messages = useMessages();
const props = defineProps<{ days: number | null }>();

const api = useApi();
const current = ref<number | null>(props.days);
const busy = ref(false);
const error = ref<unknown>(null);

async function choose(event: Event): Promise<void> {
  const select = event.target as HTMLSelectElement;
  busy.value = true;
  error.value = null;
  try {
    const saved = await api.settings.updateNextStaleAfterDays(
      select.value === '' ? null : Number(select.value),
    );
    current.value = saved.nextStaleAfterDays;
  } catch (cause) {
    error.value = cause;
    select.value = current.value === null ? '' : String(current.value);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="panel" data-test="next-stale">
    <h2>{{ messages.nextStalePanel.title }}</h2>
    <p class="muted">{{ messages.nextStalePanel.hint }}</p>
    <label>
      {{ messages.nextStalePanel.label }}
      <select
        name="nextStaleAfterDays"
        data-test="next-stale-select"
        :value="current === null ? '' : String(current)"
        :disabled="busy"
        @change="choose"
      >
        <option v-for="option in OPTIONS" :key="option" :value="String(option)">
          {{ messages.nextStalePanel.days(option) }}
        </option>
        <option value="">{{ messages.nextStalePanel.never }}</option>
      </select>
    </label>
    <ErrorNotice :error="error" />
  </div>
</template>
