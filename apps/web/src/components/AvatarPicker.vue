<script setup lang="ts">
import { onMounted, ref } from 'vue';
import type { AvatarCandidateList } from '@metrack/domain';
import { useApi } from '../composables/useApi';
import { useMessages } from '../composables/useMessages';
import type { AvatarTitle } from '../logic/AvatarTitle';
import { catalogAvatarTitles } from '../logic/catalogAvatarTitles';
import { libraryAvatarTitles } from '../logic/libraryAvatarTitles';
import { collectionOf } from '../logic/mediaRoutes';
import ErrorNotice from './ErrorNotice.vue';

const LIBRARY_LIMIT = 100;
const SHOWN_PER_GROUP = 12;

const emit = defineEmits<{ pick: [url: string]; close: [] }>();

const messages = useMessages();
const api = useApi();
const input = ref<HTMLInputElement | null>(null);
const q = ref('');
const searching = ref(false);
const library = ref<AvatarTitle[] | null>(null);
const catalog = ref<AvatarTitle[] | null>(null);
const searchError = ref<unknown>(null);
const chosen = ref<AvatarTitle | null>(null);
const list = ref<AvatarCandidateList | null>(null);
const listError = ref<unknown>(null);

let searchRun = 0;
let openRun = 0;

async function search(): Promise<void> {
  const text = q.value.trim();
  if (!text) return;
  const run = ++searchRun;
  back();
  searching.value = true;
  searchError.value = null;
  library.value = null;
  catalog.value = null;
  let own: AvatarTitle[] = [];
  try {
    const page = await api.library.listMedia({ q: text, limit: LIBRARY_LIMIT });
    if (run !== searchRun) return;
    own = libraryAvatarTitles(page.items);
    library.value = own.slice(0, SHOWN_PER_GROUP);
  } catch (cause) {
    if (run !== searchRun) return;
    searchError.value = cause;
  }
  const answers = await Promise.allSettled([
    api.library.search('all', text),
    api.library.search('videogame', text),
  ]);
  if (run !== searchRun) return;
  const found = answers.map((answer) =>
    answer.status === 'fulfilled' ? catalogAvatarTitles(answer.value.results, own) : [],
  );
  catalog.value = found.flatMap((titles) => titles.slice(0, SHOWN_PER_GROUP / 2));
  const failed = answers.find((answer) => answer.status === 'rejected');
  if (failed && catalog.value.length === 0) searchError.value = failed.reason;
  searching.value = false;
}

async function providerId(title: AvatarTitle): Promise<number | null> {
  if ('providerId' in title) return title.providerId;
  const detail = await api.library.getDetail(collectionOf(title.type), title.libraryId);
  if ('igdbId' in detail) return detail.igdbId;
  return 'tmdbId' in detail ? detail.tmdbId : null;
}

async function open(title: AvatarTitle): Promise<void> {
  const run = ++openRun;
  chosen.value = title;
  list.value = null;
  listError.value = null;
  try {
    const id = await providerId(title);
    const found =
      id === null ? { candidates: [], failures: [] } : await api.avatars.candidates(title.type, id);
    if (run === openRun) list.value = found;
  } catch (cause) {
    if (run === openRun) listError.value = cause;
  }
}

function back(): void {
  openRun += 1;
  chosen.value = null;
}

onMounted(() => input.value?.focus());
</script>

<template>
  <section class="picker" :aria-label="messages.avatarPicker.title">
    <div class="head">
      <strong>{{ messages.avatarPicker.title }}</strong>
      <button type="button" class="small ghost" data-test="picker-close" @click="emit('close')">
        {{ messages.avatarPicker.close }}
      </button>
    </div>

    <template v-if="chosen">
      <div class="head">
        <button type="button" class="small" data-test="picker-back" @click="back">
          {{ messages.avatarPicker.back }}
        </button>
        <span class="chosen">{{ chosen.title }}</span>
      </div>
      <ErrorNotice :error="listError" />
      <p v-if="!list && !listError" class="muted" role="status">
        {{ messages.avatarPicker.loading }}
      </p>
      <template v-if="list">
        <p v-for="failure in list.failures" :key="failure.provider" class="notice error">
          {{ messages.artwork.providerFailed(failure.provider, failure.error) }}
        </p>
        <p v-if="list.candidates.length === 0" class="muted" data-test="picker-empty">
          {{ messages.avatarPicker.noImages }}
        </p>
        <ul class="grid">
          <li v-for="candidate in list.candidates" :key="candidate.url">
            <button
              type="button"
              class="candidate"
              data-test="avatar-candidate"
              @click="emit('pick', candidate.url)"
            >
              <img
                :src="candidate.thumbUrl"
                :alt="candidate.name ? '' : messages.artwork.providerLabel(candidate.provider)"
                loading="lazy"
                decoding="async"
              />
              <span v-if="candidate.name" class="name">{{ candidate.name }}</span>
            </button>
          </li>
        </ul>
      </template>
    </template>

    <template v-else>
      <div class="search" role="search">
        <input
          ref="input"
          v-model="q"
          type="search"
          name="avatar-search"
          autocomplete="off"
          :placeholder="messages.avatarPicker.placeholder"
          :aria-label="messages.avatarPicker.placeholder"
          @keydown.enter.prevent="search"
        />
        <button type="button" data-test="picker-search" :disabled="!q.trim()" @click="search">
          {{ messages.avatarPicker.search }}
        </button>
      </div>
      <ErrorNotice :error="searchError" />
      <template
        v-for="group in [
          { name: 'library', label: messages.avatarPicker.library, titles: library },
          { name: 'catalog', label: messages.avatarPicker.catalog, titles: catalog },
        ]"
        :key="group.name"
      >
        <div v-if="group.titles?.length" :data-test="`picker-${group.name}`">
          <h3 class="muted">{{ group.label }}</h3>
          <ul class="titles">
            <li v-for="title in group.titles" :key="title.key">
              <button type="button" class="title" data-test="picker-title" @click="open(title)">
                <img v-if="title.poster" :src="title.poster" alt="" loading="lazy" />
                <span v-else class="noposter"></span>
                <span class="label">
                  <span class="name">{{ title.title }}</span>
                  <span class="muted">
                    {{ messages.typeLabels[title.type] }}
                    <template v-if="title.year">· {{ title.year }}</template>
                  </span>
                </span>
              </button>
            </li>
          </ul>
        </div>
      </template>
      <p v-if="searching" class="muted" role="status">{{ messages.avatarPicker.searching }}</p>
      <p
        v-else-if="catalog && !library?.length && !catalog.length && !searchError"
        class="muted"
        data-test="picker-no-titles"
      >
        {{ messages.avatarPicker.noTitles }}
      </p>
    </template>
  </section>
</template>

<style scoped>
.picker {
  display: grid;
  gap: 10px;
  padding: 12px;
  border: 1px solid var(--outline);
  border-radius: var(--r-md);
}

.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.chosen {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}

.search {
  display: flex;
  gap: 8px;
}

.search input {
  flex: 1;
  min-width: 0;
}

h3 {
  margin: 0 0 6px;
  font-size: var(--t-small);
  font-weight: 500;
}

ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

.titles {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 6px;
}

.picker .title {
  display: flex;
  justify-content: flex-start;
  align-items: center;
  gap: 10px;
  width: 100%;
  height: 100%;
  padding: 6px;
  text-align: left;
}

.title img,
.noposter {
  flex: none;
  width: 36px;
  height: 54px;
  border-radius: 4px;
  object-fit: cover;
  background: var(--surface-highest);
}

.label {
  display: flex;
  flex-direction: column;
  min-width: 0;
  overflow-wrap: anywhere;
}

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(88px, 1fr));
  gap: 6px;
}

.picker .candidate {
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
  align-items: center;
  gap: 6px;
  width: 100%;
  height: 100%;
  padding: 6px;
  border-radius: var(--r-md);
  background: transparent;
  font-weight: 400;
}

.candidate img {
  width: 100%;
  aspect-ratio: 1;
  border-radius: 50%;
  object-fit: cover;
  object-position: top;
  background: var(--surface-high);
}

.candidate .name {
  font-size: var(--t-small);
  line-height: 1.3;
  overflow-wrap: anywhere;
  text-align: center;
}
</style>
