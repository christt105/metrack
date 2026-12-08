<script setup lang="ts">
import { computed, ref } from 'vue';
import type { WrappedClosingCard } from '@metrack/domain';
import { useMessages } from '../../composables/useMessages';
import { useSession } from '../../composables/useSession';
import { shareLink } from '../../logic/shareLink';
import { wrappedShareUrl } from '../../logic/wrappedShareUrl';
import WrappedCovers from './WrappedCovers.vue';
import WrappedShareImage from './WrappedShareImage.vue';

const messages = useMessages();
const session = useSession();
const props = defineProps<{ card: WrappedClosingCard }>();
const t = computed(() => messages.wrapped.card.closing);
const share = computed(() => messages.wrapped.share);
const status = ref('');
const handle = computed(() => {
  const page = session.publicPage.value;
  return page?.enabled && page.handle ? page.handle : null;
});
const ownerName = computed(() => session.publicPage.value?.intro ?? `@${handle.value}`);
const summary = computed(() => {
  const { totals } = props.card;
  const parts: string[] = [];
  if (totals.movies > 0) parts.push(t.value.movies(totals.movies));
  if (totals.episodes > 0) parts.push(t.value.episodes(totals.episodes));
  if (totals.gamesFinished > 0) parts.push(t.value.games(totals.gamesFinished));
  if (totals.books > 0) parts.push(t.value.books(totals.books));
  if (props.card.minutes > 0) parts.push(t.value.hours(props.card.minutes));
  return parts.join(' · ');
});

async function onShare(): Promise<void> {
  if (!handle.value) return;
  const result = await shareLink(
    wrappedShareUrl(window.location.origin, handle.value, props.card.year),
    share.value.title(props.card.year),
  );
  status.value = result === 'cancelled' ? '' : share.value[result];
}
</script>

<template>
  <section class="wc">
    <p class="wc-kicker">{{ t.kicker(card.year) }}</p>
    <div class="wc-spacer"></div>
    <WrappedCovers v-if="card.covers.length > 0" :items="card.covers" titles />
    <p v-if="summary" class="sum">{{ summary }}</p>
    <div v-if="handle" class="share">
      <button type="button" class="primary" data-test="share" @click="onShare">
        {{ share.button }}
      </button>
      <p class="wc-line" role="status">{{ status }}</p>
      <WrappedShareImage :year="card.year" :handle="handle" :name="ownerName" />
    </div>
    <p v-if="card.undatedCount > 0" class="wc-line small">{{ t.undated(card.undatedCount) }}</p>
    <p class="wc-line small">{{ t.thanks }}</p>
  </section>
</template>

<style scoped>
.share {
  display: flex;
  flex-direction: column;
  gap: var(--s-2);
  align-items: flex-start;
}

.sum {
  margin: 0;
  font-size: 20px;
  font-weight: 600;
  line-height: 1.3;
}

.small {
  font-size: var(--t-small);
}
</style>
