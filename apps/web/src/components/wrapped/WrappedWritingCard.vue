<script setup lang="ts">
import { computed } from 'vue';
import type { WrappedWritingCard } from '@metrack/domain';
import { useMessages } from '../../composables/useMessages';
import { wrappedItemLink } from '../../logic/wrappedItemLink';
import { wrappedItemTitle } from '../../logic/wrappedItemTitle';

const messages = useMessages();
defineProps<{ card: WrappedWritingCard }>();
const t = computed(() => messages.wrapped.card.writing);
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
    <blockquote v-if="card.longest.excerpt" class="excerpt">{{ card.longest.excerpt }}</blockquote>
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
