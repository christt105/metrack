<script setup lang="ts">
import { ref } from 'vue';
import type { CommunityPerson } from '@metrack/domain';
import { useApi } from '../composables/useApi';
import { useMessages } from '../composables/useMessages';
import AppIcon from './AppIcon.vue';
import ErrorNotice from './ErrorNotice.vue';

const props = defineProps<{ person: CommunityPerson }>();
const emit = defineEmits<{ changed: [notify: boolean] }>();
const api = useApi();
const messages = useMessages();
const busy = ref(false);
const error = ref<unknown>(null);

async function toggle(): Promise<void> {
  const notify = !props.person.notify;
  busy.value = true;
  error.value = null;
  try {
    await api.community.setNotify(props.person.id, notify);
    emit('changed', notify);
  } catch (cause) {
    error.value = cause;
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div>
    <button
      type="button"
      class="ghost bell"
      :class="{ on: person.notify }"
      :aria-pressed="person.notify"
      :aria-label="messages.community.notifyLabel(person.name)"
      :title="messages.community.notifyLabel(person.name)"
      :disabled="busy"
      @click="toggle"
    >
      <AppIcon :name="person.notify ? 'bell' : 'bellOff'" />
    </button>
    <ErrorNotice :error="error" />
  </div>
</template>

<style scoped>
.ghost.bell {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  padding: 0;
  color: var(--muted);
}

.ghost.bell.on {
  color: var(--primary);
}
</style>
