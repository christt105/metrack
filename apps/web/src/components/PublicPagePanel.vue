<script setup lang="ts">
import { computed, inject, ref, watch } from 'vue';
import { PUBLIC_PAGE_LIMITS, canUseOwnArtwork, type PublicPage } from '@metrack/domain';
import { ApiRequestError } from '../api/ApiRequestError';
import { sessionKey } from '../auth/sessionKey';
import { useApi } from '../composables/useApi';
import { useMessages } from '../composables/useMessages';
import AvatarPicker from './AvatarPicker.vue';
import ErrorNotice from './ErrorNotice.vue';

const messages = useMessages();
const props = defineProps<{ page: PublicPage }>();
const emit = defineEmits<{ saved: [page: PublicPage] }>();

const api = useApi();
const session = inject(sessionKey, null);
const mayUpload = computed(() => {
  const user = session?.user.value;
  return user ? canUseOwnArtwork(user.role) : false;
});

const handle = ref(props.page.handle ?? '');
const enabled = ref(props.page.enabled);
const avatar = ref(props.page.avatar);
const intro = ref(props.page.intro ?? '');
const description = ref(props.page.description ?? '');
const about = ref(props.page.about ?? '');
const busy = ref(false);
const picking = ref(false);
const saved = ref(false);
const error = ref<unknown>(null);

watch(
  () => props.page,
  (page) => {
    handle.value = page.handle ?? '';
    enabled.value = page.enabled;
    avatar.value = page.avatar;
    intro.value = page.intro ?? '';
    description.value = page.description ?? '';
    about.value = page.about ?? '';
  },
);

const known = computed(() =>
  error.value instanceof ApiRequestError
    ? (messages.publicPage.errors[error.value.code] ?? null)
    : null,
);
const base = computed(() => (props.page.handle ? `/u/${props.page.handle}/` : null));

async function upload(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  error.value = null;
  try {
    avatar.value = (await api.images.uploadImage(file)).ref;
  } catch (cause) {
    error.value = cause;
  }
}

function pick(url: string): void {
  avatar.value = url;
  picking.value = false;
}

async function save(): Promise<void> {
  busy.value = true;
  saved.value = false;
  error.value = null;
  try {
    const page = await api.settings.updatePublicPage({
      handle: handle.value.trim(),
      enabled: enabled.value,
      ...(avatar.value === props.page.avatar ? {} : { avatar: avatar.value }),
      intro: intro.value.trim(),
      description: description.value.trim(),
      about: about.value.trim(),
    });
    saved.value = true;
    emit('saved', page);
  } catch (cause) {
    error.value = cause;
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="panel">
    <h2>{{ messages.publicPage.title }}</h2>
    <p class="muted">{{ messages.publicPage.hint }}</p>
    <form class="public-page" @submit.prevent="save">
      <label>
        <span class="muted">{{ messages.publicPage.handle }}</span>
        <input v-model="handle" type="text" name="handle" maxlength="30" autocomplete="off" />
        <span class="muted hint">{{ messages.publicPage.handleHint }}</span>
      </label>
      <label class="check tap">
        <input v-model="enabled" type="checkbox" name="enabled" />
        <span>{{ messages.publicPage.enabled }}</span>
      </label>
      <div class="avatar-row">
        <img v-if="avatar" class="avatar" :src="avatar" alt="" />
        <div class="avatar-actions">
          <span class="muted">{{ messages.publicPage.avatar }}</span>
          <label v-if="mayUpload" class="file">
            <span class="muted hint">{{ messages.publicPage.avatarUpload }}</span>
            <input type="file" name="avatar" accept="image/*" @change="upload" />
          </label>
          <span v-else class="muted hint">{{ messages.publicPage.avatarDefault }}</span>
          <button type="button" class="small" data-test="avatar-pick" @click="picking = true">
            {{ messages.avatarPicker.open }}
          </button>
          <button v-if="avatar" type="button" class="small" @click="avatar = null">
            {{ messages.publicPage.avatarRemove }}
          </button>
        </div>
      </div>
      <AvatarPicker v-if="picking" @pick="pick" @close="picking = false" />
      <label>
        <span class="muted">{{ messages.publicPage.intro }}</span>
        <input v-model="intro" type="text" name="intro" :maxlength="PUBLIC_PAGE_LIMITS.intro" />
      </label>
      <label>
        <span class="muted">{{ messages.publicPage.description }}</span>
        <textarea
          v-model="description"
          name="description"
          rows="3"
          :maxlength="PUBLIC_PAGE_LIMITS.description"
        />
      </label>
      <label>
        <span class="muted">{{ messages.publicPage.about }}</span>
        <textarea v-model="about" name="about" rows="8" :maxlength="PUBLIC_PAGE_LIMITS.about" />
        <span class="muted hint">{{ messages.publicPage.aboutHint }}</span>
      </label>
      <button type="submit" :disabled="busy">{{ messages.publicPage.save }}</button>
    </form>
    <p v-if="saved" class="notice success" role="status">{{ messages.publicPage.saved }}</p>
    <p v-if="known" class="notice error" role="alert">{{ known }}</p>
    <ErrorNotice v-else :error="error" />
    <p v-if="page.enabled && base">
      <a class="tap" :href="base" target="_blank" rel="noopener">{{ messages.publicPage.open }}</a>
      ·
      <a class="tap" :href="`${base}feed.xml`" target="_blank" rel="noopener">{{
        messages.publicPage.feed
      }}</a>
    </p>
  </div>
</template>

<style scoped>
.public-page {
  display: grid;
  gap: 10px;
  margin-bottom: 12px;
}

.public-page label {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 0.8rem;
}

.public-page .check {
  flex-direction: row;
  align-items: center;
  gap: 8px;
  font-size: 0.95rem;
}

.public-page button {
  justify-self: start;
}

.avatar-row {
  display: flex;
  align-items: center;
  gap: 12px;
}

.avatar {
  flex: none;
  width: 64px;
  height: 64px;
  border-radius: 50%;
  object-fit: cover;
  object-position: top;
}

.avatar-actions {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 0.8rem;
}

.hint {
  font-size: 0.75rem;
}
</style>
