<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { MediaSummary, VideogameDetail } from '@metrack/domain';
import { useApi } from '../composables/useApi';
import { useMessages } from '../composables/useMessages';
import ErrorNotice from './ErrorNotice.vue';

const RESULTS = 8;

const props = defineProps<{ game: VideogameDetail }>();
const emit = defineEmits<{ changed: [] }>();

const messages = useMessages();
const api = useApi();
const query = ref('');
const results = ref<MediaSummary[]>([]);
const searched = ref(false);
const busy = ref(false);
const error = ref<unknown>(null);
let ticket = 0;

const hasDlcs = computed(() => props.game.dlcs.length > 0);
const candidates = computed(() =>
  results.value.filter((game) => game.id !== props.game.id && game.id !== props.game.parentId),
);

watch(query, async (text) => {
  const mine = ++ticket;
  const q = text.trim();
  if (q === '') {
    results.value = [];
    searched.value = false;
    return;
  }
  try {
    const page = await api.library.listMedia({ type: 'videogame', q, limit: RESULTS });
    if (mine !== ticket) return;
    results.value = page.items;
    searched.value = true;
  } catch (cause) {
    if (mine === ticket) error.value = cause;
  }
});

async function link(parentId: number | null): Promise<void> {
  busy.value = true;
  error.value = null;
  try {
    await api.library.patch('games', props.game.id, { parentId });
    query.value = '';
    emit('changed');
  } catch (cause) {
    error.value = cause;
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="parent" data-test="game-parent">
    <p v-if="hasDlcs" class="muted">{{ messages.manage.baseGameHasDlcs }}</p>
    <template v-else>
      <div class="current">
        <p v-if="game.parent">
          <RouterLink :to="`/games/${game.parent.id}`">{{
            messages.manage.baseGameLinked(game.parent.title)
          }}</RouterLink>
        </p>
        <p v-else class="muted">{{ messages.manage.baseGameNone }}</p>
        <button
          v-if="game.parentId !== null"
          type="button"
          :disabled="busy"
          data-test="game-parent-unlink"
          @click="link(null)"
        >
          {{ messages.manage.baseGameUnlink }}
        </button>
      </div>
      <label class="search">
        <span>{{ messages.manage.baseGameSearch }}</span>
        <input v-model="query" type="search" autocomplete="off" data-test="game-parent-search" />
      </label>
      <p v-if="searched && candidates.length === 0" class="muted">
        {{ messages.manage.baseGameNoResults }}
      </p>
      <ul v-if="candidates.length > 0" class="results">
        <li v-for="candidate in candidates" :key="candidate.id">
          <button
            type="button"
            class="result"
            :disabled="busy"
            data-test="game-parent-option"
            @click="link(candidate.id)"
          >
            {{ candidate.title }}
            <span v-if="candidate.releaseDate" class="muted">{{
              candidate.releaseDate.slice(0, 4)
            }}</span>
          </button>
        </li>
      </ul>
    </template>
    <ErrorNotice :error="error" />
  </div>
</template>

<style scoped>
.parent {
  display: grid;
  gap: var(--s-3);
}

.current {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--s-2) var(--s-4);
}

.current p {
  margin: 0;
}

.search {
  display: grid;
  gap: 4px;
}

.results {
  display: grid;
  gap: 4px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.result {
  display: flex;
  justify-content: space-between;
  gap: var(--s-3);
  width: 100%;
  text-align: left;
}
</style>
