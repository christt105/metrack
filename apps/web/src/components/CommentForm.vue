<script setup lang="ts">
import { ref, useId } from 'vue';
import { COMMENT_LIMITS } from '@metrack/domain';
import { useMessages } from '../composables/useMessages';
import ErrorNotice from './ErrorNotice.vue';

const props = defineProps<{
  label: string;
  action: string;
  note?: string;
  initial?: string;
  cancellable?: boolean;
  submit: (body: string) => Promise<void>;
}>();
const emit = defineEmits<{ cancel: [] }>();
const messages = useMessages();
const id = useId();
const text = ref(props.initial ?? '');
const busy = ref(false);
const error = ref<unknown>(null);

async function send(): Promise<void> {
  const body = text.value.trim();
  if (body === '' || busy.value) return;
  busy.value = true;
  error.value = null;
  try {
    await props.submit(body);
    text.value = '';
  } catch (cause) {
    error.value = cause;
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <form class="comment-form" @submit.prevent="send">
    <label class="eyebrow" :for="id">{{ label }}</label>
    <textarea
      :id="id"
      v-model="text"
      name="comment"
      rows="3"
      dir="auto"
      :maxlength="COMMENT_LIMITS.characters"
      :disabled="busy"
      :aria-describedby="`${id}-note`"
    />
    <p :id="`${id}-note`" class="muted note">
      {{
        note ? `${note} ${messages.community.entry.markdown}` : messages.community.entry.markdown
      }}
    </p>
    <ErrorNotice :error="error" />
    <div class="row">
      <button type="submit" class="primary" :disabled="busy || text.trim() === ''">
        {{ busy ? messages.common.saving : action }}
      </button>
      <button v-if="cancellable" type="button" :disabled="busy" @click="emit('cancel')">
        {{ messages.hero.cancel }}
      </button>
    </div>
  </form>
</template>

<style scoped>
.comment-form {
  display: grid;
  gap: var(--s-2);
}

.eyebrow,
.note {
  margin: 0;
}

.note {
  font-size: var(--t-small);
}

.row {
  display: flex;
  gap: var(--s-2);
}
</style>
