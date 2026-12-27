<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { isWrappedInProgress } from '@metrack/domain';
import { useApi } from '../composables/useApi';
import { useMessages } from '../composables/useMessages';
import { todayIso } from '../logic/todayIso';
import { dismissWrappedYear, dismissedWrappedYears } from '../logic/wrappedNoticeStore';
import { wrappedNoticeFor } from '../logic/wrappedNoticeFor';
import AppIcon from './AppIcon.vue';

const props = defineProps<{ today?: string }>();

const messages = useMessages();
const api = useApi();
const available = ref<number[]>([]);
const dismissed = ref(dismissedWrappedYears());
const today = computed(() => props.today ?? todayIso());
const year = computed(() => wrappedNoticeFor(available.value, today.value, dismissed.value));

function dismiss(): void {
  if (year.value === null) return;
  dismissWrappedYear(year.value);
  dismissed.value = [...dismissed.value, year.value];
}

onMounted(async () => {
  try {
    available.value = (await api.wrapped.years()).years;
  } catch {
    available.value = [];
  }
});
</script>

<template>
  <aside v-if="year !== null" class="wrapped-notice" data-test="wrapped-notice">
    <AppIcon name="star" :size="22" />
    <p class="text">{{ messages.wrapped.notice.text(year, isWrappedInProgress(year, today)) }}</p>
    <RouterLink :to="`/wrapped/${year}`" class="button open">
      {{ messages.wrapped.notice.open }}
    </RouterLink>
    <button
      type="button"
      class="ghost icon-button"
      :aria-label="messages.wrapped.notice.dismiss"
      :title="messages.wrapped.notice.dismiss"
      data-test="wrapped-dismiss"
      @click="dismiss"
    >
      <AppIcon name="close" :size="18" />
    </button>
  </aside>
</template>

<style scoped>
.wrapped-notice {
  display: flex;
  align-items: center;
  gap: var(--s-3);
  margin-bottom: var(--s-5);
  padding: var(--s-3) var(--s-4);
  border: 1px solid var(--outline-strong);
  border-radius: var(--r-md);
  background: var(--surface-low);
  color: var(--primary);
}

.text {
  flex: 1;
  margin: 0;
  color: var(--on-surface);
  font-weight: 600;
}
.open {
  background: var(--primary);
  border-color: var(--primary);
  color: var(--on-primary);
}

.open:hover {
  background: var(--primary-hover);
  border-color: var(--primary-hover);
}
</style>
