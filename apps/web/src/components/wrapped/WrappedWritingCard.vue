<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import type { WrappedWritingCard } from '@metrack/domain';
import { useApi } from '../../composables/useApi';
import { useMessages } from '../../composables/useMessages';
import { collectionOf } from '../../logic/mediaRoutes';
import { reviewExcerpt } from '../../logic/reviewExcerpt';
import { wrappedItemLink } from '../../logic/wrappedItemLink';
import { wrappedItemTitle } from '../../logic/wrappedItemTitle';

const messages = useMessages();
const api = useApi();
const props = defineProps<{ card: WrappedWritingCard }>();
const t = computed(() => messages.wrapped.card.writing);
const excerpt = ref('');

onMounted(async () => {
  try {
    const item = props.card.longest.item;
    const detail = await api.library.getDetail(collectionOf(item.kind), item.id);
    const review = 'review' in detail ? detail.review : null;
    excerpt.value = review ? reviewExcerpt(review) : '';
  } catch {
    excerpt.value = '';
  }
});
</script>

<template>
  <section class="wc">
    <p class="wc-kicker">{{ t.kicker }}</p>
    <div class="wc-spacer"></div>
    <p class="wc-big">{{ messages.wrapped.num(card.reviews) }}</p>
    <p class="wc-mid">{{ t.unit(card.reviews) }}</p>
    <p class="wc-line">
      {{ t.longest }}:
      <RouterLink :to="wrappedItemLink(card.longest.item)">
        {{ wrappedItemTitle(card.longest.item, messages) }}
      </RouterLink>
      ({{ t.length(card.longest.length) }})
    </p>
    <blockquote v-if="excerpt" class="excerpt">{{ excerpt }}</blockquote>
  </section>
</template>

<style scoped>
.excerpt {
  margin: 0;
  padding-left: var(--s-3);
  border-left: 2px solid var(--primary);
  font-size: var(--t-body);
  font-style: italic;
  line-height: 1.5;
}
</style>
