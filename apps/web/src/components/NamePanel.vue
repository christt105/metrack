<script setup lang="ts">
import { computed, ref } from 'vue';
import { USER_NAME_MAX, normalizeUserName } from '@metrack/domain';
import { ApiRequestError } from '../api/ApiRequestError';
import { useApi } from '../composables/useApi';
import { useMessages } from '../composables/useMessages';
import { useSession } from '../composables/useSession';
import ErrorNotice from './ErrorNotice.vue';

const messages = useMessages();
const api = useApi();
const session = useSession();
const name = ref(session.user.value?.name ?? '');
const busy = ref(false);
const saved = ref(false);
const error = ref<unknown>(null);
const known = computed(() =>
  error.value instanceof ApiRequestError
    ? (messages.namePanel.errors[error.value.code] ?? null)
    : null,
);

async function save(): Promise<void> {
  busy.value = true;
  saved.value = false;
  error.value = null;
  try {
    const user = await api.account.rename(name.value.trim());
    session.renamed(user);
    name.value = user.name;
    saved.value = true;
  } catch (cause) {
    error.value = cause;
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="panel" data-test="name">
    <h2>{{ messages.namePanel.title }}</h2>
    <p class="muted">{{ messages.namePanel.hint }}</p>
    <form @submit.prevent="save">
      <label>
        <span class="muted">{{ messages.namePanel.label }}</span>
        <input
          v-model="name"
          type="text"
          name="display-name"
          required
          :maxlength="USER_NAME_MAX"
          autocomplete="name"
          @input="saved = false"
        />
      </label>
      <button type="submit" :disabled="busy || normalizeUserName(name) === null">
        {{ messages.namePanel.save }}
      </button>
    </form>
    <p v-if="saved" class="notice success" role="status">{{ messages.namePanel.saved }}</p>
    <p v-if="known" class="notice error" role="alert">{{ known }}</p>
    <ErrorNotice v-else :error="error" />
  </div>
</template>

<style scoped>
form {
  display: grid;
  gap: 10px;
  margin-bottom: 12px;
}

label {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 0.8rem;
}

button {
  justify-self: start;
}
</style>
