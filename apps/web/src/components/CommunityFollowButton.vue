<script setup lang="ts">
import { ref } from 'vue';
import type { CommunityPerson } from '@metrack/domain';
import { useApi } from '../composables/useApi';
import { useMessages } from '../composables/useMessages';
import ErrorNotice from './ErrorNotice.vue';

const props = defineProps<{ person: CommunityPerson }>();
const emit = defineEmits<{ changed: [following: boolean] }>();
const api = useApi();
const messages = useMessages();
const busy = ref(false);
const error = ref<unknown>(null);

async function toggle(): Promise<void> {
  const following = !props.person.following;
  busy.value = true;
  error.value = null;
  try {
    await api.community.follow(props.person.id, following);
    emit('changed', following);
  } catch (cause) {
    error.value = cause;
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div>
    <button type="button" :class="{ ghost: person.following }" :disabled="busy" @click="toggle">
      {{ person.following ? messages.community.unfollow : messages.community.follow }}
    </button>
    <ErrorNotice :error="error" />
  </div>
</template>
