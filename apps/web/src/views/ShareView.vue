<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { parseShareLink } from '@metrack/domain';
import type { SearchResult, SearchScope } from '@metrack/domain';
import { useRoute, useRouter } from 'vue-router';
import { ApiRequestError } from '../api/ApiRequestError';
import ErrorNotice from '../components/ErrorNotice.vue';
import FinishDateDialog from '../components/FinishDateDialog.vue';
import SearchResultCard from '../components/SearchResultCard.vue';
import { useApi } from '../composables/useApi';
import { useMessages } from '../composables/useMessages';
import { useTitleAdder } from '../composables/useTitleAdder';
import { readSharedContent } from '../logic/readSharedContent';
import { todayIso } from '../logic/todayIso';
import SearchView from './SearchView.vue';

type Reason = 'byName' | 'unrecognized' | 'notFound' | 'notConfigured' | 'failed';

const messages = useMessages();
const api = useApi();
const route = useRoute();
const router = useRouter();
const shared = readSharedContent(route.query);
const result = ref<SearchResult | null>(null);
const fallback = ref<{ q: string; scope: SearchScope; year: number | null } | null>(null);
const reason = ref<Reason | null>(null);
const error = ref<unknown>(null);
const { busy, added, completing, keyOf, choose, onFinishDate } = useTitleAdder(error);
const notice = computed(() => (reason.value ? messages.share[reason.value] : undefined));

function reasonOf(cause: unknown): Reason {
  const code = cause instanceof ApiRequestError ? cause.code : '';
  if (code === 'unrecognized_link') return 'unrecognized';
  if (code === 'provider_not_found') return 'notFound';
  if (code === 'provider_not_configured') return 'notConfigured';
  return 'failed';
}

function searchInstead(
  why: Reason | null,
  q = shared.words,
  scope: SearchScope = (shared.link && parseShareLink(shared.link)?.type) || 'all',
  year: number | null = null,
): void {
  reason.value = why;
  fallback.value = { q, scope, year };
}

async function resolve(link: string): Promise<void> {
  try {
    const resolved = await api.library.resolveLink(link);
    if ('search' in resolved) {
      const { q, type, year } = resolved.search;
      searchInstead('byName', q, type, year);
    } else if (resolved.inLibrary) {
      await router.replace(`/${resolved.inLibrary.collection}/${resolved.inLibrary.id}`);
    } else if (resolved.preview) {
      result.value = {
        type: resolved.type,
        provider: 'shared',
        externalId: resolved.externalId,
        existingId: null,
        ...resolved.preview,
      };
    } else {
      searchInstead('failed');
    }
  } catch (cause) {
    searchInstead(reasonOf(cause));
  }
}

onMounted(() => {
  if (shared.link) void resolve(shared.link);
  else searchInstead(shared.words ? 'unrecognized' : null);
});
</script>

<template>
  <SearchView v-if="fallback" :initial="fallback" :notice="notice" />
  <section v-else class="share">
    <h1>{{ messages.share.title }}</h1>
    <p v-if="!result" class="muted" role="status">{{ messages.share.resolving }}</p>
    <ErrorNotice :error="error" />
    <SearchResultCard
      v-if="result"
      :result="result"
      :busy="busy.has(keyOf(result))"
      :added="added.has(keyOf(result))"
      @add="(status) => result && choose(result, status)"
    />
    <p v-if="result" class="other">
      <RouterLink to="/search">{{ messages.share.searchOther }}</RouterLink>
    </p>
    <FinishDateDialog
      v-if="completing"
      :proposal="{ date: todayIso(), fromAchievements: false }"
      :started-at="null"
      @confirm="onFinishDate"
      @cancel="completing = null"
    />
  </section>
</template>

<style scoped>
.share {
  max-width: 640px;
}

.other {
  margin-top: var(--s-4);
}
</style>
